import { describe, expect, it } from "vitest";

import {
  FIRE_SAFETY_ID,
  INITIAL_ITEMS,
  NOW,
  itemsForTab,
  markFinished,
  nextActionOf,
  scoreOf,
  todoOrder,
} from "@/features/dev/learner-prototype/prototype-state";

describe("the L1 prototype's To do list", () => {
  it("puts the overdue course first, then due, then renew soon, then undated", () => {
    expect(todoOrder(INITIAL_ITEMS).map((item) => item.id)).toEqual([
      FIRE_SAFETY_ID, // 3 days overdue
      "manual-handling", // due in 2 days
      "data-protection", // due in 12 days
      "forklift", // certificate runs out in 21 days
      "customer-calls", // in progress, no date
    ]);
  });

  it("leaves finished and expired courses off To do", () => {
    const ids = todoOrder(INITIAL_ITEMS).map((item) => item.id);
    expect(ids).not.toContain("first-aid");
    expect(ids).not.toContain("hazard-signs");
    expect(itemsForTab("EXPIRED", INITIAL_ITEMS).map((item) => item.id)).toEqual([
      "hazard-signs",
    ]);
  });

  it("names each row's action for what happens next", () => {
    const byId = new Map(INITIAL_ITEMS.map((item) => [item.id, item]));
    expect(nextActionOf(byId.get(FIRE_SAFETY_ID)!, NOW)).toBe("Resume");
    expect(nextActionOf(byId.get("data-protection")!, NOW)).toBe("Start");
    expect(nextActionOf(byId.get("forklift")!, NOW)).toBe("Open course");
  });

  it("moves a finished course to Completed and off To do", () => {
    const after = markFinished(INITIAL_ITEMS, FIRE_SAFETY_ID);
    expect(todoOrder(after)[0]?.id).toBe("manual-handling");
    expect(itemsForTab("COMPLETED", after).map((item) => item.id)).toContain(
      FIRE_SAFETY_ID,
    );
  });

  it("scores the quiz in whole percent", () => {
    expect(scoreOf({ q1: 0, q2: 1 })).toBe(100);
    expect(scoreOf({ q1: 0, q2: 0 })).toBe(50);
    expect(scoreOf({})).toBe(0);
  });
});
