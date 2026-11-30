import { randomUUID } from "node:crypto";

import { MailTransportError, type OutgoingEmail } from "./transport.js";

/**
 * One email as a MIME message: the plain-text and the HTML version side by
 * side, as `multipart/alternative`.
 *
 * Graph's JSON `sendMail` carries one body, so the plain-text version
 * `renderEmail` writes never left the building. Spam filters count a message
 * with only HTML against it, and a reader set to plain text got the HTML
 * flattened by their client instead of the version written for them.
 * Graph also takes the whole message as MIME, which is the only way to send
 * both (DECISIONS 270).
 *
 * Written against RFC 5322, 2045 and 2047 rather than with a mail library,
 * for the reason DECISIONS 180 gives for Graph itself: a library would bring
 * a great deal to do the little this needs. What it does need is the
 * encoding done carefully:
 *
 * - Every header value is one line. A course title or a name with a line
 *   break in it would otherwise be a header of its own: `Bcc:` included.
 * - Anything not plain ASCII is an RFC 2047 encoded word, in UTF-8.
 * - Both bodies are quoted-printable: readable as it is, under 76 characters a
 *   line, and safe for any character.
 *
 * There is no `From`. Exchange sends as the mailbox, under its own display
 * name, whatever a message says (DECISIONS 222), and sets the header itself.
 * No `Date` or `Message-ID` either, for the same reason.
 */
export function composeMime(email: OutgoingEmail, boundary = newBoundary()): string {
  const headers = [
    `To: ${mailbox(email.to.address, email.to.name, "To: ".length)}`,
    ...(email.replyTo
      ? [`Reply-To: ${mailbox(email.replyTo, null, "Reply-To: ".length)}`]
      : []),
    `Subject: ${headerText(email.subject, "Subject: ".length)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative;${CRLF} boundary="${boundary}"`,
  ];

  // Plain text first and HTML last: in `multipart/alternative` the last part
  // a client can show is the one it shows (RFC 2046 5.1.4).
  const part = (type: "plain" | "html", content: string) =>
    [
      `--${boundary}`,
      `Content-Type: text/${type}; charset=utf-8`,
      "Content-Transfer-Encoding: quoted-printable",
      "",
      quotedPrintable(content),
    ].join(CRLF);

  return [
    ...headers,
    "",
    part("plain", email.text),
    part("html", email.html),
    `--${boundary}--`,
    "",
  ].join(CRLF);
}

const CRLF = "\r\n";

/**
 * A boundary no body can contain: `=_` never occurs in quoted-printable,
 * where `=` is always followed by two hex digits or a line break.
 */
function newBoundary(): string {
  return `=_CoreLearn_${randomUUID()}`;
}

/** `"Name" <address>`, or `<address>` with no name. */
function mailbox(address: string, name: string | null, offset: number): string {
  // The contracts validate addresses long before this, but this is where an
  // address becomes part of a header, so this is where it has to be safe.
  if (!/^[^\s<>()[\]\\,;:"@]+@[^\s<>()[\]\\,;:"@]+$/.test(address)) {
    throw new MailTransportError(
      `Not an address a header can carry: ${JSON.stringify(address)}`,
      true,
    );
  }

  const display = name === null ? "" : oneLine(name).trim();
  if (display === "") return `<${address}>`;

  if (isPlainAscii(display)) {
    return `"${display.replaceAll(/[\\"]/g, (c) => `\\${c}`)}" <${address}>`;
  }

  // Encoded words keep their lines to 76 characters; the address goes on a
  // line of its own when it would not fit after the last of them.
  const phrase = encodedWords(display, offset);
  const lines = phrase.split(CRLF);
  const last = (lines.at(-1) ?? "").length + (lines.length === 1 ? offset : 0);
  return last + ` <${address}>`.length > 76
    ? `${phrase}${CRLF} <${address}>`
    : `${phrase} <${address}>`;
}

/**
 * Unstructured header text, such as a subject.
 *
 * Plain ASCII stays readable, folded at spaces to keep lines short;
 * anything else is encoded words. `offset` is the length of the header's
 * name, which shares the first line.
 */
function headerText(value: string, offset: number): string {
  const text = oneLine(value);
  // `=?` in plain text would read as the start of an encoded word.
  if (!isPlainAscii(text) || text.includes("=?")) return encodedWords(text, offset);
  return fold(text, offset);
}

/** Every run of line breaks and other control characters becomes one space. */
function oneLine(value: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are the point
  return value.replaceAll(/[\u0000-\u001f\u007f]+/g, " ");
}

function isPlainAscii(value: string): boolean {
  return /^[\x20-\x7e]*$/.test(value);
}

/**
 * Lines of at most 78 characters, broken at spaces (RFC 5322 2.1.1). A word
 * longer than that stays whole: 998 is the hard limit, and nothing written in
 * the app is a single word that long.
 */
function fold(text: string, offset: number): string {
  const lines: string[] = [];
  let line = "";
  let room = 78 - offset;
  for (const word of text.split(" ")) {
    // An empty word is a second space in a row: kept on this line, so the
    // fold does not swallow it.
    if (line !== "" && word !== "" && line.length + 1 + word.length > room) {
      lines.push(line);
      line = word;
      room = 78 - 1; // A continuation line starts with the folding space.
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  lines.push(line);
  return lines.join(`${CRLF} `);
}

/**
 * RFC 2047 encoded words: `=?UTF-8?B?…?=`, each on a line of its own of at
 * most 76 characters, the first sharing its line with the header's name
 * (`offset` long). A decoder ignores the folding between two encoded words,
 * so a long value comes back in one piece. Never split inside a character:
 * a word has to decode on its own.
 */
function encodedWords(text: string, offset: number): string {
  // Base64 turns 3 bytes into 4 characters, and `=?UTF-8?B?` and `?=` add 12.
  const budget = (width: number) => Math.floor((76 - width - 12) / 4) * 3;
  // A continuation line starts with the folding space: 45 bytes, 73 characters.
  const MAX_BYTES = budget(1);
  const words: string[] = [];
  let chunk = "";
  let bytes = 0;
  let max = budget(offset);
  for (const char of text) {
    const size = Buffer.byteLength(char, "utf8");
    if (bytes + size > max && chunk !== "") {
      words.push(chunk);
      chunk = "";
      bytes = 0;
      max = MAX_BYTES;
    }
    chunk += char;
    bytes += size;
  }
  if (chunk !== "" || words.length === 0) words.push(chunk);
  return words
    .map((word) => `=?UTF-8?B?${Buffer.from(word, "utf8").toString("base64")}?=`)
    .join(`${CRLF} `);
}

/**
 * Quoted-printable, RFC 2045 6.7, of the UTF-8 bytes.
 *
 * Printable ASCII other than `=` stays as it is; every other byte is `=XX`.
 * A space or tab at the end of a line is encoded too, because mail servers
 * strip trailing whitespace. Lines longer than 76 characters end in a soft
 * break, `=`, which the decoder removes. Line breaks in the content become
 * CRLF, the only kind MIME has.
 */
export function quotedPrintable(content: string): string {
  return content
    .split(/\r\n|\r|\n/)
    .map((line) => softBreak(encodeLine(line)))
    .join(CRLF);
}

/** One line's bytes as tokens: a character, or an `=XX` that must not be split. */
function encodeLine(line: string): string[] {
  const bytes = Buffer.from(line, "utf8");
  const tokens: string[] = [];
  bytes.forEach((byte, index) => {
    const last = index === bytes.length - 1;
    const literal =
      (byte >= 33 && byte <= 126 && byte !== 61) ||
      ((byte === 32 || byte === 9) && !last);
    tokens.push(
      literal
        ? String.fromCharCode(byte)
        : `=${byte.toString(16).toUpperCase().padStart(2, "0")}`,
    );
  });
  return tokens;
}

function softBreak(tokens: string[]): string {
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    // 75, leaving room for the `=` that marks a soft break.
    if (line.length + token.length > 75) {
      lines.push(`${line}=`);
      line = "";
    }
    line += token;
  }
  lines.push(line);
  return lines.join(CRLF);
}
