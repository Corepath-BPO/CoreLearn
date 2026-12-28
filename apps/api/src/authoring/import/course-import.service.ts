import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Request } from "express";
import {
  IMPORT_DEFAULT_CATEGORY,
  IMPORT_EXTENSIONS,
  IMPORT_MAX_LESSONS_PER_MODULE,
  IMPORT_MAX_MODULES,
  PageContentSchema,
  TEXT_PLACEHOLDER_HTML,
  describeExtensions,
  type ImportCourseParams,
  type ImportedCourse,
} from "@corelearn/contracts";

import { sanitizeRichText } from "../../common/rich-text.js";
import { FilesService } from "../../files/files.service.js";
import { fileRejected } from "../../files/multipart.js";
import { RequestContext } from "../../tenancy/request-context.js";
import { AuthoringService, type ImportedCourseInput } from "../authoring.service.js";
import {
  pdfMinutes,
  readingMinutes,
  receiveDocument,
  textOf,
  titleFromFileName,
} from "./received-document.js";
import { DEFAULT_MODULE_TITLE, splitDocument } from "./split.js";

/**
 * A course started from a document, without AI. DECISIONS 303.
 *
 * - **Word (.docx):** split at its headings into modules and lessons, and
 *   each lesson's HTML cleaned by the sanitiser.
 * - **PDF:** the course is one lesson showing it.
 *
 * Either way, what comes back is an ordinary draft course; nothing is
 * published, and the author edits it like any other. How the file itself is
 * read is `receiveDocument`, which one lesson's import shares (305).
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
    const document = await receiveDocument(request, {
      session: this.context.requireSession(),
      files: this.files,
      wrongType: `A course can be started from ${describeExtensions(IMPORT_EXTENSIONS)} files. Save the document as one of those and try again.`,
    });
    const fallbackTitle = titleFromFileName(document.fileName);
    const category = params.category ?? IMPORT_DEFAULT_CATEGORY;

    if (document.kind === "pdf") {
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
                estimatedMinutes: pdfMinutes(document.pages),
                content: PageContentSchema.parse({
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
                }),
              },
            ],
          },
        ],
      });
      return { course, imagesLeftOut: 0, tablesAsText: 0 };
    }

    const split = splitDocument(document.html, { fallbackTitle });
    const input = toCourseInput(split, {
      title: params.title ?? split.title,
      category,
    });
    const course = await this.authoring.createImported(input);
    return {
      course,
      imagesLeftOut: document.imagesLeftOut,
      tablesAsText: split.tablesAsText,
    };
  }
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
          estimatedMinutes: readingMinutes(html),
        };
      }),
    })),
  };
}
