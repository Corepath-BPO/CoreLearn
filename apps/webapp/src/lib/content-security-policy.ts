/**
 * The Content-Security-Policy every page of the app is served with.
 *
 * The threat it is written against is specific: HTML that an author stored and
 * the app renders with `dangerouslySetInnerHTML`. The API cleans that on the
 * way in, and this is the second line — if a payload ever got past the
 * cleaner, an inline event handler or a `javascript:` link in it would be
 * refused by the browser rather than run with the reader's session.
 *
 * That is why scripts are allowed by nonce and nothing else. `'unsafe-inline'`
 * is the one value that would make the whole header decorative, because the
 * attack *is* inline script. `'strict-dynamic'` lets the scripts Next loads
 * load their own chunks without listing them.
 *
 * Everything else is held as tight as the product allows today, and three
 * directives are looser than they will be:
 *
 * - `img-src`, `media-src` and `frame-src` allow any https origin, because an
 *   author can point a cover image, a video or an embed anywhere. Object
 *   storage and a video provider pin those to known hosts, and these narrow
 *   with them.
 * - `connect-src` allows any https origin for the same reason: the video
 *   player fetches HLS segments from wherever the manifest lives.
 * - `style-src` allows inline styles. A nonce on styles would be stricter, but
 *   React writes `style` attributes into server HTML, and the toaster and the
 *   media player inject `<style>` elements at runtime that a nonce cannot
 *   reach. Styles cannot run script, and the cleaner strips `style` and
 *   `class` from stored content so a lesson cannot dress up as the interface.
 */
export function contentSecurityPolicy({
  nonce,
  dev,
  apiUrl,
}: {
  nonce: string;
  dev: boolean;
  /** NEXT_PUBLIC_API_URL; empty or absent when the app runs on the mock. */
  apiUrl?: string | undefined;
}): string {
  const api = originOf(apiUrl);

  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // React's development build rebuilds server error stacks with eval.
      // Production needs nothing of the kind.
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    ["style-src", "'self'", "'unsafe-inline'"],
    // data: for an uploaded logo, which is carried as a data URL until there
    // is storage to put it in; blob: for previews of a file not yet sent.
    ["img-src", "'self'", "data:", "blob:", "https:"],
    ["font-src", "'self'"],
    // The API is its own origin, and over plain http in development — which
    // `https:` does not cover.
    ["connect-src", "'self'", ...(api ? [api] : []), "https:"],
    // blob: because the HLS player feeds the video element through Media
    // Source Extensions.
    ["media-src", "'self'", "blob:", "https:"],
    ["frame-src", "https:"],
    // The PDF viewer's worker is a file of ours; the HLS player builds its
    // worker from a blob. Named explicitly, because under 'strict-dynamic' a
    // worker falling back to script-src would find 'self' ignored.
    ["worker-src", "'self'", "blob:"],
    ["object-src", "'none'"],
    ["base-uri", "'none'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
    // Not in development, where the API is http://localhost and upgrading it
    // would point every request at a port with no TLS behind it.
    ...(dev ? [] : [["upgrade-insecure-requests"] as [string]]),
  ];

  return directives.map((parts) => parts.join(" ")).join("; ");
}

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    // A malformed address is a configuration mistake the client will report
    // the moment it makes a request. The policy is no place to throw it.
    return null;
  }
}
