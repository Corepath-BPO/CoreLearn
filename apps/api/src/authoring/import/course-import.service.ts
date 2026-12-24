import { randomUUID } from "node:crypto";
import { type Readable } from "node:stream";
import { Injectable } from "@nestjs/common";
import { type Request } from "express";
import {
  FILE_RULES,
  IMPORT_DEFAULT_CATEGORY,
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_LESSONS_PER_MODULE,
  IMPORT_MAX_MODULES,
  PageContentSchema,
  TEXT_PLACEHOLDER_HTML,
  describeExtensions,
  extensionOf,
  formatFileLimit,
  type ImportCourseParams,
  type ImportedCourse,
} from "@corelearn/contracts";

import { sanitizeRichText } from "../../common/rich-text.js";
import { FilesService } from "../../files/files.service.js";
import { classify, SNIFF_BYTES } from "../../files/file-types.js";
import {
  bounded,
  cleanFileName,
  fileRejected,
  readHead,
  receiveOne,
  type Tally,
} from "../../files/multipart.js";
import { RequestContext } from "../../tenancy/request-context.js";
import { AuthoringService, type ImportedCourseInput } from "../authoring.service.js";
import { readDocx } from "./docx.js";
import { PdfPageCounter } from "./pdf-pages.js";
import { DEFAULT_MODULE_TITLE, splitDocument } from "./split.js";
import { ArchiveRefused } from "./zip-guard.js";

/** Words a minute, for a lesson's reading time. */
const READING_SPEED = 200;
/** Minutes a page, for a PDF's. */
const MINUTES_PER_PDF_PAGE = 2;

type ImportExtension = (typeof IMPORT_EXTENSIONS)[number];

/**
 * A course started from a document, without AI. DECISIONS 303.
 *
 * - **Word (.docx):** read into memory (up to 20MB), checked, turned into
 *   HTML, split at its headings into modules and lessons, and each lesson's
 *   HTML cleaned by the sanitiser. The file itself is not kept.
 * - **PDF:** kept as a lesson PDF, through the same path as any upload, and
 *   the course is one lesson showing it.
 *
 * Either way, what comes back is an ordinary draft course; nothing is
 * published, and the author edits it like any other.
 */
@Injectable()
export class CourseImportService {
  constructor(
    private readonly authoring: AuthoringService,
    private readonly files: FilesService,
    private readonly context: RequestContext,
  ) {}

  async importDocument(
    request: Request,
    params: ImportCourseParams,
  ): Promise<ImportedCourse> {
    const session = this.context.requireSession();
    const largest = Math.max(...Object.values(IMPORT_MAX_BYTES));

    return receiveOne(request, largest, async (incoming) => {
      const fileName = cleanFileName(incoming.fileName);
      const extension = importExtension(fileName);
      const { head, ended } = await readHead(incoming.stream, SNIFF_BYTES);
      const rest = ended ? null : incoming.stream;

      const verdict = classify(fileName, head, [extension]);
      if (!verdict.ok) throw fileRejected(verdict.reason);

      const fallbackTitle = titleFromFileName(fileName);
      const category = params.category ?? IMPORT_DEFAULT_CATEGORY;

      if (extension === ".pdf") {
        const counter = new PdfPageCounter();
        const stored = await this.files.keep({
          session,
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
        const title = params.title ?? fallbackTitle;
        const course = await this.authoring.createImported({
          title,
          category,
          modules: [
            {
              title: DEFAULT_MODULE_TITLE,
              lessons: [
                {
                  title,
                  estimatedMinutes: counter.pages * MINUTES_PER_PDF_PAGE,
                  content: PageContentSchema.parse({
                    type: "PAGE",
                    blocks: [
                      {
                        id: randomUUID(),
                        kind: "PDF",
                        fileUrl: stored.url,
                        pageCount: counter.pages,
                        downloadable: true,
                      },
                    ],
                  }),
                },
              ],
            },
          ],
        });
        return { course, imagesLeftOut: 0, tablesAsText: 0 };
      }

      const buffer = await readAll(head, rest, IMPORT_MAX_BYTES[".docx"]);
      let read: Awaited<ReturnType<typeof readDocx>>;
      try {
        read = await readDocx(buffer);
      } catch (error) {
        if (error instanceof ArchiveRefused) throw fileRejected(error.message);
        throw fileRejected(
          "That file could not be read as a Word document. Open it in Word, save it as .docx and try again.",
        );
      }

      const split = splitDocument(read.html, { fallbackTitle });
      const input = toCourseInput(split, {
        title: params.title ?? split.title,
        category,
      });
      const course = await this.authoring.createImported(input);
      return {
        course,
        imagesLeftOut: read.imagesLeftOut,
        tablesAsText: split.tablesAsText,
      };
    });
  }
}

function importExtension(fileName: string): ImportExtension {
  const extension = extensionOf(fileName);
  const known = IMPORT_EXTENSIONS.find((each) => each === extension);
  if (known === undefined) {
    throw fileRejected(
      `A course can be started from ${describeExtensions(IMPORT_EXTENSIONS)} files. Save the document as one of those and try again.`,
    );
  }
  return known;
}

/** "fire_safety-2026.docx" → "fire safety-2026". */
export function titleFromFileName(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const stem = (dot >= 0 ? fileName.slice(0, dot) : fileName)
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (stem.length > 0 ? stem : "Imported course").slice(0, 200);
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

/**
 * The split document as the course to create: each lesson's HTML cleaned,
 * and a lesson with nothing left given the stand-in text the publish check
 * looks for, so the author sees it needs writing.
 */
function toCourseInput(
  split: ReturnType<typeof splitDocument>,
  course: { title: string; category: string },
): ImportedCourseInput {
  if (split.modules.length > IMPORT_MAX_MODULES) {
    throw fileRejected(
      `That document would make ${String(split.modules.length)} modules, and a course can have ${String(IMPORT_MAX_MODULES)}. Split it into smaller documents and import each one.`,
    );
  }
  const crowded = split.modules.find(
    (module) => module.lessons.length > IMPORT_MAX_LESSONS_PER_MODULE,
  );
  if (crowded) {
    throw fileRejected(
      `"${crowded.title}" would have ${String(crowded.lessons.length)} lessons, and a module can have ${String(IMPORT_MAX_LESSONS_PER_MODULE)}. Split it into smaller documents and import each one.`,
    );
  }

  return {
    ...course,
    modules: split.modules.map((module) => ({
      title: module.title,
      lessons: module.lessons.map((lesson) => {
        const clean = sanitizeRichText(lesson.html);
        const html = textOf(clean).length > 0 ? clean : TEXT_PLACEHOLDER_HTML;
        const content = PageContentSchema.parse({
          type: "PAGE",
          blocks: [{ id: randomUUID(), kind: "TEXT", style: "PLAIN", html }],
        });
        return {
          title: lesson.title,
          content,
          estimatedMinutes: Math.max(1, Math.ceil(wordsIn(html) / READING_SPEED)),
        };
      }),
    })),
  };
}

function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function wordsIn(html: string): number {
  const text = textOf(html);
  return text.length === 0 ? 0 : text.split(/\s+/).length;
}
