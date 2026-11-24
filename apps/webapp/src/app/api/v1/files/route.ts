import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

import { apiTarget } from "@/lib/api-target";

/**
 * Uploads, streamed to the API rather than through the `/api/v1` rewrite.
 *
 * Next forwards a rewritten request from a copy of its body that it caps at
 * 10MB (`proxyClientMaxBodySize`) and holds in memory. Past the cap the copy
 * just ends, the API waits for the rest of a multipart body that never comes,
 * and thirty seconds later Next answers 500 — which is what any lesson video
 * over 10MB got. Raising the cap would mean holding every upload, up to a
 * gigabyte, in this server's memory. So this one path is piped through
 * instead: byte for byte, with backpressure, and no timeout but the API's.
 * Everything else under /api/v1 still goes through the rewrite, which this
 * route outranks only here. See docs/DECISIONS.md 201.
 */

/** What the API reads off a request: the session, the form, who is asking. */
const FORWARDED_HEADERS = [
  "cookie",
  "content-type",
  "content-length",
  "accept",
  "accept-language",
  "user-agent",
  "x-forwarded-for",
] as const;

/** Connection-level headers, which describe this hop and not the response. */
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "proxy-connection",
  "trailer",
  "te",
]);

export function POST(request: Request): Promise<Response> {
  const target = apiTarget();
  // On the mock nothing is uploaded over HTTP, so there is nothing here.
  if (target === null) return Promise.resolve(new Response(null, { status: 404 }));

  const incoming = new URL(request.url);
  const destination = new URL(`${target}/files${incoming.search}`);

  const headers: Record<string, string> = {};
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  // The organisation is read off the host the person is on, as the rewrite
  // tells the API it in X-Forwarded-Host.
  headers["x-forwarded-host"] = request.headers.get("host") ?? incoming.host;
  headers["x-forwarded-proto"] = incoming.protocol.replace(":", "");

  return new Promise<Response>((resolve) => {
    const send = destination.protocol === "https:" ? httpsRequest : httpRequest;

    const upstream = send(destination, { method: "POST", headers }, (response) => {
      resolve(
        new Response(Readable.toWeb(response) as unknown as ReadableStream<Uint8Array>, {
          status: response.statusCode ?? 502,
          headers: responseHeaders(response),
        }),
      );
    });

    upstream.on("error", () => {
      resolve(
        Response.json(
          {
            code: "SERVER_ERROR",
            message: "Something went wrong on our side. Try again in a moment.",
          },
          { status: 502 },
        ),
      );
    });

    // Somebody pressing Cancel, or closing the tab, stops the upload upstream too.
    request.signal.addEventListener("abort", () => {
      upstream.destroy();
    });

    if (request.body === null) {
      upstream.end();
      return;
    }
    Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>)
      .on("error", () => {
        upstream.destroy();
      })
      .pipe(upstream);
  });
}

function responseHeaders(response: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(response.headers)) {
    if (value === undefined || HOP_BY_HOP.has(name)) continue;
    if (Array.isArray(value)) {
      for (const one of value) headers.append(name, one);
    } else {
      headers.set(name, value);
    }
  }
  return headers;
}
