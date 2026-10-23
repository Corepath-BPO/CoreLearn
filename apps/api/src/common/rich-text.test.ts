import { describe, expect, it } from "vitest";

import { sanitizeRichText } from "./rich-text.js";

/**
 * Cleaning author-written HTML.
 *
 * Two halves, and both matter. Everything the editor can produce has to come
 * through untouched, or authors lose formatting on save and stop trusting the
 * builder. Everything it cannot produce has to go, because the only way to get
 * it into a request is to bypass the editor on purpose.
 */

describe("what the editor writes", () => {
  it("survives untouched", () => {
    const lesson = [
      "<h1>Before the shift</h1>",
      "<h2>What to check</h2>",
      "<p>Report <strong>anything</strong> that <em>hurt</em> someone, or <s>might</s> <u>could</u> have.</p>",
      "<ul><li><p>Near misses</p></li><li><p>Spills</p></li></ul>",
      '<ol start="3"><li><p>Third</p></li></ol>',
      "<blockquote><p>Report on the day.</p></blockquote>",
      "<pre><code>exit 0</code></pre>",
      "<p>Line one<br>line two</p>",
      "<hr>",
    ].join("");

    expect(sanitizeRichText(lesson)).toBe(lesson);
  });

  it("is what the seed is made of", () => {
    const seeded = "<h2>Spotting hazards</h2><p>Look up.</p><ul><li>Cables</li></ul>";
    expect(sanitizeRichText(seeded)).toBe(seeded);
  });

  it("keeps an ordinary link", () => {
    expect(
      sanitizeRichText('<p><a href="https://example.com/guide">the guide</a></p>'),
    ).toBe('<p><a href="https://example.com/guide">the guide</a></p>');
  });

  it("makes a link that opens a tab unable to reach back into this one", () => {
    // Tiptap's own output, and the shape an attacker would send with the rel
    // left off.
    expect(sanitizeRichText('<a href="https://example.com" target="_top">x</a>')).toBe(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">x</a>',
    );
  });
});

describe("what it cannot write", () => {
  it.each([
    ["a script element", "<p>hi</p><script>alert(1)</script>", "<p>hi</p>"],
    ["an event handler", '<p onclick="alert(1)">hi</p>', "<p>hi</p>"],
    [
      "an image with an error handler",
      '<img src=x onerror="alert(1)"><p>hi</p>',
      "<p>hi</p>",
    ],
    ["an svg with an onload", '<svg onload="alert(1)"></svg><p>hi</p>', "<p>hi</p>"],
    ["an iframe", '<iframe src="https://evil.example"></iframe><p>hi</p>', "<p>hi</p>"],
    ["a javascript: link", '<a href="javascript:alert(1)">x</a>', "<a>x</a>"],
    [
      "a javascript: link with the scheme disguised",
      '<a href="  jav&#x09;ascript:alert(1)">x</a>',
      "<a>x</a>",
    ],
    [
      "a data: link",
      '<a href="data:text/html,<script>alert(1)</script>">x</a>',
      "<a>x</a>",
    ],
    ["a style attribute", '<p style="position:fixed;inset:0">hi</p>', "<p>hi</p>"],
    ["a class attribute", '<p class="bg-destructive">hi</p>', "<p>hi</p>"],
    ["a data attribute", '<p data-slot="dev-toolbar">hi</p>', "<p>hi</p>"],
    ["a form", '<form action="https://evil.example"><input name="password"></form>', ""],
    ["a style element", "<style>body{display:none}</style><p>hi</p>", "<p>hi</p>"],
  ])("removes %s", (_name, dirty, clean) => {
    expect(sanitizeRichText(dirty)).toBe(clean);
  });

  it("does not let the parser be talked into a second meaning", () => {
    // The mutation-XSS shape: markup that reads as harmless to a naive
    // cleaner and as a live attribute once a browser re-parses it.
    const dirty =
      '<p><svg><p><style><img src=x onerror="alert(1)"></style></p></svg></p>';
    expect(sanitizeRichText(dirty)).not.toMatch(/onerror|<img|<svg|<style/i);
  });

  it("returns nothing at all for content that was nothing but an attack", () => {
    expect(sanitizeRichText("<script>alert(1)</script>")).toBe("");
  });
});
