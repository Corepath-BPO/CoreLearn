import { z } from "zod";

/**
 * Shapes every other contract is built from.
 *
 * Types are always inferred from the schema with `z.infer` — there are no
 * hand-written duplicates anywhere in the monorepo, so a schema change is a
 * type error at every call site.
 */

export const IdSchema = z.string().min(1).brand<"Id">();
export type Id = z.infer<typeof IdSchema>;

/**
 * Brands a string as an Id, validating it first.
 *
 * This is the point of the brand: values that arrive as plain strings — route
 * params, form fields, anything off the wire — have to pass through here
 * before they can be put in a request, so an unvalidated string cannot reach
 * the API by accident. Throws on an empty value, which for a route param is
 * the right shape of failure.
 */
export function toId(value: string): Id {
  return IdSchema.parse(value);
}

export const SlugSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Must be a lowercase, hyphenated slug");
export type Slug = z.infer<typeof SlugSchema>;

/**
 * The message is set here rather than per form: zod's default ("Invalid email
 * address") is the kind of vague, technical wording the voice rules rule out,
 * and every form that takes an email should say the same useful thing.
 */
export const EmailSchema = z.email("Enter a valid email address, like you@company.com");
export type Email = z.infer<typeof EmailSchema>;

/** ISO-8601 instant, always UTC, always serialised as a string. */
export const IsoDateTimeSchema = z.iso.datetime();
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/**
 * A web address, and only a web address.
 *
 * `z.url()` on its own accepts anything the WHATWG parser does, which includes
 * `javascript:alert(1)` and `data:text/html,…`. Every one of these ends up in
 * an `src` — an iframe, a video, an image — so the scheme is pinned to the two
 * that mean "fetch this from a server".
 */
export const UrlSchema = z.url({ protocol: /^https?$/ });
export type Url = z.infer<typeof UrlSchema>;

/**
 * An absolute URL *or* an app-relative path. Bundled assets (the sample PDF,
 * local media) are served from the app itself and have no origin, so they
 * cannot be validated as URLs.
 */
export const AssetPathSchema = z
  .string()
  .min(1)
  // Deliberately not URL.canParse: contracts run in the browser, in Node and
  // inside NestJS, and the package targets ES2023 with no DOM lib.
  //
  // A path is one slash and then not another, nor a backslash: browsers read
  // `//host/x` and `/\host/x` as another site's address, which an <img> or a
  // link would then load (DECISIONS 292). Nor a control character anywhere:
  // browsers delete tabs and newlines from a URL before reading it, so
  // `/\t/host/x` arrives as `//host/x` (COR-47). A plain space is not removed,
  // so it cannot make a path into an address, and is still allowed.
  .refine(
    (value) =>
      // eslint-disable-next-line no-control-regex -- refusing them is the point
      /^\/(?![/\\])[^\x00-\x1f\x7f]*$/.test(value) || /^https?:\/\/\S+$/i.test(value),
    {
      message: "Must be an absolute URL or a path starting with /",
    },
  );
export type AssetPath = z.infer<typeof AssetPathSchema>;

/**
 * Where a logo lives: an address, or the picture itself.
 *
 * An organisation either has its logo hosted somewhere already, or it hands
 * us a file. Phase 1 has no file storage, so a handed-over file becomes a
 * data URL and is carried in the record — which is still a URL, so nothing
 * that renders it has to know the difference. Phase 2 puts the bytes in
 * object storage and stores the address it gets back, and only the code that
 * reads the file changes.
 *
 * The media type is part of the pattern rather than a separate check: a data
 * URL that is not an image is not a logo, whatever it claims to be, and the
 * shortest place to say so is here.
 */
export const LogoSourceSchema = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value.startsWith("/") ||
      /^https?:\/\/\S+$/i.test(value) ||
      /^data:image\/(png|jpeg|svg\+xml|webp);base64,[A-Za-z0-9+/=]+$/.test(value),
    { message: "Must be a web address, a path starting with /, or an image file" },
  );
export type LogoSource = z.infer<typeof LogoSourceSchema>;

/** Cursor-paginated list. Every list endpoint in the API returns this shape. */
export function paginated<TItem extends z.ZodTypeAny>(item: TItem) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
    total: z.number().int().nonnegative(),
  });
}

export type Paginated<TItem> = {
  items: TItem[];
  nextCursor: string | null;
  total: number;
};

/** The single error shape the UI has to handle, from mock and real API alike. */
export const ApiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** The longest first or last name a person can give themselves. */
export const PERSON_NAME_MAX = 80;

/**
 * A first or last name somebody types for themselves — accepting an
 * invitation, signing up. Trimmed, and bounded: it is shown in every list and
 * written into every export, and "no limit" is an invitation to paste a page.
 */
export function personNameSchema(part: "first" | "last") {
  return z
    .string()
    .trim()
    .min(1, `Enter your ${part} name`)
    .max(PERSON_NAME_MAX, `Keep it to ${String(PERSON_NAME_MAX)} characters or fewer`);
}
