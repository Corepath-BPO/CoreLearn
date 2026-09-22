/**
 * The one piece of the tenant the server is allowed to hear about from the
 * browser.
 *
 * A web app manifest is fetched by the browser itself, outside the page, so
 * nothing on the client can reach it — and in phase 1 the tenant lives in the
 * browser, so the server cannot look it up either. A cookie is the only way
 * across, and it is the same shape phase 2 uses for real: the server reads the
 * tenant off the request.
 *
 * Read defensively, because what comes back is only ever as trustworthy as
 * what could be typed into a console. The name is capped and stripped of
 * control characters, and the colour has to be a hex triple or it is dropped —
 * the alternative is an installed app called whatever the last person to open
 * devtools felt like, in a colour that is not one.
 */

/** Not httpOnly: the client writes it, because the client is what knows. */
export const BRAND_COOKIE = "corelearn.brand.manifest.v1";

/** A home screen label people scan rather than read. */
const MAX_NAME = 60;
const MAX_SHORT_NAME = 24;

const HEX = /^#[0-9a-f]{6}$/i;
/**
 * Unicode's control category, rather than a hand-written range.
 *
 * A class spelled out as a low-codepoint range tends to end up holding the
 * actual characters after something reformats the file, and then nobody can
 * read what it matches. Naming the category covers the same set, and does not
 * need the no-control-regex rule turned off to say so.
 */
const CONTROL = /\p{Cc}/gu;

export type BrandManifest = {
  name: string;
  /** Derived rather than stored, so it is not a field anybody has to fill in. */
  shortName: string;
  themeColor: string;
};

/** What the client puts in the cookie: the short name is worked out here. */
export type BrandCookie = Omit<BrandManifest, "shortName">;

/** What the manifest says when no tenant has introduced itself. */
export const VENDOR_MANIFEST = {
  name: "CoreLearn",
  shortName: "CoreLearn",
  description: "Workplace learning that people actually finish.",
  themeColor: "#7BC043",
} as const;

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(CONTROL, "").trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : null;
}

export function readBrandCookie(raw: string | undefined): BrandManifest | null {
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (typeof parsed !== "object" || parsed === null) return null;

    const record = parsed as Record<string, unknown>;
    const name = clean(record.name, MAX_NAME);
    if (name === null) return null;

    // Capped well above a hex triple, then matched whole. Trimming to seven
    // first would turn "#2f4fb8; background: red" into a colour somebody did
    // not ask for instead of rejecting it — safe, because the pattern is
    // anchored either way, but quietly wrong.
    const themeColor = clean(record.themeColor, 64);

    return {
      name,
      // A home screen shows about a dozen characters under an icon, so a long
      // name becomes its first word rather than an ellipsis: "Northwind", not
      // "Northwind Le…". An explicit short name would be another field for an
      // administrator to fill in and keep current, for one label.
      shortName:
        clean(record.shortName, MAX_SHORT_NAME) ??
        (name.split(/\s+/)[0] ?? name).slice(0, MAX_SHORT_NAME),
      themeColor:
        themeColor !== null && HEX.test(themeColor)
          ? themeColor
          : VENDOR_MANIFEST.themeColor,
    };
  } catch {
    // Somebody has been editing their cookies. They get ours.
    return null;
  }
}

/** Serialises what the client knows; the rest is derived on the way out. */
export function brandCookieValue(brand: BrandCookie): string {
  return encodeURIComponent(JSON.stringify(brand));
}
