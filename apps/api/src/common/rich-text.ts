import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";

/**
 * Author-written HTML, made safe to put in a page.
 *
 * Lesson text and course descriptions are stored as HTML and rendered with
 * `dangerouslySetInnerHTML`, because they are rich text and that is what rich
 * text is. The editor only ever produces nodes in its own schema, which is why
 * nothing bad has been stored so far — but the editor is in the browser, and
 * the API is a URL. An instructor who sends the request by hand skips it
 * entirely, and whatever they send is then run in the browser of every learner
 * and administrator who opens the lesson, with that person's session.
 *
 * So the API cleans it on the way in. Decision 079 said the editor was "not a
 * substitute for sanitising on the server"; this is the server.
 *
 * DOMPurify rather than a tokenizer-based cleaner, because the output is
 * parsed again by a browser, and the class of bug that matters here is the one
 * where the cleaner and the browser disagree about what a string means. A
 * cleaner that parses with a real HTML parser — jsdom's, which follows the
 * spec — has far less room to disagree. Its README is specific that jsdom is
 * the DOM to pair it with, at its latest version.
 */

/*
 * One window for the life of the process. Creating a jsdom per call would cost
 * tens of milliseconds on every save for no isolation that matters: DOMPurify
 * parses each input into a fresh document of its own.
 */
const { window } = new JSDOM("");
const purify = createDOMPurify(window);

/**
 * Exactly what Tiptap's StarterKit writes, and nothing else.
 *
 * Not "safe HTML" in general. An `<img>` is safe, but the editor cannot make
 * one, so a lesson containing one was not written in the editor — and the
 * shortest honest rule is that stored content is content the editor could
 * have produced. Headings go to six because StarterKit's schema does, even
 * though the toolbar offers two; pasting a document in brings the rest.
 */
const ALLOWED_TAGS = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "em",
  "s",
  "u",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "hr",
  "a",
];

/*
 * No `class` and no `style`. Neither can run script, but both let a lesson
 * dress itself up as the interface around it — a fake "Your session has ended"
 * banner in the app's own colours is a phishing page with our URL on it.
 * Tiptap's code blocks carry a `language-*` class; they lose it and keep the
 * code.
 */
const ALLOWED_ATTR = ["href", "target", "rel", "start"];

/*
 * A link that opens a new tab cannot be allowed to reach back into this one.
 * Both values are constants rather than anything taken from the input, which
 * is what makes it safe to set them after DOMPurify has finished validating.
 */
purify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A" && node.hasAttribute("target")) {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow");
  }
});

export function sanitizeRichText(html: string): string {
  return purify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}
