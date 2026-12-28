import {
  IMPORT_MAX_LESSONS_PER_MODULE,
  IMPORT_MAX_LESSON_BLOCKS,
  IMPORT_MAX_MODULES,
} from "@corelearn/contracts";

import { sanitizeRichText } from "../../common/rich-text.js";
import { readDocx } from "./docx.js";
import {
  splitDocument,
  splitLesson,
  type LessonSections,
  type SplitDocument,
} from "./split.js";
import { DocumentRefused } from "./zip-guard.js";

/** What a Word document can be read as, and what comes back for each. */
export type WordResults = {
  course: SplitDocument & { imagesLeftOut: number };
  lesson: LessonSections & { imagesLeftOut: number };
};

export type WordJob = {
  as: keyof WordResults;
  upload: Uint8Array;
  /** The title, if the document has none. */
  fallbackTitle: string;
};

/**
 * All the work on a Word document that grows with its size: unpacking it,
 * reading it, splitting it and cleaning the HTML of each piece.
 *
 * It runs in a thread of its own (`word-worker.ts`), so nothing here may use
 * the application: no services, no database, no request. Callers want
 * `readWord`, which starts that thread.
 */
export async function importWord(job: WordJob): Promise<WordResults[keyof WordResults]> {
  const { html, imagesLeftOut } = await readDocx(Buffer.from(job.upload));
  const { fallbackTitle } = job;

  if (job.as === "lesson") {
    const split = splitLesson(html, {
      fallbackTitle,
      maxSections: IMPORT_MAX_LESSON_BLOCKS,
    });
    const sections = split.sections.map((section) => sanitizeRichText(section));
    return { ...split, sections, imagesLeftOut };
  }

  const split = splitDocument(html, { fallbackTitle });
  refuseTooMany(split);
  const modules = split.modules.map((module) => ({
    ...module,
    lessons: module.lessons.map((lesson) => ({
      ...lesson,
      html: sanitizeRichText(lesson.html),
    })),
  }));
  return { ...split, modules, imagesLeftOut };
}

/** Before the cleaning, which is the slow part of a document of many lessons. */
function refuseTooMany({ modules }: SplitDocument): void {
  if (modules.length > IMPORT_MAX_MODULES) {
    throw new DocumentRefused(
      `That document would make ${String(modules.length)} modules, and a course can have ${String(IMPORT_MAX_MODULES)}. Split it into smaller documents and import each one.`,
    );
  }
  const crowded = modules.find(
    (module) => module.lessons.length > IMPORT_MAX_LESSONS_PER_MODULE,
  );
  if (crowded) {
    throw new DocumentRefused(
      `"${crowded.title}" would have ${String(crowded.lessons.length)} lessons, and a module can have ${String(IMPORT_MAX_LESSONS_PER_MODULE)}. Split it into smaller documents and import each one.`,
    );
  }
}
