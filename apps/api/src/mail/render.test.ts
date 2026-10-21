import { describe, expect, it } from "vitest";

import * as messages from "./messages.js";
import { escape, readableOn, renderEmail } from "./render.js";

/**
 * The email layout, and what each message says.
 *
 * The thing worth testing hard is escaping: every name and title in an email
 * was typed by a person, and an email client renders HTML like any other.
 */

const BRAND = {
  productName: "Northwind Academy",
  brandColor: "#7bc043",
  appUrl: "https://northwind.corelearn.app",
};

const date = (value: Date) => value.toISOString().slice(0, 10);

describe("the layout", () => {
  it("escapes everything a person typed", () => {
    const rendered = renderEmail(
      messages.courseAssigned({
        courseTitle: '<img src=x onerror="alert(1)">',
        courseSlug: "safety",
        dueAt: null,
        date,
      }),
      { ...BRAND, productName: "<b>Acme</b>" },
      'Nia "<script>"',
    );

    expect(rendered.html).not.toMatch(/<img|<script|<b>Acme/);
    expect(rendered.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(rendered.html).toContain("&lt;b&gt;Acme&lt;/b&gt;");
  });

  it("links into this organisation's app", () => {
    const rendered = renderEmail(
      messages.courseAssigned({
        courseTitle: "Safety",
        courseSlug: "safety",
        dueAt: null,
        date,
      }),
      BRAND,
      "Nia",
    );

    expect(rendered.html).toContain(
      'href="https://northwind.corelearn.app/courses/safety"',
    );
    expect(rendered.text).toContain(
      "Open the course: https://northwind.corelearn.app/courses/safety",
    );
  });

  it("leaves a link that is already absolute alone", () => {
    const rendered = renderEmail(
      messages.passwordReset({
        productName: "Northwind Academy",
        link: "https://northwind.corelearn.app/reset-password?token=abc",
      }),
      BRAND,
      null,
    );

    expect(rendered.text).toContain(
      "https://northwind.corelearn.app/reset-password?token=abc",
    );
    expect(rendered.text).not.toContain("corelearn.apphttps");
    // No name to greet somebody by is "Hi," rather than "Hi null,".
    expect(rendered.text).toContain("\nHi,\n");
  });

  it("says why it arrived, in both versions", () => {
    const rendered = renderEmail(
      messages.overdue({
        courseTitle: "Safety",
        courseSlug: "safety",
        dueAt: new Date("2026-10-20T00:00:00Z"),
        minutesLeft: 25,
        date,
      }),
      BRAND,
      "Nia",
    );

    expect(rendered.text).toContain("at most once a week");
    expect(rendered.html).toContain("at most once a week");
  });
});

describe("text on the brand colour", () => {
  it.each([
    ["#7bc043", "#111111", "Northwind's light green"],
    ["#ffd400", "#111111", "a yellow"],
    ["#2f4fb8", "#ffffff", "a mid blue"],
    ["#000000", "#ffffff", "black"],
    ["not-a-colour", "#ffffff", "nonsense, which gets the common case"],
  ])("%s takes %s (%s)", (hex, expected) => {
    expect(readableOn(hex)).toBe(expected);
  });
});

describe("escaping", () => {
  it("covers the five characters that matter in HTML", () => {
    expect(escape(`<a href="x" title='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    );
  });
});

describe("the weekly summary", () => {
  it("says the goal was met when it was", () => {
    const message = messages.weeklySummary({
      minutesThisWeek: 95,
      goalMinutes: 90,
      inProgress: [],
      dueSoon: [],
      date,
    });
    expect(message.subject).toBe("Your week: goal met");
    expect(message.lines[0]).toBe(
      "You spent 1 hour 35 min learning last week, which meets your 1 hour 30 min goal.",
    );
  });

  it("lists at most three of anything", () => {
    const message = messages.weeklySummary({
      minutesThisWeek: 10,
      goalMinutes: 90,
      inProgress: ["A", "B", "C", "D"].map((title) => ({ title, percent: 10 })),
      dueSoon: [],
      date,
    });
    expect(message.lines[1]).toBe("In progress: A (10%), B (10%), C (10%).");
  });
});
