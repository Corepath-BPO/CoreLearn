/**
 * Lesson text, read for the shapes worth drawing. DECISIONS 274.
 *
 * Authors write lists, not cards. A bulleted list where every item starts
 * with a bold term and goes on to say what it is ("**My courses** — build and
 * edit the courses you teach") reads better as a set of cards, and a numbered
 * list as a row of steps; everything else stays prose. Nothing about the
 * lesson changes: this only decides how the same words are set.
 *
 * The HTML is the API's, cleaned to a short list of tags (rich-text.ts), so a
 * small tag walker is enough — there are no scripts, styles or comments to
 * trip over. It runs on the server's render as well as in the browser, which
 * is why it does not use the DOM.
 */

export type TermItem = { term: string; text: string };

export type TextShape =
  | { kind: "html"; html: string }
  | { kind: "terms"; items: TermItem[] }
  | { kind: "steps"; items: string[] };

type Piece = { tag: string | null; outer: string; inner: string };

/** An opening or closing tag, with quoted attribute values that may hold ">". */
const TAG =
  /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;

const VOID = new Set(["br", "hr", "img", "wbr", "input", "col", "area", "source"]);

/** The top-level elements of a fragment, and any loose text between them. */
function piecesOf(html: string): Piece[] {
  const pieces: Piece[] = [];
  let depth = 0;
  let openTag = "";
  let start = 0;
  let innerStart = 0;
  let textStart = 0;

  const pushText = (end: number) => {
    const text = html.slice(textStart, end);
    if (text.trim()) pieces.push({ tag: null, outer: text, inner: text });
  };

  for (const match of html.matchAll(TAG)) {
    const [whole, slash, rawName, , selfClosing] = match;
    const name = (rawName ?? "").toLowerCase();
    const at = match.index;
    const closing = slash === "/";
    const empty = VOID.has(name) || selfClosing === "/";

    if (depth === 0) {
      if (closing) continue; // A stray close: nothing to match it with.
      pushText(at);
      if (empty) {
        pieces.push({ tag: name, outer: whole, inner: "" });
        textStart = at + whole.length;
        continue;
      }
      openTag = name;
      start = at;
      innerStart = at + whole.length;
      depth = 1;
      continue;
    }

    if (empty) continue;
    if (closing) {
      depth -= 1;
      if (depth === 0) {
        const end = at + whole.length;
        pieces.push({
          tag: openTag,
          outer: html.slice(start, end),
          inner: html.slice(innerStart, at),
        });
        textStart = end;
      }
    } else {
      depth += 1;
    }
  }

  if (depth > 0) {
    // Unbalanced: keep the rest as it was rather than lose any of it.
    const rest = html.slice(start);
    pieces.push({ tag: null, outer: rest, inner: rest });
  } else {
    pushText(html.length);
  }
  return pieces;
}

/** An item's own words: Tiptap puts each list item's text in a paragraph. */
function itemBody(inner: string): string {
  const pieces = piecesOf(inner);
  const only = pieces[0];
  if (pieces.length === 1 && only?.tag === "p") return only.inner.trim();
  return inner.trim();
}

function hasText(html: string): boolean {
  return (
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .trim().length > 0
  );
}

const NESTED_LIST = /<(ul|ol)\b/i;

/** "say what it is" → "Say what it is", when the text starts with a letter. */
function capitalised(html: string): string {
  return html.replace(/^([a-z])/, (letter) => letter.toUpperCase());
}

/** "**Term** — what it is", in any of the ways people write the dash. */
function termOf(body: string): TermItem | null {
  if (NESTED_LIST.test(body)) return null;
  const match =
    /^<strong>([\s\S]+?)<\/strong>\s*(?:—|–|-|:|&mdash;|&ndash;)?\s*([\s\S]*)$/.exec(
      body,
    );
  if (!match) return null;
  const term = (match[1] ?? "").trim().replace(/\s*:$/, "");
  const text = (match[2] ?? "").trim();
  if (!hasText(term) || !hasText(text)) return null;
  return { term, text: capitalised(text) };
}

function listItems(inner: string): string[] | null {
  const pieces = piecesOf(inner);
  if (pieces.some((piece) => piece.tag !== "li")) return null;
  return pieces.map((piece) => itemBody(piece.inner));
}

/** A list as cards, when it reads as cards; null to leave it as it is. */
function shapeOfList(piece: Piece): TextShape | null {
  const items = listItems(piece.inner);
  if (!items || items.length < 2) return null;

  if (piece.tag === "ul") {
    const terms = items.map(termOf);
    if (terms.every((item): item is TermItem => item !== null)) {
      return { kind: "terms", items: terms };
    }
    return null;
  }

  // A numbered list that starts somewhere other than 1 is continuing an
  // earlier one, and its numbers would be wrong as cards.
  if (
    piece.tag === "ol" &&
    !/\bstart\s*=/.test(piece.outer.slice(0, piece.outer.indexOf(">")))
  ) {
    if (items.every((item) => hasText(item) && !NESTED_LIST.test(item))) {
      return { kind: "steps", items };
    }
  }
  return null;
}

/** A text block's HTML, cut into prose and the lists worth drawing as cards. */
export function shapesOf(html: string): TextShape[] {
  const shapes: TextShape[] = [];
  let prose = "";

  const flush = () => {
    if (prose.trim()) shapes.push({ kind: "html", html: prose });
    prose = "";
  };

  for (const piece of piecesOf(html)) {
    const shape = piece.tag === "ul" || piece.tag === "ol" ? shapeOfList(piece) : null;
    if (shape) {
      flush();
      shapes.push(shape);
    } else {
      prose += piece.outer;
    }
  }
  flush();
  return shapes;
}

/** Tags stripped and entities read, for a heading shown or compared as plain text. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING = /^h[1-4]$/;

/**
 * The opening paragraph of a lesson's text, to set larger under its title,
 * and what is left once it is taken.
 *
 * Text often opens by repeating the lesson's title as a heading, because that
 * is how an author starts a page. The band above already says it, so a
 * heading that matches `title` is dropped, and the paragraph after it is the
 * lead. Null when there is nothing to take: a different heading or a list
 * first has no lead, and is left as written.
 */
export function leadOf(
  html: string,
  title?: string,
): { lead: string | null; rest: string } | null {
  let pieces = piecesOf(html).filter((piece) => piece.tag !== null || piece.outer.trim());
  let dropped = false;

  const opening = pieces[0];
  if (
    title &&
    opening?.tag &&
    HEADING.test(opening.tag) &&
    plainText(opening.inner).toLowerCase() === plainText(title).toLowerCase()
  ) {
    pieces = pieces.slice(1);
    dropped = true;
  }

  const first = pieces[0];
  const join = (from: number) =>
    pieces
      .slice(from)
      .map((piece) => piece.outer)
      .join("");

  if (first?.tag !== "p" || !hasText(first.inner)) {
    return dropped ? { lead: null, rest: join(0) } : null;
  }
  return { lead: first.inner.trim(), rest: join(1) };
}

/**
 * Plain list items written as "Term — what it is" or "Term: what it is". A
 * List block's items are plain text, so the term has no bold to go by: every
 * item has to have the dash or the colon, with a short term before it.
 */
export function plainTermsOf(items: readonly string[]): TermItem[] | null {
  if (items.length < 2) return null;
  const terms = items.map((item) => {
    const match = /^([^:—–]{1,48}?)\s*(?:—|–|:)\s+(\S[\s\S]*)$/.exec(item.trim());
    if (!match) return null;
    return { term: (match[1] ?? "").trim(), text: capitalised((match[2] ?? "").trim()) };
  });
  return terms.every((term): term is TermItem => term !== null && term.term.length > 0)
    ? terms
    : null;
}
