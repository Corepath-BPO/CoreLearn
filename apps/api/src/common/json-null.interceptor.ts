import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { type Observable, map } from "rxjs";

/**
 * A handler that returns `null` should send the four bytes `null`, not zero
 * bytes.
 *
 * Nest's response controller checks `isNil(result)` and calls `response.send()`
 * rather than `response.json()` — so an endpoint whose contract is
 * `Promise<EnrolledCourse | null>` answers 200 with a completely empty body
 * and no content type. A client doing `await response.json()` then fails on a
 * syntax error instead of reading a null, and the course overview page breaks
 * for exactly the learners who are not enrolled yet.
 *
 * The fix is small and slightly sly, so it is worth spelling out. `isNil` is
 * false for an object, so Nest takes the `response.json()` path; Express's
 * `json` runs the value through `JSON.stringify`, which honours `toJSON` and
 * produces the string "null". The client gets a real null.
 *
 * A 204 handler is left alone: `logout` genuinely has no content, and a body
 * on a 204 is a protocol violation rather than a nicety.
 */
const NULL_BODY = { toJSON: () => null };

@Injectable()
export class JsonNullInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value !== null) return value;

        const response = context.switchToHttp().getResponse<{ statusCode: number }>();
        if (response.statusCode === 204) return value;

        return NULL_BODY;
      }),
    );
  }
}
