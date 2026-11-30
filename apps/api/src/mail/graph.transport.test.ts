import { describe, expect, it } from "vitest";

import { GraphTransport } from "./graph.transport.js";
import { MailTransportError, type OutgoingEmail } from "./transport.js";

/**
 * The two requests the Graph transport makes, checked against the documented
 * protocol: a client-credentials token from Entra, then sendMail as the
 * mailbox.
 *
 * Against a stand-in for fetch, which tests the shape of what is sent rather
 * than whether Microsoft accepts it. Whether Microsoft accepts it is a live
 * send, done by hand with the real app registration — and recorded in
 * PROGRESS when it has been.
 */

const CONFIG = {
  tenantId: "11111111-2222-3333-4444-555555555555",
  clientId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  clientSecret: "not-a-real-secret",
  mailbox: "no-reply@example.com",
};

const EMAIL: OutgoingEmail = {
  to: { address: "learner@example.com", name: null },
  fromName: "Northwind Academy",
  replyTo: null,
  subject: "You're invited",
  html: "<p>Hello</p>",
  text: "Hello",
};

type Call = { url: string; init: RequestInit; body: string };

function fakeGraph(responses: Response[]) {
  const calls: Call[] = [];
  const http = ((url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
      init: init ?? {},
      body: bodyText(init?.body),
    });
    const next = responses.shift();
    if (!next) return Promise.reject(new Error("Unexpected request"));
    return Promise.resolve(next);
  }) as typeof fetch;
  return { calls, http };
}

/** The two body types the transport sends: a form, and base64 MIME as a string. */
function bodyText(body: RequestInit["body"]): string {
  if (body instanceof URLSearchParams) return body.toString();
  if (typeof body === "string") return body;
  return "";
}

/** The MIME message a sendMail call carried. */
function sent(call: Call | undefined): string {
  return Buffer.from(call?.body ?? "", "base64").toString("utf8");
}

const token = (expiresIn = 3599) =>
  new Response(
    JSON.stringify({
      token_type: "Bearer",
      expires_in: expiresIn,
      access_token: "tok-1",
    }),
    {
      status: 200,
    },
  );
const accepted = () => new Response(null, { status: 202 });

describe("sending through Microsoft Graph", () => {
  it("asks Entra for an app token, the documented way", async () => {
    const { calls, http } = fakeGraph([token(), accepted()]);
    await new GraphTransport(CONFIG, http).send(EMAIL);

    const [tokenCall] = calls;
    expect(tokenCall?.url).toBe(
      `https://login.microsoftonline.com/${CONFIG.tenantId}/oauth2/v2.0/token`,
    );
    expect(tokenCall?.init.method).toBe("POST");

    const form = new URLSearchParams(tokenCall?.body);
    expect(Object.fromEntries(form)).toEqual({
      client_id: CONFIG.clientId,
      client_secret: CONFIG.clientSecret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    });
  });

  it("sends as the mailbox, as MIME with both versions in it", async () => {
    const { calls, http } = fakeGraph([token(), accepted()]);
    await new GraphTransport(CONFIG, http).send(EMAIL);

    const send = calls[1];
    expect(send?.url).toBe(
      "https://graph.microsoft.com/v1.0/users/no-reply%40example.com/sendMail",
    );
    const headers = send?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok-1");
    // The documented shape for MIME: base64 in a text/plain body.
    expect(headers["Content-Type"]).toBe("text/plain");
    expect(send?.body).toMatch(/^[A-Za-z0-9+/]+=*$/);

    // What is in it is mime.test.ts's to check; here, that it is the message.
    const mime = sent(send);
    expect(mime).toContain("To: <learner@example.com>\r\n");
    expect(mime).toContain("Subject: You're invited\r\n");
    expect(mime).toMatch(/Content-Type: multipart\/alternative;\r\n boundary="[^"]+"/);
    expect(mime).toContain("Content-Type: text/plain; charset=utf-8\r\n");
    expect(mime).toContain("Content-Type: text/html; charset=utf-8\r\n");
    expect(mime).not.toContain("Reply-To:");
  });

  it("sends replies where the organisation said, when it said", async () => {
    const { calls, http } = fakeGraph([token(), accepted()]);
    await new GraphTransport(CONFIG, http).send({ ...EMAIL, replyTo: "help@acme.test" });

    expect(sent(calls[1])).toContain("Reply-To: <help@acme.test>\r\n");
  });

  it("refuses an address a header cannot carry before asking Microsoft anything", async () => {
    const { calls, http } = fakeGraph([]);
    const error = await new GraphTransport(CONFIG, http)
      .send({ ...EMAIL, to: { address: "a@b.test\r\nBcc: c@d.test", name: null } })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailTransportError);
    expect((error as MailTransportError).permanent).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("reuses a token until shortly before it expires", async () => {
    let now = 0;
    const { calls, http } = fakeGraph([
      token(3600),
      accepted(),
      accepted(),
      token(3600),
      accepted(),
    ]);
    const transport = new GraphTransport(CONFIG, http, () => now);

    await transport.send(EMAIL);
    now = 30 * 60_000;
    await transport.send(EMAIL);
    // Inside the last minute of the hour: a fresh one, not a token that may
    // lapse in flight.
    now = 59.5 * 60_000;
    await transport.send(EMAIL);

    expect(
      calls.filter((call) => call.url.includes("login.microsoftonline.com")),
    ).toHaveLength(2);
  });

  it("drops a token Graph rejects, so the retry asks for a new one", async () => {
    const { calls, http } = fakeGraph([
      token(),
      new Response("expired", { status: 401 }),
      token(),
      accepted(),
    ]);
    const transport = new GraphTransport(CONFIG, http);

    await expect(transport.send(EMAIL)).rejects.toMatchObject({ permanent: false });
    await transport.send(EMAIL);

    expect(
      calls.filter((call) => call.url.includes("login.microsoftonline.com")),
    ).toHaveLength(2);
  });

  it.each([
    [400, true, "a malformed message will fail the same way every time"],
    [403, true, "a missing Mail.Send permission will not grant itself"],
    [429, false, "throttling passes"],
    [503, false, "an outage passes"],
  ])("treats %i as permanent: %s (%s)", async (status, permanent) => {
    const { http } = fakeGraph([token(), new Response("no", { status })]);
    const error = await new GraphTransport(CONFIG, http)
      .send(EMAIL)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MailTransportError);
    expect((error as MailTransportError).permanent).toBe(permanent);
  });

  it("never puts the secret in an error", async () => {
    const { http } = fakeGraph([
      new Response(JSON.stringify({ error: "invalid_client" }), { status: 401 }),
    ]);
    const error = await new GraphTransport(CONFIG, http)
      .send(EMAIL)
      .catch((e: unknown) => e);

    expect(String((error as Error).message)).not.toContain(CONFIG.clientSecret);
    expect((error as MailTransportError).permanent).toBe(true);
  });
});
