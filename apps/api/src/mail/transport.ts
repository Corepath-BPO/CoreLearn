/**
 * How an email leaves the API.
 *
 * Everything above this — what to say, to whom, whether they asked for it,
 * whether it was already sent — is the same whichever transport is plugged
 * in. Only this interface knows whether the message goes to Microsoft Graph,
 * to the Mailpit container, or into an array a test can read.
 */

export type OutgoingEmail = {
  to: { address: string; name: string | null };
  /**
   * Who it is from, as a person reads it: the organisation's product name.
   * Mailpit shows it. Graph cannot: Exchange sends under the mailbox's own
   * display name, CoreLearn, whatever a message asks for (DECISIONS 222).
   */
  fromName: string;
  /** Where replies go. Null: back to the sending mailbox, which nobody reads. */
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
};

export interface MailTransport {
  /** For logs, so a delivery record says which way it went. */
  readonly name: "graph" | "mailpit" | "memory";
  /** Resolves once the transport has accepted the message, or throws. */
  send(email: OutgoingEmail): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol("corelearn.mail-transport");

/**
 * A transport refused a message.
 *
 * `permanent` separates "this will never work" — a 400 for a malformed
 * address — from "try again later": a timeout, a 503, a throttle. The job
 * that sends retries the second kind and gives up on the first, rather than
 * hammering Microsoft with a request that will fail the same way every time.
 */
export class MailTransportError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "MailTransportError";
  }
}

/** Keeps what was sent. For tests that assert on email without sending any. */
export class MemoryTransport implements MailTransport {
  readonly name = "memory";
  readonly sent: OutgoingEmail[] = [];

  send(email: OutgoingEmail): Promise<void> {
    this.sent.push(email);
    return Promise.resolve();
  }

  /** Everything sent to one address, oldest first. */
  to(address: string): OutgoingEmail[] {
    return this.sent.filter((email) => email.to.address === address.toLowerCase());
  }

  clear(): void {
    this.sent.length = 0;
  }
}
