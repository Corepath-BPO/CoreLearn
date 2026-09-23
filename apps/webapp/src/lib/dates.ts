/**
 * The contracts carry dates as ISO strings, because that is what crosses the
 * wire. The UI components take `Date`. This is the one conversion, so no screen
 * has to remember which side it is on.
 */
export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
