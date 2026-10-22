import { describe, expect, it } from "vitest";

import { shapeOf } from "./logo-shape";

describe("shapeOf", () => {
  it("calls a logo twice as wide as tall or wider a wordmark", () => {
    expect(shapeOf(180, 40)).toBe("wide");
    expect(shapeOf(64, 32)).toBe("wide");
  });

  it("calls anything squarer a symbol, which needs the name beside it", () => {
    expect(shapeOf(360, 360)).toBe("compact");
    expect(shapeOf(60, 32)).toBe("compact");
    expect(shapeOf(32, 64)).toBe("compact");
  });

  it("does not guess when there is no size to go on", () => {
    expect(shapeOf(0, 0)).toBeNull();
    expect(shapeOf(300, 0)).toBeNull();
    expect(shapeOf(Number.NaN, 40)).toBeNull();
  });
});
