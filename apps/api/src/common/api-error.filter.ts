import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { type Response } from "express";
import { ApiErrorSchema, type ApiError } from "@corelearn/contracts";
import { Prisma } from "@corelearn/database";

/**
 * Every error leaves as `{ code, message, fieldErrors? }`.
 *
 * Nest's default error body is `{ statusCode, message, error }`, which is a
 * third shape the UI would have to learn on top of the two it has. More
 * importantly, an unhandled exception's default body includes its message —
 * and an unhandled exception's message is whatever the database, the driver
 * or a library decided to say, which is not something to hand to a browser.
 *
 * So: anything thrown deliberately is passed through, and anything else
 * becomes a generic 500 with the real cause logged server-side, where it
 * belongs.
 */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    const { status, body, logAsError } = this.describe(exception);

    if (logAsError) {
      // The whole exception, not just its message: a stack is the only thing
      // that makes a 500 actionable, and this is the one place it is kept.
      this.logger.error(exception);
    }

    response.status(status).json(body);
  }

  private describe(exception: unknown): {
    status: number;
    body: ApiError;
    logAsError: boolean;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      // Ours already: thrown by api-error.ts, already in the right shape.
      const parsed = ApiErrorSchema.safeParse(response);
      if (parsed.success) {
        return { status, body: parsed.data, logAsError: false };
      }

      // Nest's own — a 404 from no matching route, a 413 from a body limit,
      // a 429 from the throttler. Translated rather than passed through.
      return {
        status,
        body: {
          code: codeForStatus(status),
          message: messageForStatus(status),
        },
        // 500 as a literal, for the same reason the tables below are tables:
        // `status` is a number, and comparing it against an enum member reads
        // as though the two types agree when they do not.
        logAsError: status >= 500,
      };
    }

    // The database refusing something a person can cause: two requests racing
    // for the same unique value, or a row deleted between being read and
    // being written. Neither is our side failing, and a 500 tells the person
    // to wait and retry the same thing. Services that know which field was
    // taken still say so themselves; this is for every place that does not.
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const known = PRISMA_ERRORS[exception.code];
      if (known) {
        return { ...known, logAsError: false };
      }
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        code: "UNKNOWN",
        message: "Something went wrong on our side. Try again in a moment.",
      },
      logAsError: true,
    };
  }
}

/*
 * Lookup tables rather than switches.
 *
 * `HttpException.getStatus()` is typed `number`, and comparing a number
 * against members of the `HttpStatus` enum is the sort of thing that happens
 * to work and reads as though the types line up when they do not. Indexing a
 * map keyed by those same enum members says the same thing without pretending
 * the status is an enum value.
 */

const CODES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: "BAD_REQUEST",
  [HttpStatus.UNAUTHORIZED]: "UNAUTHENTICATED",
  [HttpStatus.FORBIDDEN]: "FORBIDDEN",
  [HttpStatus.NOT_FOUND]: "NOT_FOUND",
  [HttpStatus.CONFLICT]: "CONFLICT",
  [HttpStatus.PAYLOAD_TOO_LARGE]: "PAYLOAD_TOO_LARGE",
  [HttpStatus.UNPROCESSABLE_ENTITY]: "VALIDATION_FAILED",
  [HttpStatus.TOO_MANY_REQUESTS]: "TOO_MANY_REQUESTS",
};

const GENERIC_FAILURE = "Something went wrong on our side. Try again in a moment.";

const MESSAGES: Record<number, string> = {
  [HttpStatus.UNAUTHORIZED]: "Sign in to continue.",
  [HttpStatus.FORBIDDEN]: "You do not have access to that.",
  [HttpStatus.NOT_FOUND]: "That page does not exist.",
  [HttpStatus.PAYLOAD_TOO_LARGE]: "That file is too large to upload.",
  [HttpStatus.TOO_MANY_REQUESTS]: "Too many attempts. Wait a moment and try again.",
};

/** Prisma's codes: P2002 a unique constraint, P2025 a record that is not there. */
const PRISMA_ERRORS: Record<string, { status: number; body: ApiError }> = {
  P2002: {
    status: HttpStatus.CONFLICT,
    body: {
      code: "CONFLICT",
      message: "Somebody else changed this at the same moment. Reload and try again.",
    },
  },
  P2025: {
    status: HttpStatus.NOT_FOUND,
    body: {
      code: "NOT_FOUND",
      message: "That no longer exists. Reload to see the latest.",
    },
  },
};

function codeForStatus(status: number): string {
  return CODES[status] ?? "UNKNOWN";
}

function messageForStatus(status: number): string {
  return MESSAGES[status] ?? GENERIC_FAILURE;
}
