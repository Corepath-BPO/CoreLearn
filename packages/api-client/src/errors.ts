import { ApiErrorSchema, type ApiError } from "@corelearn/contracts";

/**
 * The one error type screens have to handle.
 *
 * MockApiClient throws it and HttpApiClient will throw it too, parsed from the
 * API's `{ code, message, fieldErrors }` body — so error handling written
 * against the mock keeps working against the real API.
 */
export class ApiClientError extends Error {
  readonly code: string;
  readonly fieldErrors: Record<string, string[]> | undefined;
  readonly status: number | undefined;

  constructor(error: ApiError, status?: number) {
    super(error.message);
    this.name = "ApiClientError";
    this.code = error.code;
    this.fieldErrors = error.fieldErrors;
    this.status = status;
  }

  static from(unknownError: unknown): ApiClientError {
    if (unknownError instanceof ApiClientError) return unknownError;

    const parsed = ApiErrorSchema.safeParse(unknownError);
    if (parsed.success) return new ApiClientError(parsed.data);

    return new ApiClientError({
      code: "UNKNOWN",
      message:
        unknownError instanceof Error
          ? unknownError.message
          : "Something went wrong. Try again.",
    });
  }
}

export function notFound(what: string): ApiClientError {
  return new ApiClientError(
    { code: "NOT_FOUND", message: `${what} no longer exists.` },
    404,
  );
}

export function unauthenticated(): ApiClientError {
  return new ApiClientError(
    { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    401,
  );
}

export function forbidden(): ApiClientError {
  return new ApiClientError(
    { code: "FORBIDDEN", message: "You do not have access to that." },
    403,
  );
}

export function validationFailed(fieldErrors: Record<string, string[]>): ApiClientError {
  return new ApiClientError(
    { code: "VALIDATION_FAILED", message: "Check the highlighted fields.", fieldErrors },
    422,
  );
}
