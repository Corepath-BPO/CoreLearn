import {
  MailTransportError,
  type MailTransport,
  type OutgoingEmail,
} from "./transport.js";

/**
 * The Mailpit container from docker-compose, through its HTTP send API.
 *
 * HTTP rather than SMTP, so development needs no mail library that
 * production does not use: production speaks to Graph over HTTP, and so does
 * this. Mailpit shows every message at http://localhost:8025, and the e2e
 * suite reads them back through the same API.
 */
export class MailpitTransport implements MailTransport {
  readonly name = "mailpit";

  constructor(
    private readonly baseUrl: string,
    private readonly fromAddress: string,
    private readonly http: typeof fetch = fetch,
  ) {}

  async send(email: OutgoingEmail): Promise<void> {
    let response: Response;
    try {
      response = await this.http(new URL("/api/v1/send", this.baseUrl), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: this.fromAddress, Name: email.fromName },
          To: [{ Email: email.to.address, Name: email.to.name ?? "" }],
          Subject: email.subject,
          Text: email.text,
          HTML: email.html,
          ...(email.replyTo ? { ReplyTo: [{ Email: email.replyTo }] } : {}),
        }),
      });
    } catch (error) {
      throw new MailTransportError(
        `Mailpit is not reachable at ${this.baseUrl} — is it running? \`docker compose up -d mailpit\`. (${String(error)})`,
        false,
      );
    }

    if (!response.ok) {
      throw new MailTransportError(
        `Mailpit refused the message: ${String(response.status)}`,
        response.status < 500,
      );
    }
  }
}
