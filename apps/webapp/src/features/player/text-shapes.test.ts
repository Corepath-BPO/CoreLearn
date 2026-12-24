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

/*
 * What comes out is set with dangerouslySetInnerHTML (reading-blocks.tsx,
 * unit-page.tsx). The API cleans lesson HTML before it is stored
 * (rich-text.ts), and that is the defence. What this module must not do is
 * build markup of its own out of the pieces it cuts: every tag it hands back
 * has to be one that was in what it was given, character for character, and
 * it must not lose the "<" that keeps an escaped tag text.
 */
describe("hostile HTML", () => {
  const HOSTILE = [
    `<p>Hi</p><script>alert(1)</script>`,
    `<img src=x onerror="alert(1)">`,
    `<p title="a>b<script>alert(1)</script>">quoted</p>`,
    `<p title='<img src=x onerror=alert(1)>'>single-quoted</p>`,
    `<ul><li><strong>Term</strong> — <img src=x onerror=alert(1)></li><li><strong>Two</strong> — <a href="javascript:alert(1)">x</a></li></ul>`,
    `<ol><li>Step <svg onload=alert(1)></li><li>Two</li></ol>`,
    `<ul><li><strong>a</strong> — b</li><li><strong>c</strong> — d`,
    `</ul></li><script>alert(1)</script><ul>`,
    `<!-- <script>alert(1)</script> --><p>x</p>`,
    `<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>`,
    `<ul><li><p><strong>T</strong> — x</p></li><li><p><strong>U</strong> — <iframe src="//evil"></iframe></p></li></ul>`,
    `<p>a<</p>script>alert(1)<p>/script></p>`,
  ];

  const tagsIn = (html: string) => html.match(/<[^>]*>?/g) ?? [];

  const outputsOf = (html: string): string[] => {
    const out: string[] = [];
    for (const shape of shapesOf(html)) {
      if (shape.kind === "html") out.push(shape.html);
      else if (shape.kind === "steps") out.push(...shape.items);
      else for (const item of shape.items) out.push(item.term, item.text);
    }
    const lead = leadOf(html);
    if (lead) out.push(lead.lead ?? "", lead.rest);
    return out;
  };

  it.each(HOSTILE)("hands back only tags it was given: %s", (html) => {
    for (const output of outputsOf(html)) {
      for (const tag of tagsIn(output)) expect(html).toContain(tag);
    }
  });

  it.each(HOSTILE)("adds no '<' of its own: %s", (html) => {
    const count = (s: string) => s.split("<").length - 1;
    const text = shapesOf(html)
      .map((shape) =>
        shape.kind === "html"
          ? shape.html
          : shape.kind === "steps"
            ? shape.items.join("")
            : shape.items.map((item) => item.term + item.text).join(""),
      )
      .join("");
    expect(count(text)).toBeLessThanOrEqual(count(html));
  });

  it("leaves escaped markup escaped", () => {
    const html = `<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>`;
    expect(shapesOf(html)).toEqual([{ kind: "html", html }]);
  });
});
