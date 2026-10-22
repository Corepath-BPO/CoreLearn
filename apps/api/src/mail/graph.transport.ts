import {
  MailTransportError,
  type MailTransport,
  type OutgoingEmail,
} from "./transport.js";

export type GraphConfig = {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  /** The mailbox every message is sent as: `no-reply@…`. */
  mailbox: string;
};

/**
 * Microsoft Graph, as one mailbox, with the app's own credentials.
 *
 * Two HTTP calls, both written against the documented protocol rather than
 * through MSAL and the Graph SDK: a client-credentials token from Microsoft
 * Entra, then `POST /users/{mailbox}/sendMail`. The SDKs would bring two
 * dependency trees to make those two requests, and the parts they add —
 * interactive sign-in, token caches for many users, every other Graph
 * endpoint — are parts this does not use. See docs/DECISIONS.md 180.
 *
 * The token is cached until shortly before it expires. Entra issues them for
 * about an hour, and asking for a fresh one per email would put a second
 * network round trip in front of every send.
 */
export class GraphTransport implements MailTransport {
  readonly name = "graph";

  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly config: GraphConfig,
    // Injectable so the request shape can be tested without Microsoft.
    private readonly http: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async send(email: OutgoingEmail): Promise<void> {
    const token = await this.accessToken();

    const response = await this.http(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(this.config.mailbox)}/sendMail`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject: email.subject,
            // JSON sendMail carries one body. HTML, because that is the one
            // with the button in it; every client this matters for renders it.
            body: { contentType: "HTML", content: email.html },
            toRecipients: [
              {
                emailAddress: {
                  address: email.to.address,
                  ...(email.to.name ? { name: email.to.name } : {}),
                },
              },
            ],
            ...(email.replyTo
              ? { replyTo: [{ emailAddress: { address: email.replyTo } }] }
              : {}),
          },
          // A no-reply mailbox does not need a copy of every invitation it
          // has ever sent, each with a live link in it.
          saveToSentItems: false,
        }),
      },
    );

    // 202, per the docs: accepted for delivery, not yet delivered.
    if (response.status === 202) return;

    if (response.status === 401) {
      // A token revoked or rotated under us. Drop it so the retry asks again.
      this.token = null;
    }

    throw new MailTransportError(
      `Microsoft Graph refused the message: ${String(response.status)} ${await safeBody(response)}`,
      isPermanent(response.status),
    );
  }

  private async accessToken(): Promise<string> {
    // A minute's margin, so a token does not expire between being read here
    // and being presented to Graph.
    if (this.token && this.token.expiresAt - 60_000 > this.now()) {
      return this.token.value;
    }

    const response = await this.http(
      `https://login.microsoftonline.com/${encodeURIComponent(this.config.tenantId)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          scope: "https://graph.microsoft.com/.default",
          grant_type: "client_credentials",
        }),
      },
    );

    if (!response.ok) {
      // Entra's error body names the problem — a wrong tenant, an expired
      // secret — and never echoes the secret back, so it is safe to keep.
      throw new MailTransportError(
        `Microsoft Entra would not issue a token: ${String(response.status)} ${await safeBody(response)}`,
        // A bad secret or a missing consent will not fix itself on retry.
        response.status === 400 || response.status === 401,
      );
    }

    const body = (await response.json()) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
    if (typeof body.access_token !== "string" || typeof body.expires_in !== "number") {
      throw new MailTransportError(
        "Microsoft Entra returned a token response without a token.",
        false,
      );
    }

    this.token = {
      value: body.access_token,
      expiresAt: this.now() + body.expires_in * 1000,
    };
    return this.token.value;
  }
}

/** 4xx means the request is wrong and will stay wrong; 429 and 5xx will pass. */
function isPermanent(status: number): boolean {
  return (
    status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429
  );
}

async function safeBody(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return "";
  }
}
