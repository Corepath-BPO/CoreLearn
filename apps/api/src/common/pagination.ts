import { type Paginated } from "@corelearn/contracts";

/**
 * Cursor pagination, with an opaque cursor.
 *
 * Opaque is the point. The contract promises `{ items, nextCursor, total }`
 * and says nothing about what a cursor contains, which means the encoding can
 * change without any client changing with it.
 *
 * Today it encodes an offset. That is honest to say out loud, because offset
 * paging has a real flaw — a row inserted before the current position shifts
 * everything down and the next page repeats an item. For a course catalogue
 * of a few hundred rows that a person is scrolling for thirty seconds, that
 * is a fair trade for one implementation that works identically across every
 * sort, including sorting by enrolment count, which no keyset can express
 * without a materialised column.
 *
 * When a list grows to where it matters, the fix is to change these two
 * functions and the `where` clause they feed. Nothing above them moves.
 */

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export type PageRequest = {
  skip: number;
  take: number;
};

export function decodeCursor(cursor: string | null | undefined, limit?: number): PageRequest {
  const take = Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

  if (!cursor) return { skip: 0, take };

  /*
   * A cursor is client-supplied, so it is treated as hostile: anything that
   * does not decode to a non-negative integer starts from the beginning
   * rather than throwing. A mangled cursor in a bookmarked URL should show
   * the first page, not an error page.
   */
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");

    /*
     * Matched whole, not parsed leniently. `Number.parseInt` stops at the
     * first character it does not understand, so it reads "3.5" as 3, "1e400"
     * as 1 and "12 OR 1=1" as 12 — accepting input that was not an offset and
     * silently turning it into one. Anchoring the pattern means anything that
     * is not entirely digits is rejected rather than partially believed.
     */
    if (!/^\d+$/.test(decoded)) return { skip: 0, take };

    const skip = Number(decoded);
    if (!Number.isSafeInteger(skip)) return { skip: 0, take };

    return { skip, take };
  } catch {
    return { skip: 0, take };
  }
}

export function encodeCursor(offset: number): string {
  return Buffer.from(String(offset), "utf8").toString("base64url");
}

/** Wraps a page of rows in the shape every list endpoint returns. */
export function paginate<T>(
  items: T[],
  total: number,
  page: PageRequest,
): Paginated<T> {
  const consumed = page.skip + items.length;

  return {
    items,
    // Null rather than a cursor pointing at an empty page, so a client can
    // stop on `nextCursor === null` without a wasted round trip.
    nextCursor: consumed < total ? encodeCursor(consumed) : null,
    total,
  };
}
