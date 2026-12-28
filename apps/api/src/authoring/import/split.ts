import { JSDOM } from "jsdom";

import { TITLE_CLASS } from "./docx.js";

/**
 * A document's HTML, split at its headings into modules and lessons.
 *
 * The rule, in the order it is applied (DECISIONS 303):
 *
 * 1. **The course's name** is the document's Title paragraph, if it has one.
 *    If not, and the shallowest heading appears exactly once, as the first
 *    heading, that heading is the name — a document that opens with
 *    "Fire safety" in Heading 1 and is divided by Heading 2 is called "Fire
 *    safety", not a course with one module of that name. Failing both, the
 *    caller's fallback (the file's name).
 * 2. **Two or more heading levels left:** the shallowest makes modules, the
 *    next makes lessons, and anything deeper stays inside its lesson as a
 *    heading.
 * 3. **One level:** each heading is a lesson, all in one module.
 * 4. **None:** the whole document is one lesson.
 *
 * Nothing in the document is dropped by the split. Text before the first
 * heading becomes an "Introduction" lesson; text between a module heading and
 * its first lesson becomes a lesson named after the module; a heading with
 * nothing under it becomes a lesson with the stand-in text the publish check
 * already looks for, so the author sees it needs writing.
 *
 * The HTML in the result is not cleaned. The caller sanitises each lesson.
 */

export const DEFAULT_MODULE_TITLE = "Module 1";
export const INTRODUCTION_TITLE = "Introduction";
const MAX_TITLE = 200;

export type SplitLesson = { title: string; html: string };
export type SplitModule = { title: string; lessons: SplitLesson[] };
export type SplitDocument = {
  title: string;
  modules: SplitModule[];
  tablesAsText: number;
};

type Token =
  | { kind: "heading"; level: number; text: string; html: string }
  | { kind: "content"; html: string };

export function splitDocument(
  html: string,
  options: { fallbackTitle: string },
): SplitDocument {
  const fragment = JSDOM.fragment(html);

  const tablesAsText = flattenTables(fragment);
  unwrapInPageLinks(fragment);
  const styledTitle = takeStyledTitle(fragment);

  const tokens = tokenize(fragment);
  let title = styledTitle;

  if (title === null) {
    const promoted = promotedTitle(tokens);
    if (promoted !== null) {
      title = promoted.text;
      tokens.splice(promoted.index, 1);
    }
  }
  const courseTitle = clip(title ?? options.fallbackTitle);

  const levels = headingLevels(tokens);
  const moduleLevel = levels.length >= 2 ? levels[0] : undefined;
  const lessonLevel = levels.length >= 2 ? levels[1] : levels[0];

  const modules: SplitModule[] = [];
  let module: SplitModule | null = null;
  let lesson: { title: string; parts: string[] } | null = null;
  const lessonParts = new Map<SplitLesson, string[]>();

  const openModule = (moduleTitle: string): SplitModule => {
    const made: SplitModule = { title: moduleTitle, lessons: [] };
    modules.push(made);
    return made;
  };
  const openLesson = (into: SplitModule, lessonTitle: string) => {
    const made: SplitLesson = { title: lessonTitle, html: "" };
    const parts: string[] = [];
    into.lessons.push(made);
    lessonParts.set(made, parts);
    return { title: lessonTitle, parts };
  };

  for (const token of tokens) {
    if (token.kind === "heading" && token.level === moduleLevel) {
      module = openModule(clip(token.text));
      lesson = null;
      continue;
    }

    if (token.kind === "heading" && token.level === lessonLevel) {
      module ??= openModule(
        moduleLevel === undefined ? DEFAULT_MODULE_TITLE : INTRODUCTION_TITLE,
      );
      lesson = openLesson(module, clip(token.text));
      continue;
    }

    // Content, or a heading deeper than a lesson, which stays inside it.
    if (lesson === null) {
      if (module === null) {
        module = openModule(
          moduleLevel === undefined ? DEFAULT_MODULE_TITLE : INTRODUCTION_TITLE,
        );
        lesson = openLesson(
          module,
          lessonLevel === undefined ? courseTitle : INTRODUCTION_TITLE,
        );
      } else {
        lesson = openLesson(module, module.title);
      }
    }
    lesson.parts.push(token.html);
  }

  // An empty document is still a course with somewhere to start writing.
  if (modules.length === 0) openModule(DEFAULT_MODULE_TITLE);
  for (const each of modules) {
    if (each.lessons.length === 0) {
      openLesson(each, each.title === DEFAULT_MODULE_TITLE ? courseTitle : each.title);
    }
    for (const made of each.lessons) {
      made.html = (lessonParts.get(made) ?? []).join("");
    }
  }

  return { title: courseTitle, modules, tablesAsText };
}

/**
 * A document's HTML as one lesson: its title, and the lesson's text divided
 * into sections, each of which becomes a text block (DECISIONS 305).
 *
 * The title is found as a course's is (rule 1 above). Then the shallowest
 * heading level left divides the lesson: each such heading starts a section,
 * and stays at the top of it as a heading, since a block has no title of its
 * own. Deeper headings stay inside their section. Text before the first
 * heading is a section too, and a document with no headings is one section.
 *
 * Nothing is dropped. Past `maxSections` the rest of the document stays
 * together in the last one. An empty document has no sections.
 *
 * The HTML in the result is not cleaned. The caller sanitises each section.
 */
export type LessonSections = { title: string; sections: string[]; tablesAsText: number };

export function splitLesson(
  html: string,
  options: { fallbackTitle: string; maxSections: number },
): LessonSections {
  const fragment = JSDOM.fragment(html);

  const tablesAsText = flattenTables(fragment);
  unwrapInPageLinks(fragment);
  let title = takeStyledTitle(fragment);

  const tokens = tokenize(fragment);
  if (title === null) {
    const promoted = promotedTitle(tokens);
    if (promoted !== null) {
      title = promoted.text;
      tokens.splice(promoted.index, 1);
    }
  }

  const dividing = headingLevels(tokens)[0];
  const sections: string[][] = [];
  for (const token of tokens) {
    const starts =
      token.kind === "heading" &&
      token.level === dividing &&
      sections.length < options.maxSections;
    const current = sections.at(-1);
    if (starts || current === undefined) sections.push([token.html]);
    else current.push(token.html);
  }

  return {
    title: clip(title ?? options.fallbackTitle),
    sections: sections.map((parts) => parts.join("")),
    tablesAsText,
  };
}

/**
 * Each table as a line of text per row, its cells joined by " · ".
 *
 * The lesson editor has no tables, and the sanitiser would otherwise run a
 * table's cells together into one paragraph. A row per line keeps them
 * readable until the author decides what they should be.
 */
function flattenTables(fragment: DocumentFragment): number {
  let count = 0;
  // Listed once: searching again after each table is slow in a document of many.
  for (const table of Array.from(fragment.querySelectorAll("table"))) {
    // A table inside another went with it, as part of its cell's text.
    if (!fragment.contains(table)) continue;
    const document = table.ownerDocument;
    const lines = Array.from(table.querySelectorAll("tr"))
      .map((row) =>
        Array.from(row.children)
          .map((cell) => squash(cell.textContent))
          .filter((text) => text.length > 0)
          .join(" · "),
      )
      .filter((line) => line.length > 0)
      .map((line) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        return paragraph;
      });
    table.replaceWith(...lines);
    count += 1;
  }
  return count;
}

/**
 * Links to a place in the document itself — footnote markers and their way
 * back, bookmarks — mean nothing once it is split into lessons, and the ids
 * they point at are removed by the sanitiser anyway. Their text stays.
 */
function unwrapInPageLinks(fragment: DocumentFragment): void {
  for (const link of Array.from(fragment.querySelectorAll("a"))) {
    const href = link.getAttribute("href");
    if (href === null || href.startsWith("#")) {
      link.replaceWith(...Array.from(link.childNodes));
    }
  }
}

function takeStyledTitle(fragment: DocumentFragment): string | null {
  let title: string | null = null;
  for (const paragraph of Array.from(fragment.querySelectorAll(`p.${TITLE_CLASS}`))) {
    const text = squash(paragraph.textContent);
    if (title === null && text.length > 0) {
      title = text;
      paragraph.remove();
    } else {
      paragraph.removeAttribute("class");
    }
  }
  return title;
}

function tokenize(fragment: DocumentFragment): Token[] {
  const tokens: Token[] = [];
  for (const node of Array.from(fragment.childNodes)) {
    if (node.nodeType === node.TEXT_NODE) {
      const text = squash(node.textContent);
      if (text.length > 0)
        tokens.push({ kind: "content", html: `<p>${escapeText(text)}</p>` });
      continue;
    }
    if (node.nodeType !== node.ELEMENT_NODE) continue;

    const element = node as Element;
    const match = /^H([1-6])$/.exec(element.tagName);
    if (match) {
      const text = squash(element.textContent);
      // An empty heading is a stray paragraph mark, not a boundary.
      if (text.length === 0) continue;
      tokens.push({
        kind: "heading",
        level: Number(match[1]),
        text,
        html: element.outerHTML,
      });
      continue;
    }
    tokens.push({ kind: "content", html: element.outerHTML });
  }
  return tokens;
}

function headingLevels(tokens: Token[]): number[] {
  const levels = new Set<number>();
  for (const token of tokens) if (token.kind === "heading") levels.add(token.level);
  return [...levels].sort((a, b) => a - b);
}

/** The shallowest heading, if it is used once and comes first. */
function promotedTitle(tokens: Token[]): { index: number; text: string } | null {
  const levels = headingLevels(tokens);
  const top = levels[0];
  if (top === undefined) return null;

  const tops = tokens.filter((token) => token.kind === "heading" && token.level === top);
  const index = tokens.findIndex((token) => token.kind === "heading");
  const first = tokens[index];
  if (tops.length !== 1 || first?.kind !== "heading" || first.level !== top) return null;
  return { index, text: first.text };
}

function squash(text: string | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function clip(text: string): string {
  return text.length <= MAX_TITLE ? text : `${text.slice(0, MAX_TITLE - 1).trimEnd()}…`;
}

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
