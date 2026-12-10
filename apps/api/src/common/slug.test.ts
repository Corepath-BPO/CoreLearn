import { describe, expect, it } from "vitest";
import { SlugSchema } from "@corelearn/contracts";

import { slugBase } from "./slug.js";

describe("slugBase", () => {
  it("hyphenates a title", () => {
    expect(slugBase("Fire Safety 101", "course")).toBe("fire-safety-101");
    expect(slugBase("  --Hello, World!--  ", "course")).toBe("hello-world");
  });

  it("falls back when the title has no letter or digit", () => {
    expect(slugBase("!!! ???", "course")).toBe("course");
    expect(slugBase("", "path")).toBe("path");
  });

  it("does not end in a hyphen when the cut lands on one", () => {
    // Sixty characters in, each of these slugs has a hyphen: the three titles
    // that could not be created as courses.
    const titles = [
      "MAINTENANCE PRO_How to Upload Invoices and Track Work Order Status",
      "PROPERTYWARE_CLIENTPORTAL-Paying Bills with Bill Pay MODULE 14",
      "PROPERTYWARE_GENERAL- Unable to find Record in Global Search- Module 4",
    ];

    for (const title of titles) {
      const slug = slugBase(title, "course");
      expect(slug.endsWith("-")).toBe(false);
      expect(slug.length).toBeLessThan(60);
      expect(SlugSchema.safeParse(slug).success).toBe(true);
    }

    expect(slugBase(titles[0] ?? "", "course")).toBe(
      "maintenance-pro-how-to-upload-invoices-and-track-work-order",
    );
  });

  it("cuts a long title mid-word at sixty characters", () => {
    const slug = slugBase("a".repeat(30) + " " + "b".repeat(50), "course");
    expect(slug).toBe("a".repeat(30) + "-" + "b".repeat(29));
    expect(SlugSchema.safeParse(slug).success).toBe(true);
  });

  it("is a slug for any run of punctuation around the cut", () => {
    for (let lead = 50; lead <= 62; lead += 1) {
      const slug = slugBase("x".repeat(lead) + " -- _ " + "tail words here", "course");
      expect(SlugSchema.safeParse(slug).success).toBe(true);
      expect(slug.length).toBeLessThanOrEqual(60);
    }
  });
});
