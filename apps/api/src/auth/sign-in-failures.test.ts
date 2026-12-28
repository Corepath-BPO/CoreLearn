import { describe, expect, it } from "vitest";

import {
  FAILURES_ALLOWED,
  FAILURE_WINDOW_MS,
  NETWORK_FAILURES_ALLOWED,
  SignInFailures,
} from "./sign-in-failures.js";

/** Each test's tries come from one client address unless it says otherwise. */
const NET = "203.0.113.7";

function counter(start = 1_000_000) {
  const failures = new SignInFailures();
  let at = start;
  failures.now = () => at;
  return { failures, advance: (ms: number) => (at += ms) };
}

describe("wrong passwords, per address", () => {
  it("allows ten, then refuses the address whatever the password", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) {
      expect(() => failures.attempt("ada@example.com", NET)).not.toThrow();
    }
    expect(() => failures.attempt("ada@example.com", NET)).toThrow(/Wait 15 minutes/);
  });

  it("counts an address however it is written", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1)
      failures.attempt("Ada@Example.com ", NET);
    expect(() => failures.attempt("ada@example.com", NET)).toThrow();
  });

  it("leaves other addresses alone", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1)
      failures.attempt("ada@example.com", NET);
    expect(() => failures.attempt("bo@example.com", NET)).not.toThrow();
  });

  it("lets the address try again once the oldest is fifteen minutes old", () => {
    const { failures, advance } = counter();
    failures.attempt("ada@example.com", NET);
    advance(60_000);
    for (let i = 1; i < FAILURES_ALLOWED; i += 1)
      failures.attempt("ada@example.com", NET);
    advance(FAILURE_WINDOW_MS - 60_000 - 1);
    expect(() => failures.attempt("ada@example.com", NET)).toThrow(/Wait 1 minute,/);
    advance(1);
    expect(() => failures.attempt("ada@example.com", NET)).not.toThrow();
  });

  it("is not counted again by a refused try, so the wait does not grow", () => {
    const { failures, advance } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1)
      failures.attempt("ada@example.com", NET);
    for (let i = 0; i < 5; i += 1) {
      expect(() => failures.attempt("ada@example.com", NET)).toThrow();
    }
    advance(FAILURE_WINDOW_MS);
    expect(() => failures.attempt("ada@example.com", NET)).not.toThrow();
  });

  it("forgets the count after a right password or a reset", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED - 1; i += 1)
      failures.attempt("ada@example.com", NET);
    failures.clear("ada@example.com");
    failures.attempt("ada@example.com", NET);
    expect(() => failures.attempt("ada@example.com", NET)).not.toThrow();
  });
});

describe("wrong passwords, per client address", () => {
  const person = (n: number) => `agent-${String(n)}@example.com`;

  it("counts nothing for an office that signs in correctly, however many there are", () => {
    const { failures } = counter();
    for (let n = 0; n < 1_000; n += 1) {
      failures.succeeded(failures.attempt(person(n), NET));
    }
    expect(() => failures.attempt(person(1_000), NET)).not.toThrow();
  });

  it("refuses a connection that tries a few passwords at each of many accounts", () => {
    const { failures } = counter();
    // Three guesses at each account: never near any one account's ten.
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED; n += 1) {
      failures.attempt(person(Math.floor(n / 3)), NET);
    }
    expect(() => failures.attempt("somebody-new@example.com", NET)).toThrow(
      /from your network\. Wait 15 minutes, then try again\./,
    );
    // Another connection is not affected.
    expect(() =>
      failures.attempt("somebody-new@example.com", "198.51.100.1"),
    ).not.toThrow();
  });

  it("refuses in the same words whatever the email, so it says nothing about accounts", () => {
    const { failures } = counter();
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED; n += 1)
      failures.attempt(person(n), NET);
    const refusal = (email: string) => {
      try {
        failures.attempt(email, NET);
      } catch (error) {
        return (error as Error).message;
      }
      return "let through";
    };
    expect(refusal(person(0))).toBe(refusal("nobody-at-all@example.com"));
  });

  it("does not let a right password wipe out the wrong ones before it", () => {
    const { failures } = counter();
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED - 1; n += 1)
      failures.attempt(person(n), NET);
    // The guesser signs in to an account of their own: only that try comes off.
    failures.succeeded(failures.attempt("guesser@example.com", NET));
    failures.attempt(person(999), NET);
    expect(() => failures.attempt(person(1_000), NET)).toThrow(/from your network/);
  });

  it("keeps the in-flight tries counted, so guesses sent together stop at the limit", () => {
    const { failures } = counter();
    let letThrough = 0;
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED * 2; n += 1) {
      try {
        failures.attempt(person(n), NET);
        letThrough += 1;
      } catch {
        // refused
      }
    }
    expect(letThrough).toBe(NETWORK_FAILURES_ALLOWED);
  });

  it("lets the connection try again as the oldest wrong password ages out", () => {
    const { failures, advance } = counter();
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED; n += 1)
      failures.attempt(person(n), NET);
    advance(FAILURE_WINDOW_MS - 1);
    expect(() => failures.attempt(person(-1), NET)).toThrow(/Wait 1 minute,/);
    advance(1);
    expect(() => failures.attempt(person(-1), NET)).not.toThrow();
  });

  it("does not count a try the email's own limit refused", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1)
      failures.attempt("ada@example.com", NET);
    for (let i = 0; i < 100; i += 1) {
      expect(() => failures.attempt("ada@example.com", NET)).toThrow(/for this address/);
    }
    // Ten counted, not a hundred and ten.
    for (let n = FAILURES_ALLOWED; n < NETWORK_FAILURES_ALLOWED; n += 1) {
      failures.attempt(person(n), NET);
    }
    expect(() => failures.attempt(person(-1), NET)).toThrow(/from your network/);
  });
});
