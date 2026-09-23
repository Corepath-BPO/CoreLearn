import { type ArgumentMetadata, Injectable, type PipeTransform } from "@nestjs/common";
import { type ZodType, type ZodError } from "zod";

import { validationFailed } from "./api-error.js";

/**
 * Validation, from the same schemas the browser validates against.
 *
 * This is the whole reason `nestjs-zod` is not a dependency. It would bring
 * `@nestjs/swagger` as a peer, it does not support NestJS 12, and what it
 * mainly provides — `createZodDto` — exists to make zod schemas look like the
 * DTO classes that `class-validator` needs. There are no DTO classes here.
 * A contract is a schema; a schema validates; that is the pipe.
 *
 * Field errors are flattened to `Record<string, string[]>`, which is what
 * `ApiError.fieldErrors` is and what react-hook-form on the other side reads
 * straight into the form. A nested path becomes a dotted key, so
 * `answers[0].optionId` arrives as `answers.0.optionId`.
 */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown, _metadata: ArgumentMetadata): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw validationFailed(toFieldErrors(result.error));
    }

    return result.data;
  }
}

/** Convenience so a controller reads `@Body(zodBody(LoginRequestSchema))`. */
export function zodBody<T>(schema: ZodType<T>): ZodValidationPipe<T> {
  return new ZodValidationPipe(schema);
}

/**
 * The same pipe, named for where it is used.
 *
 * Query strings are always strings — `?limit=20` arrives as `"20"` — so a
 * schema used here has to say so, with `z.coerce` on the fields that are not
 * text. That is done per schema rather than by coercing everything on the way
 * in, because a blanket "numeric-looking strings become numbers" pass would
 * turn `?search=2024` into a number and fail a field that is legitimately a
 * string. The schema knows which is which; a generic pass cannot.
 */
export function zodQuery<T>(schema: ZodType<T>): ZodValidationPipe<T> {
  return new ZodValidationPipe(schema);
}

export function toFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    /*
     * An issue with no path is about the object as a whole — a refinement
     * across two fields, say. It is filed under "_" rather than dropped,
     * because "Check the highlighted fields" with nothing highlighted is the
     * most annoying error message there is.
     *
     * Contracts that cross-validate already set a path (ResetPasswordRequest
     * points its mismatch at confirmPassword), so this is the fallback rather
     * than the usual case.
     */
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }

  return fieldErrors;
}
