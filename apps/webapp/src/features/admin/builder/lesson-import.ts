import {
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  extensionOf,
  formatFileLimit,
  lessonImportTypeProblem,
  type ImportedLesson,
} from "@corelearn/contracts";

import { ADD_LESSON } from "@/features/admin/builder/unit-icons";

/**
 * The words around importing a document into a lesson, and the two small
 * decisions the editor makes with what comes back. DECISIONS 305.
 *
 * Kept apart from the screen so they can be tested without one.
 */

/** The file picker's `accept`. */
export const IMPORT_ACCEPT = IMPORT_EXTENSIONS.join(",");

/** Under the button: what may be chosen. */
export const IMPORT_HINT = `A Word document (DOCX, up to ${formatFileLimit(IMPORT_MAX_BYTES[".docx"])}) or a PDF (up to ${formatFileLimit(IMPORT_MAX_BYTES[".pdf"])}).`;

/**
 * Why this file will not do, or null if it may be sent. The API decides, and
 * reads the file as well as its name; this only saves the wait for an answer
 * that the name and size already give, in the API's own words.
 */
export function importProblem(file: { name: string; size: number }): string | null {
  const extension = IMPORT_EXTENSIONS.find((each) => each === extensionOf(file.name));
  if (extension === undefined) return lessonImportTypeProblem();
  if (file.size === 0) return "That file is empty.";

  const limit = IMPORT_MAX_BYTES[extension];
  if (file.size > limit) {
    return `That ${extension === ".pdf" ? "PDF" : "Word document"} is over ${formatFileLimit(limit)}, which is the limit for importing one.`;
  }
  return null;
}

/**
 * The lesson's title once a document is in. The document's, unless the
 * author has already called the lesson something: a title somebody typed is
 * not replaced by a file's name.
 */
export function titleAfterImport(current: string, imported: string): string {
  const typed = current.trim();
  return typed.length === 0 || typed === ADD_LESSON.title ? imported : current;
}

/**
 * What the author is told once the document is in the editor: that it is,
 * what did not come across, and that it is not saved yet.
 */
export function importNotice(
  fileName: string,
  result: Pick<ImportedLesson, "imagesLeftOut" | "tablesAsText">,
): string {
  const said = [`"${fileName}" is in the lesson.`];
  if (result.imagesLeftOut > 0) {
    said.push(
      result.imagesLeftOut === 1
        ? "Its 1 picture was left out; add it as an image block."
        : `Its ${String(result.imagesLeftOut)} pictures were left out; add the ones you want as image blocks.`,
    );
  }
  if (result.tablesAsText > 0) {
    said.push(
      result.tablesAsText === 1
        ? "Its 1 table is now a line of text for each row."
        : `Its ${String(result.tablesAsText)} tables are now a line of text for each row.`,
    );
  }
  said.push("Check it over, then save.");
  return said.join(" ");
}
