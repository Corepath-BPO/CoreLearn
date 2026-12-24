import { describe, expect, it } from "vitest";

import {
  FAILURES_ALLOWED,
  FAILURE_WINDOW_MS,
  SignInFailures,
} from "./sign-in-failures.js";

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
      expect(() => failures.attempt("ada@example.com")).not.toThrow();
    }
    expect(() => failures.attempt("ada@example.com")).toThrow(/Wait 15 minutes/);
  });

  it("counts an address however it is written", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) failures.attempt("Ada@Example.com ");
    expect(() => failures.attempt("ada@example.com")).toThrow();
  });

  it("leaves other addresses alone", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) failures.attempt("ada@example.com");
    expect(() => failures.attempt("bo@example.com")).not.toThrow();
  });

  it("lets the address try again once the oldest is fifteen minutes old", () => {
    const { failures, advance } = counter();
    failures.attempt("ada@example.com");
    advance(60_000);
    for (let i = 1; i < FAILURES_ALLOWED; i += 1) failures.attempt("ada@example.com");
    advance(FAILURE_WINDOW_MS - 60_000 - 1);
    expect(() => failures.attempt("ada@example.com")).toThrow(/Wait 1 minute,/);
    advance(1);
    expect(() => failures.attempt("ada@example.com")).not.toThrow();
  });

  it("is not counted again by a refused try, so the wait does not grow", () => {
    const { failures, advance } = counter();
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) failures.attempt("ada@example.com");
    for (let i = 0; i < 5; i += 1) {
      expect(() => failures.attempt("ada@example.com")).toThrow();
    }
    advance(FAILURE_WINDOW_MS);
    expect(() => failures.attempt("ada@example.com")).not.toThrow();
  });

  it("forgets the count after a right password or a reset", () => {
    const { failures } = counter();
    for (let i = 0; i < FAILURES_ALLOWED - 1; i += 1) failures.attempt("ada@example.com");
    failures.clear("ada@example.com");
    failures.attempt("ada@example.com");
    expect(() => failures.attempt("ada@example.com")).not.toThrow();
  });
});
