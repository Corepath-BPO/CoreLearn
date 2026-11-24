/**
 * What an uploaded file really is, decided from its first bytes.
 *
 * The browser's idea of a file's type is its extension, looked up — so a
 * renamed executable arrives as `application/pdf` with complete confidence.
 * The type stored, and later sent back as Content-Type, is decided here
 * instead: the extension says what the file claims to be, the opening bytes
 * say what it is, and the two have to agree.
 *
 * Hand-written rather than a library because the list is short and fixed —
 * the formats FILE_RULES allows and nothing else — and each check is a few
 * bytes of a published signature. See docs/DECISIONS.md 190.
 */

import { describeExtensions, extensionOf } from "@corelearn/contracts";

type Kind =
  | "pdf"
  | "png"
  | "jpeg"
  | "gif"
  | "webp"
  | "svg"
  | "mp3"
  | "mp4"
  | "webm"
  | "ogg"
  | "wav"
  | "zip"
  | "ole"
  | "text";

/** Every extension any purpose accepts, the kind it must be, and the type it is served as. */
const EXTENSIONS: Record<string, { kind: Kind; contentType: string }> = {
  ".pdf": { kind: "pdf", contentType: "application/pdf" },
  ".png": { kind: "png", contentType: "image/png" },
  ".jpg": { kind: "jpeg", contentType: "image/jpeg" },
  ".jpeg": { kind: "jpeg", contentType: "image/jpeg" },
  ".gif": { kind: "gif", contentType: "image/gif" },
  ".webp": { kind: "webp", contentType: "image/webp" },
  ".svg": { kind: "svg", contentType: "image/svg+xml" },
  ".mp3": { kind: "mp3", contentType: "audio/mpeg" },
  ".m4a": { kind: "mp4", contentType: "audio/mp4" },
  ".mp4": { kind: "mp4", contentType: "video/mp4" },
  ".m4v": { kind: "mp4", contentType: "video/mp4" },
  ".webm": { kind: "webm", contentType: "video/webm" },
  ".ogg": { kind: "ogg", contentType: "audio/ogg" },
  ".wav": { kind: "wav", contentType: "audio/wav" },
  ".docx": {
    kind: "zip",
    contentType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  ".xlsx": {
    kind: "zip",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  ".pptx": {
    kind: "zip",
    contentType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  ".zip": { kind: "zip", contentType: "application/zip" },
  ".doc": { kind: "ole", contentType: "application/msword" },
  ".xls": { kind: "ole", contentType: "application/vnd.ms-excel" },
  ".ppt": { kind: "ole", contentType: "application/vnd.ms-powerpoint" },
  ".txt": { kind: "text", contentType: "text/plain; charset=utf-8" },
  ".csv": { kind: "text", contentType: "text/csv; charset=utf-8" },
  ".md": { kind: "text", contentType: "text/markdown; charset=utf-8" },
  // Captions. The browser will not use a track served as anything else.
  ".vtt": { kind: "text", contentType: "text/vtt; charset=utf-8" },
};

/** How much of a file is read before deciding. Enough for every signature, and for an SVG's preamble. */
export const SNIFF_BYTES = 4096;

const ascii = (bytes: Buffer, start: number, text: string): boolean =>
  bytes.length >= start + text.length &&
  bytes.subarray(start, start + text.length).toString("latin1") === text;

const startsWith = (bytes: Buffer, signature: readonly number[]): boolean =>
  bytes.length >= signature.length && signature.every((byte, i) => bytes[i] === byte);

/** The kind of file these opening bytes belong to, or null for none we take. */
export function sniff(head: Buffer): Kind | null {
  if (ascii(head, 0, "%PDF-")) return "pdf";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(head, 0, "GIF87a") || ascii(head, 0, "GIF89a")) return "gif";
  if (ascii(head, 0, "RIFF") && ascii(head, 8, "WEBP")) return "webp";
  if (ascii(head, 0, "RIFF") && ascii(head, 8, "WAVE")) return "wav";
  if (ascii(head, 0, "OggS")) return "ogg";
  if (ascii(head, 4, "ftyp")) return "mp4";
  // Matroska's EBML header. WebM is Matroska with a narrower list of codecs.
  if (startsWith(head, [0x1a, 0x45, 0xdf, 0xa3])) return "webm";
  if (ascii(head, 0, "ID3") || isMpegFrame(head)) return "mp3";
  if (
    startsWith(head, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(head, [0x50, 0x4b, 0x05, 0x06])
  ) {
    return "zip";
  }
  if (startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole";

  const text = asText(head);
  if (text === null) return null;
  return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype svg[^>]*>\s*)?<svg[\s>]/i.test(
    text,
  )
    ? "svg"
    : "text";
}

/**
 * An MPEG audio frame header: eleven set bits, then a layer that is not the
 * reserved one. The layer check is what keeps AAC's ADTS header (layer 0)
 * from passing as an MP3.
 */
function isMpegFrame(head: Buffer): boolean {
  if (head.length < 2 || head[0] !== 0xff) return false;
  const second = head[1] ?? 0;
  return (second & 0xe0) === 0xe0 && (second & 0x06) !== 0;
}

/**
 * The bytes as UTF-8 text, or null if they are not text.
 *
 * A NUL byte is binary by any practical definition. The last three bytes are
 * allowed to be a character cut in half, because the sniffed head ends
 * wherever SNIFF_BYTES does. A leading byte-order mark is dropped by the
 * decoder itself, so an SVG saved by Notepad still starts with `<svg`.
 */
function asText(head: Buffer): string | null {
  if (head.includes(0)) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (let trim = 0; trim <= Math.min(3, head.length); trim++) {
    try {
      return decoder.decode(head.subarray(0, head.length - trim));
    } catch {
      // Try again without the last byte.
    }
  }
  return null;
}

export type Classification =
  { ok: true; contentType: string } | { ok: false; reason: string };

/**
 * Whether a file may be kept, and as what.
 *
 * `allowed` is the list for the purpose — or, for a submission, the
 * assignment's own list. Messages are for the person who chose the file.
 */
export function classify(
  fileName: string,
  head: Buffer,
  allowed: readonly string[],
): Classification {
  const extension = extensionOf(fileName);
  const known = EXTENSIONS[extension];

  if (!known || !allowed.includes(extension)) {
    return { ok: false, reason: `This takes ${describeExtensions(allowed)} files.` };
  }

  if (head.length === 0) return { ok: false, reason: "That file is empty." };

  const actual = sniff(head);
  // A text file that happens to start with an <svg> tag is still a text file.
  const agrees = actual === known.kind || (known.kind === "text" && actual === "svg");

  if (!agrees) {
    return {
      ok: false,
      reason: `That file is named ${extension} but is not one. Save it as a ${extension} file and try again.`,
    };
  }

  return { ok: true, contentType: known.contentType };
}

/**
 * Whether a stored type is safe to show in the browser rather than download.
 *
 * Pictures, sound and PDFs are what the product displays. SVG is a picture
 * that can carry script, so it is only ever drawn through `<img>` — opened on
 * its own, it downloads.
 */
export function isInline(contentType: string): boolean {
  if (contentType === "image/svg+xml") return false;
  return (
    contentType.startsWith("image/") ||
    contentType.startsWith("audio/") ||
    contentType === "application/pdf"
  );
}
