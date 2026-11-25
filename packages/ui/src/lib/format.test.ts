// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  describeDueDate,
  formatCount,
  formatDuration,
  formatLessonsToCertificate,
  formatQuantity,
  formatRelativeDay,
  formatTimeLeft,
  formatUnitCount,
  toPercent,
} from "./format";

/** Fixed clock: a Wednesday, so "this week" has days on both sides of it. */
const NOW = new Date("2026-03-11T10:00:00Z");
const daysFromNow = (days: number) =>
  new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000);

describe("formatDuration", () => {
  it.each([
    [0, "0 min"],
    [1, "1 min"],
    [59, "59 min"],
    [60, "1 hr"],
    [95, "1 hr 35 min"],
    [120, "2 hr"],
    [185, "3 hr 5 min"],
  ])("%i minutes reads as %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });

  it("never shows negative time", () => {
    expect(formatDuration(-10)).toBe("0 min");
  });
});

describe("formatTimeLeft", () => {
  it("says finished rather than '0 min left'", () => {
    expect(formatTimeLeft(0)).toBe("Finished");
    expect(formatTimeLeft(-5)).toBe("Finished");
  });

  it("frames remaining work as time", () => {
    expect(formatTimeLeft(12)).toBe("12 min left");
    expect(formatTimeLeft(90)).toBe("1 hr 30 min left");
  });
});

describe("unit counts", () => {
  it("singularises", () => {
    expect(formatUnitCount(1)).toBe("1 lesson");
    expect(formatUnitCount(3)).toBe("3 lessons");
  });

  it("switches to a certificate message when there is nothing left", () => {
    expect(formatLessonsToCertificate(0)).toBe("Certificate ready");
    expect(formatLessonsToCertificate(2)).toBe("2 lessons to your certificate");
  });
});

describe("describeDueDate", () => {
  it("has no tone when there is no due date", () => {
    const info = describeDueDate(null, NOW);
    expect(info.tone).toBe("none");
    expect(info.label).toBe("No due date");
  });

  it("names today and tomorrow instead of dating them", () => {
    expect(describeDueDate(NOW, NOW).label).toBe("Due today");
    expect(describeDueDate(daysFromNow(1), NOW).label).toBe("Due tomorrow");
  });

  it("uses the weekday inside the current week", () => {
    // Wednesday + 2 = Friday, still inside the Mon-start week.
    expect(describeDueDate(daysFromNow(2), NOW).label).toBe("Due Friday");
  });

  it("counts days for anything further out but still soon", () => {
    expect(describeDueDate(daysFromNow(6), NOW).label).toBe("Due in 6 days");
  });

  it("falls back to a date once it is far away, and drops to on-track", () => {
    const info = describeDueDate(daysFromNow(30), NOW);
    expect(info.tone).toBe("on-track");
    expect(info.label).toMatch(/^Due \d{1,2} \w{3}$/);
  });

  it("reports overdue work with how late it is", () => {
    expect(describeDueDate(daysFromNow(-1), NOW)).toMatchObject({
      tone: "overdue",
      label: "Overdue by 1 day",
    });
    expect(describeDueDate(daysFromNow(-4), NOW).label).toBe("Overdue by 4 days");
  });

  /**
   * The label and the tone come from one call precisely so a screen cannot
   * pair "Due Friday" with the overdue styling.
   */
  it("keeps tone and wording consistent across the whole range", () => {
    for (let offset = -10; offset <= 40; offset += 1) {
      const info = describeDueDate(daysFromNow(offset), NOW);
      if (info.label.startsWith("Overdue")) expect(info.tone).toBe("overdue");
      else if (info.tone === "overdue")
        throw new Error(`overdue tone on "${info.label}"`);
    }
  });
});

describe("formatRelativeDay", () => {
  it("prefers words for the recent past", () => {
    expect(formatRelativeDay(NOW, NOW)).toBe("Today");
    expect(formatRelativeDay(daysFromNow(-1), NOW)).toBe("Yesterday");
    expect(formatRelativeDay(daysFromNow(-3), NOW)).toBe("3 days ago");
  });

  it("falls back to a full date beyond a week", () => {
    expect(formatRelativeDay(daysFromNow(-30), NOW)).toMatch(/\d{1,2} \w{3} \d{4}/);
  });
});

describe("toPercent", () => {
  it("clamps and rounds", () => {
    expect(toPercent(1, 3)).toBe(33);
    expect(toPercent(5, 4)).toBe(100);
    expect(toPercent(-1, 4)).toBe(0);
  });

  it("does not divide by zero", () => {
    expect(toPercent(3, 0)).toBe(0);
  });
});

describe("formatCount", () => {
  it("groups thousands so columns line up", () => {
    expect(formatCount(1280)).toBe("1,280");
    expect(formatCount(7)).toBe("7");
  });
});

describe("formatQuantity", () => {
  it("says one of a thing in the singular", () => {
    expect(formatQuantity(1, "person", "people")).toBe("1 person");
    expect(formatQuantity(1, "course")).toBe("1 course");
  });

  it("says any other number in the plural, grouped", () => {
    expect(formatQuantity(0, "course")).toBe("0 courses");
    expect(formatQuantity(1280, "person", "people")).toBe("1,280 people");
  });
});
