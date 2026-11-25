import { type ZodType } from "zod";
import { ApiErrorSchema } from "@corelearn/contracts";

import { ApiClientError } from "../errors";

/**
 * One fetch, with the three things every call needs: cookies, the error
 * shape, and a parse on the way back.
 *
 * Responses are validated against the contract schema rather than cast. The
 * API already parses everything on the way out, so this is belt over a belt —
 * and it is worth it for exactly one reason: it is what makes a mismatch
 * between the API and the contracts surface at the boundary, with the field
 * named, instead of three components later as a blank space on a page.
 *
 * That is not hypothetical. An endpoint returning `null` as a zero-byte body
 * and another answering `Content-Type: text/html` for a number both got
 * through server-side tests and would have been caught here on the first
 * request.
 */

export type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** Serialised as JSON. Omitted entirely when undefined. */
  body?: unknown;
  /**
   * Sent as multipart instead of `body`. The browser writes the Content-Type,
   * because only it knows the boundary between the parts.
   */
  form?: FormData;
  /** Undefined and null entries are dropped rather than sent as "undefined". */
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
};

export class HttpTransport {
  readonly #baseUrl: string;
  readonly #headers: Record<string, string>;

  /** `headers` go with every request: the instructor area's view, say. */
  constructor(baseUrl: string, headers: Record<string, string> = {}) {
    // Trailing slash removed once here, so every path can start with one.
    this.#baseUrl = baseUrl.replace(/\/+$/, "");
    this.#headers = headers;
  }

  /**
   * A file the API sends as an attachment, with the name it gave it — for an
   * export, which is not JSON to parse but a document to save.
   */
  async download(
    path: string,
    options: Pick<RequestOptions, "query"> = {},
  ): Promise<{ fileName: string; data: Blob }> {
    const response = await this.#fetch(path, options);
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "download";
    return { fileName, data: await response.blob() };
  }

  /** For endpoints that return nothing. */
  async send(path: string, options: RequestOptions = {}): Promise<void> {
    await this.#fetch(path, options);
  }

  async request<T>(
    schema: ZodType<T>,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const response = await this.#fetch(path, options);
    return this.#parse(schema, response.status, await response.text());
  }

  /**
   * A multipart upload that reports how far it has got.
   *
   * fetch cannot say how much of a request body has been sent, and for a
   * gigabyte of video "Uploading…" with no end in sight is not good enough —
   * so this one request goes through XMLHttpRequest, whose upload events can.
   * Everything after the bytes leave is the same as `request`: the same
   * errors, the same parse.
   */
  upload<T>(
    schema: ZodType<T>,
    path: string,
    options: {
      form: FormData;
      query?: RequestOptions["query"];
      signal?: AbortSignal;
      /** 0 to 1, as the body is sent. */
      onProgress: (fraction: number) => void;
    },
  ): Promise<T> {
    const url = this.#url(path, options.query);

    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      // The session cookie, as `credentials: "include"` sends it for fetch.
      xhr.withCredentials = true;

      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable && event.total > 0) {
          options.onProgress(event.loaded / event.total);
        }
      });
      xhr.addEventListener("load", () => {
        try {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(this.#parse(schema, xhr.status, xhr.responseText));
          } else {
            reject(this.#errorFrom(xhr.status, xhr.responseText));
          }
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
      xhr.addEventListener("error", () => {
        reject(networkError());
      });
      xhr.addEventListener("abort", () => {
        reject(new DOMException("The upload was cancelled.", "AbortError"));
      });

      if (options.signal?.aborted) {
        reject(new DOMException("The upload was cancelled.", "AbortError"));
        return;
      }
      options.signal?.addEventListener("abort", () => {
        xhr.abort();
      });

      xhr.send(options.form);
    });
  }

  #parse<T>(schema: ZodType<T>, status: number, text: string): T {
    /*
     * An empty body where one was expected is a bug on the server, and this
     * is where it is caught. `JSON.parse("")` throws a SyntaxError naming a
     * position, which tells nobody anything.
     */
    if (text.length === 0) {
      throw new ApiClientError(
        {
          code: "EMPTY_RESPONSE",
          message: "The server sent an empty response where data was expected.",
        },
        status,
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ApiClientError(
        {
          code: "MALFORMED_RESPONSE",
          message: "The server sent something that was not JSON.",
        },
        status,
      );
    }

    const result = schema.safeParse(parsed);

    if (!result.success) {
      /*
       * The API and the contracts have drifted. Naming the paths makes that a
       * two-minute fix rather than an afternoon — and it is deliberately not
       * swallowed, because a response that does not match the contract is not
       * something to render optimistically.
       */
      const where = result.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ");

      throw new ApiClientError(
        {
          code: "CONTRACT_MISMATCH",
          message: `The server's reply did not match what this version of the app expects (${where}).`,
        },
        status,
      );
    }

    return result.data;
  }

  #url(path: string, query: RequestOptions["query"]): URL {
    // A base like "/api/v1" is resolved against the page it is called from,
    // which is what keeps every organisation's requests on its own subdomain.
    const url = new URL(`${this.#baseUrl}${path}`, globalThis.location?.href);

    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null) continue;
      url.searchParams.set(key, String(value));
    }

    return url;
  }

  async #fetch(path: string, options: RequestOptions): Promise<Response> {
    const url = this.#url(path, options.query);

    let response: Response;

    try {
      response = await fetch(url, {
        method: options.method ?? "GET",
        /*
         * The session is an httpOnly cookie, and the app and the API are on
         * different origins in every environment — so this is not optional,
         * and omitting it produces a very confusing 401 on every request.
         */
        credentials: "include",
        headers:
          options.body === undefined || options.form !== undefined
            ? this.#headers
            : { ...this.#headers, "Content-Type": "application/json" },
        body:
          options.form ??
          (options.body === undefined ? undefined : JSON.stringify(options.body)),
        signal: options.signal,
      });
    } catch {
      /*
       * A network failure, a CORS rejection, or the API not running. None of
       * them produce a response to read a code out of, so they share one —
       * and the message says what a person can actually do about it.
       *
       * The thrown error is deliberately not carried along: fetch reports all
       * three as `TypeError: Failed to fetch`, which tells a reader nothing
       * the message above does not, and passing it on would put a browser
       * internals string in front of somebody whose wifi dropped.
       */
      throw networkError();
    }

    if (response.ok) return response;

    throw this.#errorFrom(response.status, await response.text().catch(() => ""));
  }

  #errorFrom(status: number, text: string): ApiClientError {
    if (text.length > 0) {
      try {
        const parsed = ApiErrorSchema.safeParse(JSON.parse(text));
        if (parsed.success) return new ApiClientError(parsed.data, status);
      } catch {
        // Not JSON. Falls through to the generic error below, which is the
        // right answer for a proxy's HTML error page.
      }
    }

    /*
     * Something in front of the API answered — a load balancer, a proxy, a
     * gateway timeout. The body is not ours and is not worth showing.
     */
    return new ApiClientError(
      {
        code: status >= 500 ? "SERVER_ERROR" : "UNKNOWN",
        message:
          status >= 500
            ? "Something went wrong on our side. Try again in a moment."
            : "That request could not be completed.",
      },
      status,
    );
  }
}

/** A network failure, a CORS rejection, or the API not running. */
function networkError(): ApiClientError {
  return new ApiClientError({
    code: "NETWORK",
    message: "Could not reach the server. Check your connection and try again.",
  });
}
