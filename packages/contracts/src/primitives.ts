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

export const SlugSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Must be a lowercase, hyphenated slug");
export type Slug = z.infer<typeof SlugSchema>;

export const EmailSchema = z.email();
export type Email = z.infer<typeof EmailSchema>;

/** ISO-8601 instant, always UTC, always serialised as a string. */
export const IsoDateTimeSchema = z.iso.datetime();
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

export const UrlSchema = z.url();
export type Url = z.infer<typeof UrlSchema>;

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
