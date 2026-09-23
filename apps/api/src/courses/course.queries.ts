import { z } from "zod";
import { CatalogParamsSchema, CourseListParamsSchema } from "@corelearn/contracts";

/**
 * The contract schemas, with the non-string fields taught to read a query
 * string.
 *
 * Built by extending the contracts rather than restating them, so a filter
 * added to `CourseListParams` arrives here automatically and only the fields
 * that need coercion are named. The contracts themselves stay strict — they
 * describe the parsed shape, which is what the browser sends as JSON and what
 * every other consumer works with.
 */

/** `?limit=20` is the string "20". */
const limit = z.coerce.number().int().positive().max(100).optional();

/**
 * `?hasCertificate=true` is the string "true", and an absent parameter must
 * stay absent rather than becoming `false` — "any" and "without a
 * certificate" are different filters.
 */
const flag = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const CourseListQuerySchema = CourseListParamsSchema.extend({ limit });
export const CatalogQuerySchema = CatalogParamsSchema.extend({
  limit,
  hasCertificate: flag,
});
