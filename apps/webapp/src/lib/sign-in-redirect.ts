/**
 * Who gets sent to sign in, and where they come back to.
 *
 * The proxy uses this to redirect somebody with no session cookie before a
 * page renders; the sign-in form uses it to send them back afterwards. Neither
 * is a security boundary — decision 012 — and nothing here pretends to be.
 * The API refuses every request without a valid session whatever the proxy
 * did, and a cookie being *present* says nothing about it being valid. What
 * this buys is that a signed-out person sees the sign-in page instead of a
 * shell that loads, fails, and then tells them to sign in.
 */

/**
 * Pages somebody without a session has to be able to reach.
 *
 * Matched by whole segment, so `/login` does not also open `/loginx`, and
 * `/invite/abc` is covered by `/invite`.
 */
const PUBLIC_PREFIXES = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/invite",
  // Creating an organisation, and confirming it: nobody has an account yet.
  "/signup",
  // Certificate verification is, by definition, done by a stranger.
  "/verify",
  // Not `/dev`: the design-system pages are a 404 in production
  // (app/dev/layout.tsx), and in development you sign in like anywhere else.
] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** `/login`, carrying where the person was trying to go. */
export function signInPathFor(pathname: string, search: string): string {
  const destination = `${pathname}${search}`;
  // Nothing to come back to on the home page, and `?next=%2F` on the address
  // somebody sees first is noise.
  return destination === "/"
    ? "/login"
    : `/login?next=${encodeURIComponent(destination)}`;
}

/**
 * Where to go after signing in, from a `next` parameter anybody could write.
 *
 * Only a path on this site. `//evil.example` and `/\evil.example` are both
 * paths to a string-matcher and both other sites to a browser, so the answer
 * is decided by resolving it the way the browser will and comparing origins.
 * Anything doubtful goes home rather than failing: the person has just signed
 * in, and the worst outcome of a bad link should be landing on the home page.
 */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";

  const base = "https://return.invalid";
  let resolved: URL;
  try {
    resolved = new URL(next, base);
  } catch {
    return "/";
  }

  if (resolved.origin !== base) return "/";

  const path = `${resolved.pathname}${resolved.search}${resolved.hash}`;
  // Back to sign-in after signing in would look like the form had failed.
  if (isPublicPath(resolved.pathname)) return "/";

  return path;
}

/**
 * Where the bare domain sends somebody it has signed in: their organisation's
 * own address, which trades the handoff for a session (DECISIONS 212).
 *
 * The handoff and the destination ride in the fragment, which a browser keeps
 * to itself — neither reaches a server's log or the next site's Referer. The
 * destination goes as it came; the far end puts it through safeReturnPath, as
 * the sign-in form does.
 */
export function handoffUrl(
  organisationUrl: string,
  token: string,
  next: string | null,
): string {
  const url = new URL("/login/continue", organisationUrl);
  const fragment = new URLSearchParams({ token });
  if (next) fragment.set("next", next);
  url.hash = fragment.toString();
  return url.toString();
}

/** The far end of handoffUrl: the token and the destination, out of the fragment. */
export function readHandoff(hash: string): { token: string | null; next: string | null } {
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  // Empty is the same as absent: `#token=` hands nothing off.
  const read = (name: string) => {
    const value = fragment.get(name);
    return value === null || value.length === 0 ? null : value;
  };
  return { token: read("token"), next: read("next") };
}
