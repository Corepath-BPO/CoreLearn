import { describe, expect, it } from "vitest";

import {
  COMPLETION_CLOCK_SLACK_SECONDS,
  MAX_PLAYBACK_RATE,
  WATCH_GRACE_SECONDS,
  creditableWatchSeconds,
  firstUnfinishedUnitId,
  isMustWatch,
  lockedUnitIds,
  minimumReadSeconds,
  requiredWatchSeconds,
} from "./completion";

describe("lockedUnitIds", () => {
  const order = ["a", "b", "c", "d"];

  it("leaves only the first lesson open for somebody who has done nothing", () => {
    expect([...lockedUnitIds(order, new Set())]).toEqual(["b", "c", "d"]);
  });

  it("opens each lesson as the one before it is finished", () => {
    expect([...lockedUnitIds(order, new Set(["a"]))]).toEqual(["c", "d"]);
    expect([...lockedUnitIds(order, new Set(["a", "b"]))]).toEqual(["d"]);
  });

  it("locks nothing once everything is finished", () => {
    expect(lockedUnitIds(order, new Set(order)).size).toBe(0);
  });

  it("keeps a finished lesson open even behind an unfinished one", () => {
    // A lesson put in front of ones already done: they stay open to look
    // back at, and the ones after them wait for the new one.
    expect([...lockedUnitIds(order, new Set(["b", "c"]))]).toEqual(["d"]);
  });

  it("is empty for a course with no lessons", () => {
    expect(lockedUnitIds([], new Set()).size).toBe(0);
  });
});

describe("firstUnfinishedUnitId", () => {
  it("is the first lesson not yet finished", () => {
    expect(firstUnfinishedUnitId(["a", "b", "c"], new Set(["a"]))).toBe("b");
    expect(firstUnfinishedUnitId(["a", "b", "c"], new Set(["b"]))).toBe("a");
  });

  it("is null once every lesson is finished", () => {
    expect(firstUnfinishedUnitId(["a"], new Set(["a"]))).toBeNull();
  });
});

describe("minimumReadSeconds", () => {
  it("is half the estimate, at most two minutes", () => {
    expect(minimumReadSeconds(1)).toBe(30);
    expect(minimumReadSeconds(3)).toBe(90);
    expect(minimumReadSeconds(4)).toBe(120);
    expect(minimumReadSeconds(45)).toBe(120);
  });

  it("is never negative", () => {
    expect(minimumReadSeconds(-3)).toBe(0);
  });
});

describe("requiredWatchSeconds", () => {
  it("is the required share of the length, less a little grace", () => {
    expect(requiredWatchSeconds({ durationSeconds: 100, requiredPercent: 90 })).toBe(
      90 - WATCH_GRACE_SECONDS,
    );
    expect(requiredWatchSeconds({ durationSeconds: 300, requiredPercent: 100 })).toBe(
      300 - WATCH_GRACE_SECONDS,
    );
  });

  it("is nothing for a block nobody has to watch", () => {
    expect(requiredWatchSeconds({ durationSeconds: 100, requiredPercent: null })).toBe(0);
    expect(isMustWatch({ requiredPercent: null })).toBe(false);
    expect(isMustWatch({ requiredPercent: 50 })).toBe(true);
  });

  it("is never negative for a very short recording", () => {
    expect(requiredWatchSeconds({ durationSeconds: 1, requiredPercent: 50 })).toBe(0);
  });
});

describe("creditableWatchSeconds", () => {
  const base = { credited: 0, durationSeconds: 600 };

  it("credits what was watched when real time allows it", () => {
    expect(creditableWatchSeconds({ ...base, claimed: 30, elapsedSeconds: 30 })).toBe(30);
  });

  it("credits no more than the clock allows at the fastest speed", () => {
    // A ten-minute video claimed ten seconds after opening.
    expect(creditableWatchSeconds({ ...base, claimed: 600, elapsedSeconds: 10 })).toBe(
      10 * MAX_PLAYBACK_RATE + COMPLETION_CLOCK_SLACK_SECONDS,
    );
  });

  it("adds to what was credited before, rather than starting again", () => {
    expect(
      creditableWatchSeconds({ ...base, credited: 100, claimed: 600, elapsedSeconds: 5 }),
    ).toBe(100 + 5 * MAX_PLAYBACK_RATE + COMPLETION_CLOCK_SLACK_SECONDS);
  });

  it("never takes credit away when the player reports less", () => {
    expect(
      creditableWatchSeconds({ ...base, credited: 200, claimed: 20, elapsedSeconds: 60 }),
    ).toBe(200);
  });

  it("stops at the end of the recording", () => {
    expect(
      creditableWatchSeconds({ ...base, claimed: 9_999, elapsedSeconds: 3_600 }),
    ).toBe(600);
  });

  it("treats a clock that has gone backwards as no time at all", () => {
    expect(creditableWatchSeconds({ ...base, claimed: 600, elapsedSeconds: -50 })).toBe(
      COMPLETION_CLOCK_SLACK_SECONDS,
    );
  });
});
