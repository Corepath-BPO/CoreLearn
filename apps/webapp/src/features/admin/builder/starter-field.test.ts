import { describe, expect, it } from "vitest";
import { EMBED_PLACEHOLDER_URL } from "@corelearn/contracts";

import {
  LIST_POINT_STAND_IN,
  listPointField,
  starterAddress,
  starterField,
} from "./starter-field";

/** DECISIONS 238, 289: starter values are shown as placeholders, not as words. */

describe("starterField", () => {
  it("shows a list's first point and an image's description as placeholders", () => {
    expect(starterField("First point")).toEqual({
      value: "",
      placeholder: "First point",
    });
    expect(starterField("Describe this image", "Read aloud")).toEqual({
      value: "",
      placeholder: "Describe this image",
    });
  });

  it("shows what the author wrote as it is", () => {
    expect(starterField("Forks down", "Read aloud")).toEqual({
      value: "Forks down",
      placeholder: "Read aloud",
    });
  });
});

describe("listPointField", () => {
  it("shows a point added with Add a point as a placeholder", () => {
    expect(listPointField(LIST_POINT_STAND_IN)).toEqual({
      value: "",
      placeholder: "Another point",
    });
    expect(listPointField("First point")).toEqual({
      value: "",
      placeholder: "First point",
    });
  });

  it("shows what the author wrote as it is", () => {
    expect(listPointField("Check the mast")).toEqual({
      value: "Check the mast",
      placeholder: undefined,
    });
  });
});

describe("starterAddress", () => {
  it("shows a new embed's stand-in address as an empty field", () => {
    const field = starterAddress(
      EMBED_PLACEHOLDER_URL,
      EMBED_PLACEHOLDER_URL,
      "https://…",
    );
    expect(field.value).toBe("");
    expect(field.placeholder).toBe("https://…");
  });

  it("stores what is typed, and the stand-in again once it is emptied", () => {
    const field = starterAddress(
      EMBED_PLACEHOLDER_URL,
      EMBED_PLACEHOLDER_URL,
      "https://…",
    );
    expect(field.stored("https://forms.example.org/a")).toBe(
      "https://forms.example.org/a",
    );
    expect(field.stored("  ")).toBe(EMBED_PLACEHOLDER_URL);
  });

  it("shows a real address as it is", () => {
    const field = starterAddress(
      "https://a.example/x",
      EMBED_PLACEHOLDER_URL,
      "https://…",
    );
    expect(field.value).toBe("https://a.example/x");
  });
});
