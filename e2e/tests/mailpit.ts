import { expect } from "@playwright/test";

/**
 * Reading email back out of Mailpit, the catcher the API sends to in e2e.
 *
 * Through Mailpit's REST API, so a spec can do what a person does with an
 * invitation: find it in their inbox, open it, follow the link. Only against
 * the real API — the mock sends no email.
 */

const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://localhost:8025";

type Summary = {
  ID: string;
  Subject: string;
  To: { Address: string }[];
  Created: string;
};

/**
 * The newest message to `address`, waiting for it to arrive.
 *
 * Waiting, because sending is a job: the request queues it, pg-boss picks it
 * up on its next poll, and only then does it reach Mailpit.
 *
 * `since` is for a seeded address, whose inbox still holds what earlier runs
 * sent it: only a message that arrived after then counts.
 */
export async function emailTo(
  address: string,
  options: { timeoutMs?: number; since?: Date } = {},
): Promise<{ subject: string; text: string; html: string }> {
  let found: Summary | undefined;

  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`,
        );
        if (!response.ok) return null;
        const body = (await response.json()) as { messages: Summary[] };
        // Newest first, so the first that is new enough is the newest.
        found = body.messages.find(
          (message) => !options.since || new Date(message.Created) >= options.since,
        );
        return found?.ID ?? null;
      },
      {
        message: `an email to ${address} in Mailpit at ${MAILPIT_URL}`,
        timeout: options.timeoutMs ?? 30_000,
        intervals: [500, 1000, 2000],
      },
    )
    .not.toBeNull();

  const message = (await (
    await fetch(`${MAILPIT_URL}/api/v1/message/${found!.ID}`)
  ).json()) as { Subject: string; Text: string; HTML: string };

  return { subject: message.Subject, text: message.Text, html: message.HTML };
}

/** The first link in an email's text that contains `path`. */
export function linkIn(email: { text: string }, path: string): string {
  const match = new RegExp(`https?://\\S*${path}\\S*`).exec(email.text);
  if (!match) throw new Error(`No ${path} link in the email:\n${email.text}`);
  return match[0];
}
