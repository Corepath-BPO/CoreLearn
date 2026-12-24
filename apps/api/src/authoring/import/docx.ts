import mammoth from "mammoth";

import { checkArchive } from "./zip-guard.js";

/** The class the document's Title paragraph is given, so the split can find it. */
export const TITLE_CLASS = "corelearn-import-title";

/**
 * A Word document as HTML, by what each paragraph is rather than how it looks:
 * headings as `<h1>`–`<h6>`, lists as lists, bold as bold.
 *
 * The archive is checked first (`checkArchive`), so the reader never unpacks
 * more than the guard has already measured. What the reader is allowed is
 * pinned rather than left to its defaults:
 *
 * - no reading files outside the document, which a "linked picture" would
 *   otherwise ask for (`externalFileAccess`);
 * - no style map from inside the document, which would let the uploader
 *   decide how their own document is read (`includeEmbeddedStyleMap`);
 * - pictures are never unpacked. Each is counted and replaced with nothing;
 *   the sanitiser removes the empty `<img>`.
 *
 * The HTML returned is *not* safe. It goes through the sanitiser, lesson by
 * lesson, like anything else an author writes (DECISIONS 171).
 */
export async function readDocx(
  buffer: Buffer,
): Promise<{ html: string; imagesLeftOut: number }> {
  checkArchive(buffer);

  let imagesLeftOut = 0;
  const result = await mammoth.convertToHtml(
    { buffer },
    {
      externalFileAccess: false,
      includeEmbeddedStyleMap: false,
      // The document's Title is the course's name, if it has one.
      styleMap: [`p[style-name='Title'] => p.${TITLE_CLASS}:fresh`],
      convertImage: mammoth.images.imgElement(() => {
        imagesLeftOut += 1;
        return Promise.resolve({ src: "" });
      }),
    },
  );

  return { html: result.value, imagesLeftOut };
}
