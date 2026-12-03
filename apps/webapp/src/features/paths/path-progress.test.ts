import { describe, expect, it } from "vitest";
import type { PathStep } from "@corelearn/contracts";

import { pathPercent } from "./path-progress";

const step = (status: PathStep["status"], progressPercent: number): PathStep =>
  ({ status, progressPercent, minutesRemaining: 0 }) as PathStep;

describe("pathPercent", () => {
  it("counts every course the same", () => {
    expect(pathPercent({ steps: [step("COMPLETED", 100), step("AVAILABLE", 0)] })).toBe(
      50,
    );
    expect(
      pathPercent({
        steps: [
          step("COMPLETED", 100),
          step("CURRENT", 50),
          step("LOCKED", 0),
          step("LOCKED", 0),
        ],
      }),
    ).toBe(38);
  });

  it("treats a finished course as 100 whatever its own number says", () => {
    expect(pathPercent({ steps: [step("COMPLETED", 0), step("AVAILABLE", 0)] })).toBe(50);
  });

  it("never rounds up to 100 while a course is unfinished", () => {
    const steps = [
      ...Array.from({ length: 199 }, () => step("COMPLETED", 100)),
      step("CURRENT", 10),
    ];
    expect(pathPercent({ steps })).toBe(99);
    expect(pathPercent({ steps: [step("COMPLETED", 100)] })).toBe(100);
  });

  it("is 0 for a path with no courses", () => {
    expect(pathPercent({ steps: [] })).toBe(0);
  });
});
