/**
 * Where the webapp hands `/api/v1` on to: NEXT_PUBLIC_API_URL without its
 * trailing slash, or null on the mock, where there is nothing to forward to.
 *
 * Shared by the rewrite in next.config.ts and the upload route that streams
 * files past it, so the two cannot point at different places.
 */
export function apiTarget(api = process.env.NEXT_PUBLIC_API_URL): string | null {
  return api && !api.startsWith("/") ? api.replace(/\/+$/, "") : null;
}
