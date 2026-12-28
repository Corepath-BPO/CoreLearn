import { type Readable } from "node:stream";
import { type Request } from "express";
import {
  FILE_RULES,
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  extensionOf,
  formatFileLimit,
} from "@corelearn/contracts";

import { type FilesService } from "../../files/files.service.js";
import { classify, SNIFF_BYTES } from "../../files/file-types.js";
import {
  bounded,
  cleanFileName,
  fileRejected,
  readHead,
  receiveOne,
  type Tally,
} from "../../files/multipart.js";
import { type SessionContext } from "../../tenancy/request-context.js";
import { readDocx } from "./docx.js";
import { PdfPageCounter } from "./pdf-pages.js";
import { ArchiveRefused } from "./zip-guard.js";

/** Words a minute, for a lesson's reading time. */
const READING_SPEED = 200;
/** Minutes a page, for a PDF's. */
const MINUTES_PER_PDF_PAGE = 2;

type ImportExtension = (typeof IMPORT_EXTENSIONS)[number];

/**
 * A document as it arrives for an import, whichever import it is for: a
 * course (DECISIONS 303) or one lesson (305).
 *
 * - **Word (.docx):** read into memory (up to 20MB), its archive checked, and
 *   turned into HTML. The file itself is not kept. The HTML is *not* safe; the
 *   caller sanitises what it makes of it.
 * - **PDF:** kept as a lesson PDF, through the same path as any upload, its
 *   pages counted on the way.
 */
export type ReceivedDocument =
  | { kind: "docx"; fileName: string; html: string; imagesLeftOut: number }
  | { kind: "pdf"; fileName: string; url: string; pages: number };

/**
 * Reads the request's one file as a document to import.
 *
 * `wrongType` is the sentence for a file that is neither: it names what is
 * being started, which only the caller knows.
 */
export function receiveDocument(
  request: Request,
  options: { session: SessionContext; files: FilesService; wrongType: string },
): Promise<ReceivedDocument> {
  const largest = Math.max(...Object.values(IMPORT_MAX_BYTES));

  return receiveOne(request, largest, async (incoming): Promise<ReceivedDocument> => {
    const fileName = cleanFileName(incoming.fileName);
    const extension = importExtension(fileName, options.wrongType);
    const { head, ended } = await readHead(incoming.stream, SNIFF_BYTES);
    const rest = ended ? null : incoming.stream;

    const verdict = classify(fileName, head, [extension]);
    if (!verdict.ok) throw fileRejected(verdict.reason);

    if (extension === ".pdf") {
      const counter = new PdfPageCounter();
      const stored = await options.files.keep({
        session: options.session,
        purpose: "LESSON_PDF",
        maxBytes: FILE_RULES.LESSON_PDF.maxBytes,
        fileName,
        contentType: verdict.contentType,
        head,
        rest,
        onChunk: (chunk) => {
          counter.push(chunk);
        },
      });
      return { kind: "pdf", fileName, url: stored.url, pages: counter.pages };
    }

    const buffer = await readAll(head, rest, IMPORT_MAX_BYTES[".docx"]);
    try {
      const read = await readDocx(buffer);
      return { kind: "docx", fileName, ...read };
    } catch (error) {
      if (error instanceof ArchiveRefused) throw fileRejected(error.message);
      throw fileRejected(
        "That file could not be read as a Word document. Open it in Word, save it as .docx and try again.",
      );
    }
  });
}

function importExtension(fileName: string, wrongType: string): ImportExtension {
  const extension = extensionOf(fileName);
  const known = IMPORT_EXTENSIONS.find((each) => each === extension);
  if (known === undefined) throw fileRejected(wrongType);
  return known;
}

/** "fire_safety-2026.docx" → "fire safety-2026". */
export function titleFromFileName(fileName: string, unnamed = "Imported course"): string {
  const dot = fileName.lastIndexOf(".");
  const stem = (dot >= 0 ? fileName.slice(0, dot) : fileName)
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (stem.length > 0 ? stem : unnamed).slice(0, 200);
}

/** The whole file, refusing past `maxBytes`. */
async function readAll(
  head: Buffer,
  rest: Readable | null,
  maxBytes: number,
): Promise<Buffer> {
  const tally: Tally = { bytes: 0, overLimit: false };
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of bounded(head, rest, maxBytes, tally)) {
      chunks.push(chunk as Buffer);
    }
  } catch (error) {
    if (tally.overLimit) {
      throw fileRejected(
        `That document is over ${formatFileLimit(maxBytes)}, which is the limit for importing one.`,
      );
    }
    throw error;
  }
  return Buffer.concat(chunks);
}

/** What is left of some HTML when its tags are taken away. */
export function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .trim();
}

/** How long some HTML takes to read, in whole minutes, at least one. */
export function readingMinutes(html: string): number {
  const text = textOf(html);
  const words = text.length === 0 ? 0 : text.split(/\s+/).length;
  return Math.max(1, Math.ceil(words / READING_SPEED));
}

/** How long a PDF of this many pages takes. */
export function pdfMinutes(pages: number): number {
  return pages * MINUTES_PER_PDF_PAGE;
}
