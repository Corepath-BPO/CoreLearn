import { randomBytes } from "node:crypto";
import { type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { type Request, type Response } from "express";
import {
  FILE_RULES,
  describeExtensions,
  extensionOf,
  fileIdFromUrl,
  fileUrl,
  formatFileLimit,
  submissionRules,
  type FilePurpose,
  type Id,
  type StoredFile,
  type UploadFileParams,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { taughtBy } from "../auth/teaching.js";
import { forbidden, notAllowed, notFound } from "../common/api-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertMayOpenLesson } from "../progress/lesson-locks.js";
import {
  featureOff,
  featuresOf,
  lockedStorageOf,
  storageFull,
  storageOf,
} from "../tenancy/limits.js";
import { RequestContext, type SessionContext } from "../tenancy/request-context.js";
import {
  OBJECT_STORE,
  ObjectNotFoundError,
  type ObjectStore,
} from "../storage/object-store.js";
import { classify, isInline, SNIFF_BYTES } from "./file-types.js";
import {
  bounded,
  cleanFileName,
  fileRejected,
  readHead,
  receiveOne,
  type Tally,
} from "./multipart.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Who may put a file of each purpose in. A submission is anybody's own work. */
const UPLOAD_PERMISSION: Record<FilePurpose, "settings:manage" | "course" | null> = {
  LOGO: "settings:manage",
  MARK: "settings:manage",
  COURSE_COVER: "course",
  LESSON_PDF: "course",
  LESSON_AUDIO: "course",
  LESSON_VIDEO: "course",
  LESSON_CAPTIONS: "course",
  LESSON_IMAGE: "course",
  SUBMISSION: null,
};

/**
 * Every string anywhere in a stored value: a lesson page's file addresses sit
 * at any depth (an image block's images, a question's picture), and a walk of
 * the whole document cannot be outrun by the next kind of block.
 */
function stringsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (value !== null && typeof value === "object") {
    return Object.values(value).flatMap(stringsIn);
  }
  return [];
}

type Rules = { extensions: readonly string[]; maxBytes: number };

type FileRow = {
  id: string;
  purpose: FilePurpose;
  key: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedById: string;
};

const FILE_SELECT = {
  id: true,
  purpose: true,
  key: true,
  fileName: true,
  contentType: true,
  sizeBytes: true,
  uploadedById: true,
} as const;

/**
 * Uploaded files: taking them in, handing them out, and clearing them away.
 *
 * A file is uploaded on its own and comes back as an address; the form it was
 * for then saves that address like any other. Nothing records which form —
 * instead, once a day, anything older than a day that no record points at is
 * deleted. That one rule covers a form abandoned after the upload, a logo
 * replaced, a lesson deleted and a submission sent again, without each of
 * those having to remember to tidy up. See docs/DECISIONS.md 189.
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    @Inject(OBJECT_STORE) private readonly store: ObjectStore,
  ) {}

  /** Reads the request's file into the bucket and records it. */
  async upload(request: Request, params: UploadFileParams): Promise<StoredFile> {
    const session = this.context.requireSession();
    const rules = await this.rulesFor(params, session);

    return receiveOne(request, rules.maxBytes, async (incoming) => {
      const fileName = cleanFileName(incoming.fileName);
      const { head, ended } = await readHead(incoming.stream, SNIFF_BYTES);

      const verdict = classify(fileName, head, rules.extensions);
      if (!verdict.ok) throw fileRejected(verdict.reason);

      return this.keep({
        session,
        purpose: params.purpose,
        maxBytes: rules.maxBytes,
        fileName,
        contentType: verdict.contentType,
        head,
        rest: ended ? null : incoming.stream,
      });
    });
  }

  /**
   * A file already read up to its head and classified, into the bucket and
   * recorded: the second half of `upload`, for the one other way a file
   * arrives — a PDF imported as a course (DECISIONS 303). The same limits,
   * storage check and daily sweep apply to it as to any upload.
   *
   * `onChunk` sees each piece of the file on its way to the bucket.
   */
  async keep(input: {
    session: SessionContext;
    purpose: FilePurpose;
    maxBytes: number;
    fileName: string;
    contentType: string;
    head: Buffer;
    rest: Readable | null;
    onChunk?: (chunk: Buffer) => void;
  }): Promise<StoredFile> {
    const { session, purpose, maxBytes, fileName, contentType, head } = input;

    /*
     * What CoreLearn's staff have set for this organisation (DECISIONS 262,
     * 263). Checked in here rather than before the body is read, so the
     * browser gets the sentence and not a dropped connection.
     */
    const { features, room } = await this.prisma.transaction(async (tx) => ({
      features: await featuresOf(tx, session.tenantId),
      room: await storageOf(tx, session.tenantId),
    }));
    if (purpose === "LESSON_VIDEO" && !features.videoUploads) {
      throw featureOff("videoUploads");
    }
    if (room.limitBytes !== null && room.usedBytes >= room.limitBytes) {
      throw storageFull(fileName, room.limitBytes);
    }

    const id = uuidv7();
    const key = `${session.tenantId}/${purpose}/${id}`;

    /*
     * The row first, then the bytes. If the process dies between the two,
     * what is left is a row with nothing behind it, which the daily sweep
     * deletes like any other unused upload. The other order would leave
     * bytes in the bucket that no row knows to delete.
     */
    await this.prisma.scoped.storedFile.create({
      data: {
        id,
        tenantId: session.tenantId,
        purpose,
        key,
        fileName,
        contentType,
        sizeBytes: 0,
        uploadedById: session.userId,
      },
    });

    const tally: Tally = { bytes: 0, overLimit: false };
    const body = bounded(head, input.rest, maxBytes, tally, input.onChunk);

    try {
      await this.store.put(key, body, contentType);
    } catch (error) {
      await this.store.delete(key).catch(() => undefined);
      await this.prisma.scoped.storedFile
        .delete({ where: { id } })
        .catch(() => undefined);
      if (tally.overLimit) {
        throw fileRejected(
          `That file is over ${formatFileLimit(maxBytes)}, which is the limit here.`,
        );
      }
      throw error;
    }

    /*
     * Its size is only known now. One that took the organisation past its
     * storage is taken back out, as though it had never arrived. Counted
     * again, in turn with any other upload finishing now: the count from
     * before the bytes arrived does not include files that finished since,
     * and two large uploads at once would each have fitted (DECISIONS 294).
     */
    const settled = await this.prisma.transaction(async (tx) => {
      const now = await lockedStorageOf(tx, session.tenantId);
      // This file's row still says 0 bytes, so `usedBytes` leaves it out.
      if (now.limitBytes !== null && now.usedBytes + tally.bytes > now.limitBytes) {
        return { fits: false as const, limitBytes: now.limitBytes };
      }
      const updated = await tx.storedFile.update({
        where: { id },
        data: { sizeBytes: tally.bytes },
        select: FILE_SELECT,
      });
      return { fits: true as const, row: updated };
    });

    if (!settled.fits) {
      await this.store.delete(key).catch(() => undefined);
      await this.prisma.scoped.storedFile
        .delete({ where: { id } })
        .catch(() => undefined);
      throw storageFull(fileName, settled.limitBytes);
    }

    return toStoredFile(settled.row);
  }

  /**
   * What a stored file is — its name, type and size — for a form that holds
   * only its address. The lesson editor shows "handbook.pdf · 240KB" where it
   * used to show `/api/v1/files/01a2…`. Who may ask is who may download it.
   */
  async details(id: string): Promise<StoredFile> {
    const row = await this.prisma.scoped.storedFile.findUnique({
      where: { id },
      select: FILE_SELECT,
    });

    if (!row || !(await this.mayRead(row, this.context.session()))) {
      throw notFound("That file");
    }
    return toStoredFile(row);
  }

  /**
   * Sends a file, or the part of it the browser asked for.
   *
   * Reachable without a session, because a logo is drawn on the sign-in page.
   * Every other purpose then checks who is asking; a file somebody may not
   * read is a 404, the same as one that does not exist, so ids cannot be
   * probed for.
   */
  async download(id: string, request: Request, response: Response): Promise<void> {
    const row = await this.prisma.scoped.storedFile.findUnique({
      where: { id },
      select: FILE_SELECT,
    });

    if (!row || !(await this.mayRead(row, this.context.session()))) {
      throw notFound("That file");
    }

    const etag = `"${row.id}"`;
    const isPublic = row.purpose === "LOGO" || row.purpose === "MARK";
    const inline = isInline(row.contentType);

    response.setHeader("Content-Type", row.contentType);
    response.setHeader("Content-Disposition", disposition(inline, row.fileName));
    response.setHeader("X-Content-Type-Options", "nosniff");
    // An id's bytes never change — a new file is a new id — so they can be
    // kept as long as anybody likes. A logo is anybody's to keep.
    response.setHeader(
      "Cache-Control",
      isPublic
        ? "public, max-age=31536000, immutable"
        : "private, max-age=86400, immutable",
    );
    response.setHeader("ETag", etag);
    response.setHeader("Accept-Ranges", "bytes");
    /*
     * Opened on its own rather than through the page, a file is a document in
     * the app's origin. Sandboxed, it cannot run anything there. PDFs are the
     * exception, because a sandboxed PDF will not open in Chrome's viewer at
     * all — and a PDF is only ever stored after its bytes said it was one.
     */
    if (row.contentType !== "application/pdf") {
      response.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
    }

    if (request.headers["if-none-match"] === etag) {
      response.status(304).end();
      return;
    }

    const range = parseRange(request.headers.range, row.sizeBytes);
    if (range === "unsatisfiable") {
      response.setHeader("Content-Range", `bytes */${String(row.sizeBytes)}`);
      response.status(416).end();
      return;
    }

    let object;
    try {
      object = await this.store.get(row.key, range ?? undefined);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) throw notFound("That file");
      throw error;
    }

    response.setHeader("Content-Length", String(object.contentLength));
    if (object.range) {
      response.setHeader(
        "Content-Range",
        `bytes ${String(object.range.start)}-${String(object.range.end)}/${String(object.totalSize)}`,
      );
      response.status(206);
    } else {
      response.status(200);
    }

    try {
      await pipeline(object.body, response);
    } catch (error) {
      // A browser that seeks or closes the tab abandons the response half way.
      // That is ordinary, and there is nobody left to send an error to.
      if ((error as NodeJS.ErrnoException).code !== "ERR_STREAM_PREMATURE_CLOSE") {
        this.logger.warn(`Download of ${row.id} stopped: ${String(error)}`);
      }
    }
  }

  /**
   * Checks an address about to be saved in a field that takes `purpose`.
   *
   * An address that is not an uploaded file passes untouched — a logo on the
   * organisation's own CDN is still allowed. An uploaded one has to exist in
   * this organisation and be the right kind: a lesson PDF cannot become a
   * logo, which is what would make it readable without signing in.
   */
  async checkReference(
    url: string | null | undefined,
    purpose: FilePurpose,
    field: string,
    /*
     * The caller's transaction, when it has one. Without it this opened a
     * second connection and transaction while the caller's was still open,
     * so a save held one pooled connection while waiting for another — which
     * stalls when the pool is busy. DECISIONS 236.
     */
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (url === null || url === undefined) return;
    const id = fileIdFromUrl(url);
    if (id === null) return;

    const row = await (tx ?? this.prisma.scoped).storedFile.findUnique({
      where: { id },
      select: { purpose: true },
    });

    if (row?.purpose !== purpose) {
      throw fileRejected("That file is no longer available. Upload it again.", field);
    }
  }

  /**
   * The files a learner is handing in, checked against the assignment.
   *
   * They were checked against it when uploaded too, but an upload names an
   * assignment only as a hint for its limits — the hand-in is what counts, so
   * the rules are applied again here, to the files actually being sent.
   */
  async submissionFiles(
    tx: Prisma.TransactionClient,
    fileIds: readonly Id[],
    userId: string,
    assignment: { acceptedFileTypes: string[]; maxFileSizeBytes: number },
  ): Promise<{ fileName: string; sizeBytes: number; url: string }[]> {
    if (fileIds.length === 0) return [];

    const unique = [...new Set(fileIds)];
    const rows = await tx.storedFile.findMany({
      where: { id: { in: unique }, purpose: "SUBMISSION", uploadedById: userId },
      select: { id: true, fileName: true, sizeBytes: true },
    });

    if (rows.length !== unique.length) {
      throw fileRejected(
        "One of those files is no longer available. Attach it again.",
        "fileIds",
      );
    }

    const rules = submissionRules(assignment);
    for (const row of rows) {
      if (!rules.extensions.includes(extensionOf(row.fileName))) {
        throw fileRejected(
          `${row.fileName} is not a file this assignment takes. It takes ${describeExtensions(rules.extensions)} files.`,
          "fileIds",
        );
      }
      if (row.sizeBytes > rules.maxBytes) {
        throw fileRejected(
          `${row.fileName} is over ${formatFileLimit(rules.maxBytes)}, which is this assignment's limit.`,
          "fileIds",
        );
      }
    }

    // In the order they were attached, which is the order the learner sees.
    const byId = new Map(rows.map((row) => [row.id, row]));
    return unique.flatMap((id) => {
      const row = byId.get(id);
      return row
        ? [{ fileName: row.fileName, sizeBytes: row.sizeBytes, url: fileUrl(id) }]
        : [];
    });
  }

  /** The daily pass, for every organisation. */
  async sweepAll(now = new Date()): Promise<void> {
    const tenants = await this.prisma.listTenants();
    const failed: string[] = [];

    for (const tenant of tenants) {
      try {
        await this.context.run({ tenant, session: null }, () => this.sweepForTenant(now));
      } catch (error) {
        failed.push(tenant.slug);
        this.logger.error(
          `File sweep failed for ${tenant.slug}: ${String(error)}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    if (failed.length > 0) throw new Error(`File sweep failed for ${failed.join(", ")}`);
  }

  /**
   * Deletes this organisation's uploads that are over a day old and that no
   * record points at. Returns how many went.
   *
   * The day is the grace period for a form somebody has open: the file is
   * uploaded the moment it is chosen, and saved only when they press Save.
   */
  async sweepForTenant(now: Date): Promise<number> {
    const candidates = await this.prisma.scoped.storedFile.findMany({
      where: { createdAt: { lt: new Date(now.getTime() - DAY_MS) } },
      select: { id: true, key: true },
    });
    if (candidates.length === 0) return 0;

    const used = await this.referencedIds();
    let deleted = 0;

    for (const file of candidates) {
      if (used.has(file.id)) continue;
      try {
        // The bytes first: a row whose bytes are gone is retried tomorrow,
        // bytes whose row is gone are lost to the sweep for ever.
        await this.store.delete(file.key);
        await this.prisma.scoped.storedFile.delete({ where: { id: file.id } });
        deleted += 1;
      } catch (error) {
        this.logger.warn(`Could not delete unused file ${file.id}: ${String(error)}`);
      }
    }

    if (deleted > 0) this.logger.log(`Deleted ${String(deleted)} unused uploaded files`);
    return deleted;
  }

  /** Every uploaded file some record in this organisation points at. */
  private async referencedIds(): Promise<Set<string>> {
    const prefix = fileUrl("");
    const db = this.prisma.scoped;

    const [tenant, courses, units, submissionFiles] = await Promise.all([
      db.tenant.findUniqueOrThrow({
        where: { id: this.context.tenantId() },
        select: { logoUrl: true, markUrl: true },
      }),
      db.course.findMany({
        where: { coverImageUrl: { startsWith: prefix } },
        select: { coverImageUrl: true },
      }),
      // Every lesson: a page's files can be in any of its blocks. Read whole
      // rather than filtered by path, because there is no one path to them.
      db.unit.findMany({ select: { content: true } }),
      db.submissionFile.findMany({
        where: { url: { startsWith: prefix } },
        select: { url: true },
      }),
    ]);

    const urls = [
      tenant.logoUrl,
      tenant.markUrl,
      ...courses.map((course) => course.coverImageUrl),
      ...units.flatMap((unit) =>
        stringsIn(unit.content).filter((value) => value.startsWith(prefix)),
      ),
      ...submissionFiles.map((file) => file.url),
    ];

    return new Set(urls.map(fileIdFromUrl).filter((id): id is string => id !== null));
  }

  /** What an upload of this purpose may be, and whether this person may make it. */
  private async rulesFor(
    params: UploadFileParams,
    session: SessionContext,
  ): Promise<Rules> {
    const needs = UPLOAD_PERMISSION[params.purpose];
    if (needs === "settings:manage" && !session.permissions.includes("settings:manage")) {
      throw forbidden();
    }
    if (
      needs === "course" &&
      !session.permissions.includes("course:create") &&
      !session.permissions.includes("course:edit")
    ) {
      throw forbidden();
    }

    if (params.purpose !== "SUBMISSION") return FILE_RULES[params.purpose];

    if (!params.assignmentId) {
      throw fileRejected("Say which assignment this file is for.", "assignmentId");
    }

    const assignment = await this.prisma.scoped.assignment.findUnique({
      where: { id: params.assignmentId },
      select: {
        unitId: true,
        allowFiles: true,
        acceptedFileTypes: true,
        maxFileSizeBytes: true,
      },
    });
    if (!assignment) throw notFound("That assignment");
    // Work is handed in by people on the course, once the lesson has opened,
    // and the file is the start of handing it in. DECISIONS 319.
    await this.prisma.transaction((tx) =>
      assertMayOpenLesson(tx, session, assignment.unitId),
    );
    if (!assignment.allowFiles) {
      throw notAllowed("This assignment is written work — it does not take files.");
    }

    return submissionRules(assignment);
  }

  private async mayRead(row: FileRow, session: SessionContext | null): Promise<boolean> {
    switch (row.purpose) {
      case "LOGO":
      case "MARK":
        return true;
      case "SUBMISSION":
        // The person who handed it in, and the people who mark it.
        if (session === null) return false;
        if (session.userId === row.uploadedById) return true;
        if (!session.permissions.includes("submission:grade")) return false;
        return session.role !== "INSTRUCTOR" || this.teachesSubmission(row.id, session);
      case "COURSE_COVER":
      case "LESSON_PDF":
      case "LESSON_AUDIO":
      case "LESSON_VIDEO":
      case "LESSON_CAPTIONS":
      case "LESSON_IMAGE":
        return session !== null;
    }
  }

  /**
   * Whether a handed-in file belongs to an assignment on a course this
   * instructor teaches — the rule for marking it (DECISIONS 216). Asked by
   * role rather than `teacherId()`: a download is a plain link with no view
   * header, and an administrator marks everything. A file not yet attached
   * to a submission is its uploader's alone.
   */
  private async teachesSubmission(
    fileId: string,
    session: SessionContext,
  ): Promise<boolean> {
    const theirs = await this.prisma.scoped.submissionFile.count({
      where: {
        url: fileUrl(fileId),
        submission: {
          assignment: { unit: { section: { course: taughtBy(session.userId) } } },
        },
      },
    });
    return theirs > 0;
  }
}

function toStoredFile(row: FileRow): StoredFile {
  return {
    id: row.id as Id,
    url: fileUrl(row.id),
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
  };
}

/**
 * `Range: bytes=…` resolved against the file's size.
 *
 * One range only. A request for several is answered with the whole file,
 * which the standard allows and which no audio or PDF reader needs otherwise.
 */
export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null | "unsatisfiable" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;

  const [, from = "", to = ""] = match;
  if (from === "" && to === "") return null;

  if (from === "") {
    // The last N bytes.
    const length = Number(to);
    if (length === 0 || size === 0) return "unsatisfiable";
    return { start: Math.max(0, size - length), end: size - 1 };
  }

  const start = Number(from);
  const end = to === "" ? size - 1 : Math.min(Number(to), size - 1);
  if (start >= size || end < start) return "unsatisfiable";
  return { start, end };
}

/**
 * `inline` or `attachment`, with the name in both forms browsers read: plain
 * ASCII for the old ones, and RFC 5987's encoded UTF-8 for everything since.
 */
function disposition(inline: boolean, fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * A version 7 UUID: a millisecond timestamp, then randomness.
 *
 * The same shape Prisma's `uuid(7)` default makes, generated here because the
 * object's key is built from the id before the row exists.
 */
export function uuidv7(now = Date.now()): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(now, 0, 6);
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
