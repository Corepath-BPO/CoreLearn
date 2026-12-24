/**
 * The error of whichever action ran last, or null if that one worked.
 *
 * A mutation keeps its error until the same mutation runs again, so showing
 * `a.error ?? b.error` leaves a failed lesson's "couldn't add" under the
 * button after a module was then added fine — and lets an older failure hide
 * a newer one. `submittedAt` is when each was last started (0 if never).
 */
export function latestFailure(
  ...actions: { error: Error | null; submittedAt: number }[]
): Error | null {
  let last: { error: Error | null; submittedAt: number } | undefined;
  for (const action of actions) {
    if (!last || action.submittedAt > last.submittedAt) last = action;
  }
  return last?.error ?? null;
}
