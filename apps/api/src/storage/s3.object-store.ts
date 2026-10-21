import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

import {
  ObjectNotFoundError,
  type ByteRange,
  type ObjectStore,
  type StoredObject,
} from "./object-store.js";

export type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /**
   * `bucket` in the path rather than the hostname. S3Mock only understands
   * paths; R2 and S3 understand both.
   */
  forcePathStyle: boolean;
};

/**
 * Any S3-compatible store: Cloudflare R2, Amazon S3, Backblaze B2, S3Mock.
 *
 * Uploads go through lib-storage's `Upload`, which streams a body of unknown
 * length as a multipart upload — so a lesson recording is never held in
 * memory whole, and the API does not need to know a file's size before it
 * has read it.
 *
 * Checksums are sent only where S3 requires them. Since early 2025 the SDK
 * adds CRC32 checksums to every request by default, which not every
 * S3-compatible store accepts; "when required" is the setting that works
 * everywhere and loses nothing over TLS. See docs/DECISIONS.md 188.
 */
export class S3ObjectStore implements ObjectStore {
  private readonly client: S3Client;

  constructor(
    private readonly config: S3Config,
    readonly name: "s3" | "local",
  ) {
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  async put(key: string, body: Readable, contentType: string): Promise<void> {
    await new Upload({
      client: this.client,
      params: {
        Bucket: this.config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
    }).done();
  }

  async get(key: string, range?: ByteRange): Promise<StoredObject> {
    try {
      const output = await this.client.send(
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          ...(range
            ? {
                Range: `bytes=${String(range.start)}-${range.end === null ? "" : String(range.end)}`,
              }
            : {}),
        }),
      );

      const body = output.Body;
      if (!(body instanceof Readable)) {
        throw new Error("The object store returned a body that is not a Node stream.");
      }

      const contentLength = output.ContentLength ?? 0;
      const parsed = range ? parseContentRange(output.ContentRange) : null;

      return {
        body,
        contentLength,
        totalSize: parsed?.total ?? contentLength,
        range: parsed ? { start: parsed.start, end: parsed.end } : null,
      };
    } catch (error) {
      if (error instanceof NoSuchKey) throw new ObjectNotFoundError(key);
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
        throw new ObjectNotFoundError(key);
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
    );
  }
}

/** `bytes 100-199/12582912` → its three numbers. */
function parseContentRange(
  header: string | undefined,
): { start: number; end: number; total: number } | null {
  const match = header ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(header) : null;
  if (!match) return null;
  return { start: Number(match[1]), end: Number(match[2]), total: Number(match[3]) };
}
