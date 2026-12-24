/**
 * Roughly how many pages a PDF has, counted as its bytes go past.
 *
 * Each page of a PDF is an object marked `/Type /Page` (the tree that holds
 * them is `/Type /Pages`, which is not counted). A PDF that packs its objects
 * into compressed streams hides those marks, and then the count is 0 and the
 * caller says 1. That is good enough for what the number is for — the
 * "PDF · 12 pages" label — because the viewer reads the real count when it
 * opens the file, and the author can correct it in the editor.
 *
 * Counted on the way to the bucket rather than by reading the file again, so
 * a 50MB PDF is never held in memory. A mark split across two chunks is still
 * seen: the end of each chunk is carried into the next. A match is counted
 * once a character after it has arrived — so `/Page` at the end of one chunk
 * and `s` at the start of the next is the tree, not a page — and only if it
 * ends beyond what was carried in, so nothing is counted twice.
 */
const PAGE_MARK = /\/Type\s*\/Page(?![A-Za-z])/g;
/** Longer than any match, with room for generous whitespace. */
const CARRY = 64;

export class PdfPageCounter {
  #carry = "";
  #count = 0;

  push(chunk: Buffer): void {
    const text = this.#carry + chunk.toString("latin1");
    for (const match of text.matchAll(PAGE_MARK)) {
      const end = match.index + match[0].length;
      if (end >= this.#carry.length && end < text.length) this.#count += 1;
    }
    this.#carry = text.slice(-CARRY);
  }

  /** At least 1: a PDF with no pages would not have opened. */
  get pages(): number {
    // A mark that ends the file has nothing after it to wait for.
    let pending = 0;
    for (const match of this.#carry.matchAll(PAGE_MARK)) {
      if (match.index + match[0].length === this.#carry.length) pending += 1;
    }
    return Math.max(1, this.#count + pending);
  }
}
