import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { type Observable, map } from "rxjs";

/**
 * Everything this API returns is JSON, including the things Nest would not
 * send as JSON on its own.
 *
 * Nest's response controller branches on the handler's result. `isNil(result)`
 * sends an empty body, and anything else goes to `response.send()` — which for
 * an object means JSON, and for a primitive means Express's `send`, which
 * guesses `text/html`. Two endpoints fall into those cracks:
 *
 *   GET /enrollments/course/:slug   → 200, zero bytes, no content type
 *   GET /notifications/unread-count → 200, `2`, Content-Type: text/html
 *
 * Both "work" if the client ignores the content type and parses the body
 * anyway. Neither is a JSON API, and the first one breaks outright — a client
 * calling `.json()` on an empty body gets a syntax error rather than a null,
 * so the course page fails for exactly the learners who are not enrolled.
 *
 * The fix is one line of sleight of hand, worth spelling out. `isNil` is false
 * for an object, so wrapping the value sends Nest down the `response.json()`
 * path; Express's `json` runs the wrapper through `JSON.stringify`, which
 * honours `toJSON` and produces the original value, correctly typed.
 *
 * A 204 is left alone. `logout` genuinely has no content, and a body on a 204
 * is a protocol violation rather than a nicety.
 */
@Injectable()
export class JsonBodyInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        // Objects and arrays already take the json path.
        if (typeof value === "object" && value !== null) return value;

        // Genuinely nothing to send.
        if (value === undefined) return value;

        const response = context.switchToHttp().getResponse<{ statusCode: number }>();
        if (response.statusCode === 204) return value;

        return { toJSON: () => value };
      }),
    );
  }
}
