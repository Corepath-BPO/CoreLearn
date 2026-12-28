import { z } from "zod";

import { CourseDetailSchema } from "./course";
import { FILE_RULES } from "./files";

/**
 * Starting a course from a document, without AI (DECISIONS 303).
 *
 * A Word file is split at its headings into modules and lessons; a PDF
 * becomes one lesson that shows the PDF. Either way the result is an ordinary
 * draft course, which the author then edits like any other. Nothing is
 * published.
 */

/** What can be imported. PowerPoint is later. */
export const IMPORT_EXTENSIONS = [".docx", ".pdf"] as const;

/**
 * How big each may be. A PDF is kept, as a lesson PDF, so it has a lesson
 * PDF's limit. A Word file is read and thrown away; 20MB of .docx is a long
 * book once its pictures are taken out.
 */
export const IMPORT_MAX_BYTES: Record<(typeof IMPORT_EXTENSIONS)[number], number> = {
  ".docx": 20 * 1024 * 1024,
  ".pdf": FILE_RULES.LESSON_PDF.maxBytes,
};

/** The category an imported course has until the author picks one. */
export const IMPORT_DEFAULT_CATEGORY = "General";

/** The planner's limits, so an imported outline is one the planner could hold. */
export const IMPORT_MAX_MODULES = 50;
export const IMPORT_MAX_LESSONS_PER_MODULE = 100;

/**
 * In the query, like an upload's purpose, so it is known before the file is.
 * Both are optional: the title comes from the document, or its file name.
 */
export const ImportCourseParamsSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(80).optional(),
});
export type ImportCourseParams = z.infer<typeof ImportCourseParamsSchema>;

export const ImportedCourseSchema = z.object({
  course: CourseDetailSchema,
  /**
   * What the import could not bring across, so the builder can say so rather
   * than leave the author to find out. Pictures are left out (an image needs
   * a description a document rarely has); a table becomes a line of text per
   * row.
   */
  imagesLeftOut: z.number().int().nonnegative(),
  tablesAsText: z.number().int().nonnegative(),
});
export type ImportedCourse = z.infer<typeof ImportedCourseSchema>;
