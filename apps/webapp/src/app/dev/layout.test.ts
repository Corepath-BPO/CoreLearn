import { afterEach, describe, expect, it, vi } from "vitest";

import DevLayout from "./layout";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the design-system pages", () => {
  it("are not found in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => DevLayout({ children: "kitchen sink" })).toThrow(
      /NEXT_HTTP_ERROR_FALLBACK;404/,
    );
  });

  it("are shown in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(DevLayout({ children: "kitchen sink" })).toBe("kitchen sink");
  });
});
