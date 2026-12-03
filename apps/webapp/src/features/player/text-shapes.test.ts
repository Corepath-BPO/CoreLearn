import { describe, expect, it } from "vitest";

import { leadOf, plainTermsOf, shapesOf } from "./text-shapes";

describe("shapesOf", () => {
  it("draws a list of bold terms as term cards", () => {
    const html =
      "<p>Your Teaching area has:</p>" +
      "<ul><li><p><strong>My courses</strong> — build and edit the courses you teach.</p></li>" +
      "<li><p><strong>Grading:</strong> mark assignments.</p></li>" +
      "<li><strong>Progress</strong>: see who has finished.</li></ul>" +
      "<p>That is all.</p>";

    expect(shapesOf(html)).toEqual([
      { kind: "html", html: "<p>Your Teaching area has:</p>" },
      {
        kind: "terms",
        items: [
          { term: "My courses", text: "Build and edit the courses you teach." },
          { term: "Grading", text: "Mark assignments." },
          { term: "Progress", text: "See who has finished." },
        ],
      },
      { kind: "html", html: "<p>That is all.</p>" },
    ]);
  });

  it("leaves a bulleted list alone when any item is not a term", () => {
    const html =
      "<ul><li><p><strong>My courses</strong> — build them.</p></li><li><p>Just a point.</p></li></ul>";
    expect(shapesOf(html)).toEqual([{ kind: "html", html }]);
  });

  it("leaves a bold item with nothing after it alone", () => {
    const html =
      "<ul><li><p><strong>One</strong></p></li><li><p><strong>Two</strong></p></li></ul>";
    expect(shapesOf(html)).toEqual([{ kind: "html", html }]);
  });

  it("draws a numbered list as steps, keeping each step's markup", () => {
    const html =
      "<ol><li><p>Open <strong>My courses</strong>.</p></li><li><p>Give it a title.</p></li></ol>";
    expect(shapesOf(html)).toEqual([
      {
        kind: "steps",
        items: ["Open <strong>My courses</strong>.", "Give it a title."],
      },
    ]);
  });

  it("keeps a numbered list that continues an earlier one as a list", () => {
    const html = '<ol start="3"><li><p>Three.</p></li><li><p>Four.</p></li></ol>';
    expect(shapesOf(html)).toEqual([{ kind: "html", html }]);
  });

  it("keeps lists with lists inside them, and one-item lists, as they are", () => {
    const nested = "<ol><li><p>One</p><ul><li>a</li></ul></li><li><p>Two</p></li></ol>";
    const single = "<ol><li><p>Only</p></li></ol>";
    expect(shapesOf(nested)).toEqual([{ kind: "html", html: nested }]);
    expect(shapesOf(single)).toEqual([{ kind: "html", html: single }]);
  });

  it("reads a link whose address holds a > without losing its place", () => {
    const html =
      '<p><a href="https://example.com/?a=>b">x</a></p><ol><li>a</li><li>b</li></ol>';
    expect(shapesOf(html)).toEqual([
      { kind: "html", html: '<p><a href="https://example.com/?a=>b">x</a></p>' },
      { kind: "steps", items: ["a", "b"] },
    ]);
  });

  it("keeps unbalanced markup rather than dropping it", () => {
    const html = "<p>One</p><p>Two";
    expect(shapesOf(html)).toEqual([{ kind: "html", html }]);
  });
});

describe("leadOf", () => {
  it("takes the opening paragraph", () => {
    expect(leadOf("<p>Lead <strong>here</strong>.</p><p>Body.</p>")).toEqual({
      lead: "Lead <strong>here</strong>.",
      rest: "<p>Body.</p>",
    });
  });

  it("has no lead when the text opens with something else", () => {
    expect(leadOf("<h2>Title</h2><p>Body.</p>")).toBeNull();
    expect(leadOf("<p> </p><p>Body.</p>")).toBeNull();
  });

  it("drops an opening heading that repeats the title, and takes the paragraph after", () => {
    expect(
      leadOf(
        "<h2>Build &amp; ship</h2>\n<p>Lead.</p><ul><li>x</li></ul>",
        "Build & Ship",
      ),
    ).toEqual({
      lead: "Lead.",
      rest: "<ul><li>x</li></ul>",
    });
    expect(
      leadOf("<h2>Build &amp; ship</h2><ul><li>x</li></ul>", "Build & ship"),
    ).toEqual({
      lead: null,
      rest: "<ul><li>x</li></ul>",
    });
  });

  it("keeps a heading that says something else", () => {
    expect(leadOf("<h2>Before you go in</h2><p>Body.</p>", "Decide")).toBeNull();
  });
});

describe("plainTermsOf", () => {
  it("reads plain items written as term and meaning", () => {
    expect(plainTermsOf(["Owner: runs the place", "Learner — takes courses"])).toEqual([
      { term: "Owner", text: "Runs the place" },
      { term: "Learner", text: "Takes courses" },
    ]);
  });

  it("is null when any item is just a sentence", () => {
    expect(plainTermsOf(["Owner: runs the place", "Then carry on"])).toBeNull();
    expect(plainTermsOf(["Only one: item"])).toBeNull();
  });
});
