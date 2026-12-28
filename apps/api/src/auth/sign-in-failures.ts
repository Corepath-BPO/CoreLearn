import { Injectable } from "@nestjs/common";

import { tooManyRequests } from "../common/api-error.js";

/** Wrong passwords allowed for one email address inside the window. */
export const FAILURES_ALLOWED = 10;
/**
 * Wrong passwords allowed from one client address (one office's connection)
 * inside the window, across every email address. 75 in fifteen minutes is the
 * 300 an hour the old five-a-minute limit let one connection try, so guessing
 * across many accounts is no easier than it was (DECISIONS 309).
 */
export const NETWORK_FAILURES_ALLOWED = 75;
/** How far back they are counted, and so how long the wait is at worst. */
export const FAILURE_WINDOW_MS = 15 * 60_000;
/** Past this many keys, the ones with nothing left to count are let go. */
const PRUNE_AT = 10_000;

/**
 * One try at a password, as counted. Handed back to `succeeded` when the
 * password was right, so exactly this try comes off the client address's
 * count and nobody else's.
 */
export interface SignInTry {
  readonly email: string;
  readonly from: string;
  readonly at: number;
}

/**
 * Wrong passwords, counted per email address (DECISIONS 290) and per client
 * address (DECISIONS 309).
 *
 * Per email: somebody sending from many addresses cannot work through a list
 * of passwords for one account. Ten in fifteen minutes, and that email is
 * refused until the oldest of them is fifteen minutes old. A right password,
 * or a password reset, clears it.
 *
 * Per client address: one connection cannot try a few passwords at each of
 * many accounts. Seventy-five in fifteen minutes. A right password takes only
 * its own try off, never the others: otherwise somebody could sign in to an
 * account of their own between guesses and keep the count at nothing. So a
 * whole office signing in correctly counts nothing at all, and only its
 * mistyped passwords add up.
 *
 * Both are counted for every email, registered or not, and checked before any
 * password is, so a refusal takes the same path and says nothing about
 * whether there is an account.
 *
 * In memory, like the throttler: one count per API process. Production runs
 * one; before it runs more, this and the throttler move to a shared store
 * (Redis), or each process counts its own.
 */
@Injectable()
export class SignInFailures {
  private readonly byEmail = new Window();
  private readonly byNetwork = new Window();

  /** The clock, replaceable by a test. Not a constructor argument, which Nest would try to inject. */
  now: () => number = Date.now;

  /**
   * Counts a try for the email and the client address, or refuses it if
   * either has used up its allowance. The check and the count are one
   * synchronous step, so tries sent together cannot all pass the check while
   * the first password is still being hashed (COR-47). A refused try is not
   * counted, so the wait does not grow.
   */
  attempt(email: string, from: string): SignInTry {
    const now = this.now();
    const since = now - FAILURE_WINDOW_MS;
    const emailKey = key(email);

    const network = this.byNetwork.recent(from, since);
    if (network.length >= NETWORK_FAILURES_ALLOWED) {
      throw tooManyRequests(
        `Too many wrong passwords from your network. Wait ${waitFor(network, now)}, then try again.`,
      );
    }

    const recent = this.byEmail.recent(emailKey, since);
    if (recent.length >= FAILURES_ALLOWED) {
      throw tooManyRequests(
        `Too many wrong passwords for this address. Wait ${waitFor(recent, now)}, or reset your password.`,
      );
    }

    this.byNetwork.add(from, network, now, since);
    this.byEmail.add(emailKey, recent, now, since);
    return { email: emailKey, from, at: now };
  }

  /**
   * After a right password: the email starts again, and this one try comes
   * off the client address's count.
   */
  succeeded(attempt: SignInTry): void {
    this.byEmail.delete(attempt.email);
    this.byNetwork.takeBack(attempt.from, attempt.at);
  }

  /** After a completed reset: the email starts again. */
  clear(email: string): void {
    this.byEmail.delete(key(email));
  }
}

/** Times of tries per key, oldest first. */
class Window {
  private readonly tries = new Map<string, number[]>();

  recent(key: string, since: number): number[] {
    return (this.tries.get(key) ?? []).filter((at) => at > since);
  }

  add(key: string, recent: number[], at: number, since: number): void {
    if (this.tries.size >= PRUNE_AT) this.prune(since);
    recent.push(at);
    this.tries.set(key, recent);
  }

  takeBack(key: string, at: number): void {
    const times = this.tries.get(key);
    if (!times) return;
    const index = times.indexOf(at);
    if (index >= 0) times.splice(index, 1);
    if (times.length === 0) this.tries.delete(key);
  }

  delete(key: string): void {
    this.tries.delete(key);
  }

  private prune(since: number): void {
    for (const [key, times] of this.tries) {
      if (times.every((at) => at <= since)) this.tries.delete(key);
    }
  }
}

function waitFor(recent: number[], now: number): string {
  const minutes = Math.max(1, Math.ceil((recent[0]! + FAILURE_WINDOW_MS - now) / 60_000));
  return `${String(minutes)} ${minutes === 1 ? "minute" : "minutes"}`;
}

function key(email: string): string {
  return email.trim().toLowerCase();
}
