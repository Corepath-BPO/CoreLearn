import { HttpException, HttpStatus } from "@nestjs/common";
import { type ApiError } from "@corelearn/contracts";

/**
 * The one error shape the API returns, matching what the UI already handles.
 *
 * `ApiClientError.from()` in @corelearn/api-client parses exactly this body —
 * `{ code, message, fieldErrors? }` — so error handling that was written
 * against the mock keeps working unchanged against the API. The codes below
 * are the ones the mock threw, for the same reason.
 *
 * The messages are written for the person who will read them. "Sign in to
 * continue." rather than "401 Unauthorized"; no stack traces, no SQL, no
 * internal identifiers, whatever went wrong.
 */
export class ApiException extends HttpException {
  constructor(body: ApiError, status: HttpStatus) {
    super(body, status);
  }

  get body(): ApiError {
    return this.getResponse() as ApiError;
  }
}

export function notFound(what: string): ApiException {
  return new ApiException(
    { code: "NOT_FOUND", message: `${what} no longer exists.` },
    HttpStatus.NOT_FOUND,
  );
}

export function unauthenticated(): ApiException {
  return new ApiException(
    { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    HttpStatus.UNAUTHORIZED,
  );
}

export function forbidden(): ApiException {
  return new ApiException(
    { code: "FORBIDDEN", message: "You do not have access to that." },
    HttpStatus.FORBIDDEN,
  );
}

export function validationFailed(fieldErrors: Record<string, string[]>): ApiException {
  return new ApiException(
    {
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields.",
      fieldErrors,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

export function conflict(message: string): ApiException {
  return new ApiException({ code: "CONFLICT", message }, HttpStatus.CONFLICT);
}

/**
 * For a request that is well-formed and permitted but cannot be done — a
 * second attempt at a quiz that allows one, enrolling on a course whose
 * prerequisite is unfinished.
 *
 * Distinct from VALIDATION_FAILED because there is no field to highlight; the
 * problem is with the state of the world, not with what was typed.
 */
export function notAllowed(message: string): ApiException {
  return new ApiException(
    { code: "NOT_ALLOWED", message },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

/**
 * For anything done to a lesson that has not opened yet, on a course whose
 * lessons open in order: playing it, recording progress, taking its quiz,
 * handing its work in. Its own code, so the player can tell it from other
 * refusals. DECISIONS 266.
 */
export function lessonLocked(finishFirst: string | null): ApiException {
  return new ApiException(
    {
      code: "LESSON_LOCKED",
      message:
        finishFirst === null
          ? "This lesson has not opened yet. Lessons in this course open in order."
          : `Finish "${finishFirst}" first. Lessons in this course open in order.`,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

export function tooManyRequests(message: string): ApiException {
  return new ApiException(
    { code: "TOO_MANY_REQUESTS", message },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
