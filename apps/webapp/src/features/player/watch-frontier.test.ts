import { describe, expect, it } from "vitest";

import {
  FRONTIER_TOLERANCE_SECONDS,
  advancedFrontier,
  allowedSeek,
  formatClock,
} from "@/features/player/watch-frontier";

describe("advancedFrontier", () => {
  const at = 1_000_000;

  it("moves on as the video plays", () => {
    expect(
      advancedFrontier({
        frontier: 10,
        previous: { time: 10, at },
        time: 10.25,
        at: at + 250,
        playbackRate: 1,
      }),
    ).toBe(10.25);
  });

  it("moves on twice as fast at double speed", () => {
    expect(
      advancedFrontier({
        frontier: 10,
        previous: { time: 10, at },
        time: 12,
        at: at + 1000,
        playbackRate: 2,
      }),
    ).toBe(12);
  });

  it("does not move for a jump ahead, however it got there", () => {
    // Dragged from 10 to 280 between two updates a quarter of a second apart.
    expect(
      advancedFrontier({
        frontier: 10,
        previous: { time: 10, at },
        time: 280,
        at: at + 250,
        playbackRate: 1,
      }),
    ).toBe(10);
  });

  it("does not move for playing on from somewhere not yet watched", () => {
    expect(
      advancedFrontier({
        frontier: 10,
        previous: { time: 200, at },
        time: 200.25,
        at: at + 250,
        playbackRate: 1,
      }),
    ).toBe(10);
  });

  it("does not go backwards when the video is rewound", () => {
    expect(
      advancedFrontier({
        frontier: 90,
        previous: { time: 20, at },
        time: 20.25,
        at: at + 250,
        playbackRate: 1,
      }),
    ).toBe(90);
  });

  it("carries on from just past the frontier, as time updates land", () => {
    expect(
      advancedFrontier({
        frontier: 50,
        previous: { time: 50 + FRONTIER_TOLERANCE_SECONDS / 2, at },
        time: 51.2,
        at: at + 250,
        playbackRate: 1,
      }),
    ).toBe(51.2);
  });
});

describe("allowedSeek", () => {
  it("lets a must-watch video go back, or forward to what was watched", () => {
    expect(allowedSeek(120, 30, true)).toBe(30);
    expect(allowedSeek(120, 120, true)).toBe(120);
    expect(allowedSeek(120, 121, true)).toBe(121);
  });

  it("holds a must-watch video at what was watched", () => {
    expect(allowedSeek(120, 300, true)).toBe(120);
  });

  it("lets any other video go anywhere", () => {
    expect(allowedSeek(120, 300, false)).toBe(300);
  });
});

describe("formatClock", () => {
  it("reads as a player's time does", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(200)).toBe("3:20");
    expect(formatClock(389.7)).toBe("6:29");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});
