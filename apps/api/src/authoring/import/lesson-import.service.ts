import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Request } from "express";
import {
  IMPORT_MAX_LESSON_BLOCKS,
  ImportedLessonSchema,
  lessonImportTypeProblem,
  type ImportedLesson,
} from "@corelearn/contracts";

import { sanitizeRichText } from "../../common/rich-text.js";
import { FilesService } from "../../files/files.service.js";
import { fileRejected } from "../../files/multipart.js";
import { RequestContext } from "../../tenancy/request-context.js";
import {
  pdfMinutes,
  readingMinutes,
  receiveDocument,
  textOf,
  titleFromFileName,
} from "./received-document.js";
import { splitLesson } from "./split.js";

/** What a document with nothing to bring in is told. */
export const NOTHING_TO_IMPORT =
  "That document has no text in it to import. Pictures are not brought in.";

/**
 * One lesson started from a document, without AI. DECISIONS 305.
 *
 * - **Word (.docx):** its text, a text block to each section, every block's
 *   HTML cleaned by the sanitiser.
 * - **PDF:** kept as a lesson PDF, and the lesson is one block showing it.
 *
 * What comes back is the page for the lesson's editor, not a saved lesson:
 * the author sees it, changes what they like and saves it the ordinary way,
 * which checks and cleans it again like any other page. So this writes
 * nothing to a course, and needs to know nothing about which lesson it is
 * for. A PDF is the one thing kept, as an upload is before its lesson is
 * saved, and the daily sweep takes it if it never is.
 */
@Injectable()
export class LessonImportService {
  constructor(
    private readonly files: FilesService,
    private readonly context: RequestContext,
  ) {}

  async importDocument(request: Request): Promise<ImportedLesson> {
    const document = await receiveDocument(request, {
      session: this.context.requireSession(),
      files: this.files,
      wrongType: lessonImportTypeProblem(),
    });
    const fallbackTitle = titleFromFileName(document.fileName, "Imported lesson");

    if (document.kind === "pdf") {
      return ImportedLessonSchema.parse({
        title: fallbackTitle,
        estimatedMinutes: pdfMinutes(document.pages),
        content: {
          type: "PAGE",
          blocks: [
            {
              id: randomUUID(),
              kind: "PDF",
              fileUrl: document.url,
              pageCount: document.pages,
              downloadable: true,
            },
          ],
        },
        imagesLeftOut: 0,
        tablesAsText: 0,
      });
    }

    const split = splitLesson(document.html, {
      fallbackTitle,
      maxSections: IMPORT_MAX_LESSON_BLOCKS,
    });
    // A section the sanitiser leaves nothing of was a picture on its own.
    const sections = split.sections
      .map((section) => sanitizeRichText(section))
      .filter((html) => textOf(html).length > 0);
    if (sections.length === 0) throw fileRejected(NOTHING_TO_IMPORT);

    return ImportedLessonSchema.parse({
      title: split.title,
      estimatedMinutes: readingMinutes(sections.join(" ")),
      content: {
        type: "PAGE",
        blocks: sections.map((html) => ({
          id: randomUUID(),
          kind: "TEXT",
          style: "PLAIN",
          html,
        })),
      },
      imagesLeftOut: document.imagesLeftOut,
      tablesAsText: split.tablesAsText,
    });
  }
}
