import { Readable } from "node:stream";

/**
 * Where uploaded bytes live.
 *
 * Three operations, which is all the API asks of a bucket: write a stream,
 * read one back (optionally a byte range, which is how an audio player seeks),
 * and delete. Everything else — who may upload, who may read, what a file is
 * for — is decided above this, so the same code runs against Cloudflare R2,
 * the S3Mock container and the array the tests use.
 */

export type ByteRange = { start: number; end: number | null };

export type StoredObject = {
  body: Readable;
  /** Bytes in `body`: the range's length when a range was asked for. */
  contentLength: number;
  /** The whole object's size, for `Content-Range`. */
  totalSize: number;
  /** Set when a range was served. */
  range: { start: number; end: number } | null;
};

export interface ObjectStore {
  readonly name: "s3" | "local" | "memory";
  /** Write `body` under `key`. The stream's length need not be known. */
  put(key: string, body: Readable, contentType: string): Promise<void>;
  /** Read `key`, or part of it. Throws `ObjectNotFoundError` if it is not there. */
  get(key: string, range?: ByteRange): Promise<StoredObject>;
  /** Remove `key`. Removing something already gone is not an error. */
  delete(key: string): Promise<void>;
}

export const OBJECT_STORE = Symbol("corelearn.object-store");

export class ObjectNotFoundError extends Error {
  constructor(key: string) {
    super(`No object at ${key}`);
    this.name = "ObjectNotFoundError";
  }
}

/** Keeps objects in a Map. For tests, which should never need a bucket. */
export class MemoryObjectStore implements ObjectStore {
  readonly name = "memory";
  readonly objects = new Map<string, { bytes: Buffer; contentType: string }>();

  async put(key: string, body: Readable, contentType: string): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.from(chunk as Uint8Array));
    this.objects.set(key, { bytes: Buffer.concat(chunks), contentType });
  }

  get(key: string, range?: ByteRange): Promise<StoredObject> {
    const object = this.objects.get(key);
    if (!object) return Promise.reject(new ObjectNotFoundError(key));

    const total = object.bytes.length;
    if (!range) {
      return Promise.resolve({
        body: Readable.from([object.bytes]),
        contentLength: total,
        totalSize: total,
        range: null,
      });
    }

    const end = Math.min(range.end ?? total - 1, total - 1);
    const slice = object.bytes.subarray(range.start, end + 1);
    return Promise.resolve({
      body: Readable.from([slice]),
      contentLength: slice.length,
      totalSize: total,
      range: { start: range.start, end },
    });
  }

  delete(key: string): Promise<void> {
    this.objects.delete(key);
    return Promise.resolve();
  }
}
