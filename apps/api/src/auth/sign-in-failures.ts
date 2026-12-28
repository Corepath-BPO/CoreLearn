import { Injectable } from "@nestjs/common";

import { tooManyRequests } from "../common/api-error.js";

/** Wrong passwords allowed for one address inside the window. */
export const FAILURES_ALLOWED = 10;
/** How far back they are counted, and so how long the wait is at worst. */
export const FAILURE_WINDOW_MS = 15 * 60_000;
/** Past this many addresses, the ones with nothing left to count are let go. */
const PRUNE_AT = 10_000;

/**
 * Wrong passwords, counted per email address (DECISIONS 290).
 *
 * The throttler counts per IP, so somebody with many addresses to send from
 * could still work through a list of passwords for one account. This counts
 * for the account's side: ten wrong in fifteen minutes, and that address is
 * refused until the oldest of them is fifteen minutes old.
 *
 * Counted for every address, registered or not, and checked before any
 * password is, so a refusal takes the same path and says nothing about
 * whether there is an account. A right password, or a password reset, clears
 * the count: the refusal tells people to reset, so a reset has to end it.
 *
 * In memory, like the throttler: one count per API process. Production runs
 * one; before it runs more, this and the throttler move to a shared store
 * (Redis), or each process counts its own ten.
 */
@Injectable()
export class SignInFailures {
  private readonly failures = new Map<string, number[]>();

  /** The clock, replaceable by a test. Not a constructor argument, which Nest would try to inject. */
  now: () => number = Date.now;

  /**
   * Counts a try for the address, or refuses it if the address has used up
   * its ten. The check and the count are one synchronous step, so tries sent
   * together cannot all pass the check while the first password is still
   * being hashed (COR-47): the eleventh is refused however close behind the
   * first it arrives. Every try counts until a right password, or a reset,
   * clears the address.
   */
  attempt(email: string): void {
    const recent = this.recent(email);
    if (recent.length >= FAILURES_ALLOWED) {
      const minutes = Math.max(
        1,
        Math.ceil((recent[0]! + FAILURE_WINDOW_MS - this.now()) / 60_000),
      );
      throw tooManyRequests(
        `Too many wrong passwords for this address. Wait ${String(minutes)} ${
          minutes === 1 ? "minute" : "minutes"
        }, or reset your password.`,
      );
    }
    if (this.failures.size >= PRUNE_AT) this.prune();
    recent.push(this.now());
    this.failures.set(key(email), recent);
  }

  /** After a right password or a completed reset: the address starts again. */
  clear(email: string): void {
    this.failures.delete(key(email));
  }

  private recent(email: string): number[] {
    const since = this.now() - FAILURE_WINDOW_MS;
    return (this.failures.get(key(email)) ?? []).filter((at) => at > since);
  }

  private prune(): void {
    const since = this.now() - FAILURE_WINDOW_MS;
    for (const [email, times] of this.failures) {
      if (times.every((at) => at <= since)) this.failures.delete(email);
    }
  }
}

function key(email: string): string {
  return email.trim().toLowerCase();
}
