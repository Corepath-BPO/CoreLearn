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

export const UrlSchema = z.url();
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
  .refine((value) => value.startsWith("/") || /^https?:\/\/\S+$/i.test(value), {
    message: "Must be an absolute URL or a path starting with /",
  });
export type AssetPath = z.infer<typeof AssetPathSchema>;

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
