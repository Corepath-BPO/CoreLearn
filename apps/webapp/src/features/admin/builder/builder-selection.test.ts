import { describe, expect, it } from "vitest";
import { toId, type CourseDetail } from "@corelearn/contracts";

import {
  queryFromSelection,
  sameSelection,
  selectionFromQuery,
} from "./builder-selection";

/** DECISIONS 289: the checklist's address opens a lesson at one of its blocks. */

const page = {
  id: "u_page",
  title: "Daily checks",
  content: {
    type: "PAGE",
    blocks: [
      { id: toId("b_text"), kind: "TEXT", style: "PLAIN", html: "<p>Hi.</p>" },
      { id: toId("b_list"), kind: "LIST", style: "BULLETED", items: ["First point"] },
    ],
  },
};
const course = { sections: [{ units: [page] }] } as unknown as CourseDetail;

describe("?block=", () => {
  it("opens the lesson at a block it has", () => {
    expect(selectionFromQuery({ lesson: "u_page", block: "b_list" }, course)).toEqual({
      kind: "unit",
      unitId: "u_page",
      view: "details",
      block: "b_list",
    });
  });

  it("opens the lesson at the top for a block it does not have", () => {
    expect(selectionFromQuery({ lesson: "u_page", block: "b_gone" }, course)).toEqual({
      kind: "unit",
      unitId: "u_page",
      view: "details",
    });
  });

  it("is written back into the address, and only when there is one", () => {
    const at = {
      kind: "unit",
      unitId: "u_page",
      view: "details",
      block: "b_list",
    } as const;
    expect(queryFromSelection(at, course)).toBe("?lesson=u_page&block=b_list");
    expect(queryFromSelection({ ...at, block: undefined }, course)).toBe(
      "?lesson=u_page",
    );
  });

  it("makes the same lesson at another block a different place to go", () => {
    const top = { kind: "unit", unitId: "u_page", view: "details" } as const;
    expect(sameSelection(top, { ...top, block: "b_list" })).toBe(false);
    expect(sameSelection(top, { ...top })).toBe(true);
  });
});
