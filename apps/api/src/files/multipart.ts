import { Readable } from "node:stream";
import busboy from "busboy";
import { type Request } from "express";

import { ApiException } from "../common/api-error.js";

/**
 * Reading one file out of a multipart request, as a stream.
 *
 * busboy rather than multer because nothing here wants the file on disk or in
 * memory: the bytes go from the request to the bucket as they arrive, so a
 * lesson recording costs the API a few chunks of memory however long it is.
 */

export type IncomingFile = { fileName: string; stream: Readable };

/**
 * A refusal about a file, with the reason as the message — so a toast can say
 * it — and against the field, so a form can put it in place.
 */
export function fileRejected(reason: string, field = "file"): ApiException {
  return new ApiException(
    { code: "VALIDATION_FAILED", message: reason, fieldErrors: { [field]: [reason] } },
    422,
  );
}

/**
 * Hands the request's `file` part to `handle`, and settles once the whole
 * request has been read.
 *
 * Waiting for the end of the request even after a refusal is deliberate. A
 * response sent while the browser is still uploading reaches it as a reset
 * connection rather than as the 422 that says what was wrong, so a refused
 * file is drained, not abandoned.
 */
export function receiveOne<T>(
  request: Request,
  maxBytes: number,
  handle: (file: IncomingFile) => Promise<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let parser: busboy.Busboy;
    try {
      parser = busboy({
        headers: request.headers,
        // Browsers send UTF-8 filenames; busboy's default reads them as Latin-1.
        defParamCharset: "utf8",
        // One past the limit, so the limit itself is still allowed and the
        // byte after it is seen — and refused — by the caller's own count.
        limits: { files: 1, fields: 5, parts: 10, fileSize: maxBytes + 1 },
      });
    } catch {
      reject(fileRejected("Send the file as a form upload."));
      return;
    }

    let work: Promise<T> | null = null;

    parser.on("file", (field, stream, info) => {
      if (work !== null || field !== "file") {
        stream.resume();
        return;
      }
      work = handle({ fileName: info.filename ?? "", stream }).catch((error: unknown) => {
        // Whatever stopped reading, keep the request moving to its end.
        stream.resume();
        throw error;
      });
      // Settled below, on close; this only stops Node calling it unhandled meanwhile.
      work.catch(() => undefined);
    });

    parser.on("close", () => {
      if (work === null) {
        reject(fileRejected("Choose a file to upload."));
        return;
      }
      work.then(resolve, reject);
    });

    parser.on("error", (error: unknown) => {
      request.unpipe(parser);
      request.resume();
      reject(
        error instanceof ApiException
          ? error
          : fileRejected("That upload was cut short."),
      );
    });

    request.pipe(parser);
  });
}

/**
 * The first `size` bytes of a stream, without losing the rest.
 *
 * The stream is left paused at the point the head ends, so it can be read on
 * from there. `ended` says there is no rest — the whole file was smaller.
 */
export function readHead(
  stream: Readable,
  size: number,
): Promise<{ head: Buffer; ended: boolean }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let length = 0;

    const finish = (ended: boolean) => {
      stream.pause();
      stream.off("data", onData);
      stream.off("end", onEnd);
      stream.off("error", onError);
      resolve({ head: Buffer.concat(chunks), ended });
    };
    const onData = (chunk: Buffer) => {
      chunks.push(chunk);
      length += chunk.length;
      if (length >= size) finish(false);
    };
    const onEnd = () => {
      finish(true);
    };
    const onError = (error: Error) => {
      reject(error);
    };

    stream.on("data", onData);
    stream.once("end", onEnd);
    stream.once("error", onError);
  });
}

/** How much went through `bounded`, and whether it stopped for being too big. */
export type Tally = { bytes: number; overLimit: boolean };

/**
 * The head, then the rest of the stream, refusing to go past `maxBytes`.
 *
 * The source is iterated without being destroyed on the way out: it belongs
 * to busboy, which needs to drain it to reach the end of the request.
 * `onChunk` sees each piece that is let through, as it is.
 */
export function bounded(
  head: Buffer,
  rest: Readable | null,
  maxBytes: number,
  tally: Tally,
  onChunk?: (chunk: Buffer) => void,
): Readable {
  const take = (bytes: Buffer): Buffer => {
    tally.bytes += bytes.length;
    if (tally.bytes > maxBytes) {
      tally.overLimit = true;
      throw new Error("The file is over its limit.");
    }
    onChunk?.(bytes);
    return bytes;
  };

  async function* chunks(): AsyncGenerator<Buffer> {
    yield take(head);
    if (rest === null) return;
    for await (const chunk of rest.iterator({ destroyOnReturn: false })) {
      yield take(chunk as Buffer);
    }
  }

  return Readable.from(chunks());
}

/**
 * What the uploading computer called the file, made fit to keep.
 *
 * Only the last path segment — some browsers have sent the whole path — with
 * control characters removed, and cut to a length a database column and a
 * Content-Disposition header are both comfortable with.
 */
export function cleanFileName(raw: string | undefined): string {
  const base = (raw ?? "").split(/[\\/]/).at(-1) ?? "";
  // eslint-disable-next-line no-control-regex
  const printable = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (printable.length === 0) return "file";
  if (printable.length <= 200) return printable;

  const dot = printable.lastIndexOf(".");
  const extension = dot > 0 && printable.length - dot <= 10 ? printable.slice(dot) : "";
  return printable.slice(0, 200 - extension.length) + extension;
}
