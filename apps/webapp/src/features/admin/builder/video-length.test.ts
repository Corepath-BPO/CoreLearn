import { describe, expect, it } from "vitest";

import { lengthFromPreview } from "./video-length";

/** DECISIONS 282: the preview fills in a new video's length, and only a new one's. */

const saved = { playbackUrl: "https://youtu.be/abc", durationSeconds: 600 };

describe("lengthFromPreview", () => {
  it("leaves the length of the video the lesson opened with", () => {
    // Saved at 10:00 by hand; the player reads 9:47. Opening it is not a change.
    expect(lengthFromPreview(587.2, saved, saved.playbackUrl)).toBeNull();
  });

  it("fills in the length of a video added or replaced since", () => {
    const replaced = { playbackUrl: "https://youtu.be/xyz", durationSeconds: 600 };
    expect(lengthFromPreview(125.4, replaced, saved.playbackUrl)).toBe(125);
  });

  it("fills in the first video put into an empty block", () => {
    const added = { playbackUrl: "/uploads/v.mp4", durationSeconds: 60 };
    expect(lengthFromPreview(90.6, added, null)).toBe(91);
  });

  it("changes nothing when the length is already right", () => {
    const added = { playbackUrl: "/uploads/v.mp4", durationSeconds: 91 };
    expect(lengthFromPreview(90.6, added, null)).toBeNull();
  });

  it("never stores less than a second, or a length it could not read", () => {
    const added = { playbackUrl: "/uploads/v.mp4", durationSeconds: 60 };
    expect(lengthFromPreview(0.2, added, null)).toBe(1);
    expect(lengthFromPreview(Number.NaN, added, null)).toBeNull();
    expect(lengthFromPreview(Number.POSITIVE_INFINITY, added, null)).toBeNull();
  });
});
