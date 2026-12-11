/** How long the part of a slug that comes from the title may be. */
const SLUG_BASE_LENGTH = 60;

/**
 * The address a title suggests, before asking whether it is taken:
 * "Fire Safety 101" → "fire-safety-101".
 *
 * Trimmed again after the cut. A long title can be cut exactly where a hyphen
 * stood, and a slug that ends in one is not a slug (`SlugSchema`): the course
 * would be refused on its way back out, as a 500 for a title there was nothing
 * wrong with.
 *
 * `fallback` is for a title with no letter or digit in it at all.
 */
export function slugBase(title: string, fallback: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_BASE_LENGTH)
    .replace(/-+$/, "");

  return base || fallback;
}
