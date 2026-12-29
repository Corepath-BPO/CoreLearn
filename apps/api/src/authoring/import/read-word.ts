import { once } from "node:events";
import { Worker } from "node:worker_threads";

import { fileRejected } from "../../files/multipart.js";
import { type WordJob, type WordResults } from "./word-import.js";
import { type WordReply } from "./word-worker.js";
import { TOO_LARGE, UNREADABLE } from "./zip-guard.js";

export type WordLimits = {
  /** Memory for one document. Reading takes many times the size of its text. */
  heapMb: number;
  /** How long one document may take. */
  timeoutMs: number;
  /** How many organisations may have one read or waiting, each holding its upload. */
  queue: number;
};

export const WORD_LIMITS: WordLimits = { heapMb: 768, timeoutMs: 20_000, queue: 6 };

/** Settles when the documents ahead have been read. */
let ahead: Promise<unknown> = Promise.resolve();
/** The organisations with a document being read or waiting. */
const importing = new Set<string>();

/**
 * A Word document, read as a course or as one lesson, its HTML cleaned.
 * Throws a 422 with a sentence for the author if it cannot be.
 *
 * It is read in a thread of its own with a limit on memory and time, because
 * a small file can need a great deal of both (DECISIONS 307). A document that
 * passes a limit loses its thread, and everybody else's requests carry on.
 * One is read at a time, so that limit is also the limit for the whole API.
 * An organisation has one place in the queue, so no organisation can fill it
 * and keep the others out (DECISIONS 308).
 */
export async function readWord<As extends keyof WordResults>(
  as: As,
  upload: Buffer,
  fallbackTitle: string,
  tenantId: string,
  limits: WordLimits = WORD_LIMITS,
): Promise<WordResults[As]> {
  if (importing.has(tenantId)) {
    throw fileRejected(
      "Your organisation is already importing a document. Try again in a minute.",
    );
  }
  if (importing.size >= limits.queue) {
    throw fileRejected(
      "Several documents are being imported right now. Try again in a minute.",
    );
  }

  importing.add(tenantId);
  const turn = ahead.then(() => inThread({ as, upload, fallbackTitle }, limits));
  ahead = turn.catch(() => undefined);
  try {
    const reply = await turn;
    if (!reply.ok) throw fileRejected(reply.reason ?? UNREADABLE);
    return reply.result as WordResults[As];
  } finally {
    importing.delete(tenantId);
  }
}

async function inThread(job: WordJob, limits: WordLimits): Promise<WordReply> {
  const worker = new Worker(new URL("./word-worker.js", import.meta.url), {
    workerData: job,
    resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },
  });
  // `once` stops listening when time runs out. If the thread then failed on its
  // way out, nobody would handle the error, and that would stop the whole API.
  worker.on("error", () => undefined);
  try {
    const signal = AbortSignal.timeout(limits.timeoutMs);
    const [reply] = (await once(worker, "message", { signal })) as [WordReply];
    return reply;
  } catch (error) {
    if (passedLimit(error)) return { ok: false, reason: TOO_LARGE };
    // Anything else is a fault in the thread itself, for the error log.
    throw error;
  } finally {
    // Waited for, so the next document starts with this one's memory given back.
    await worker.terminate();
  }
}

function passedLimit(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" ||
      ("code" in error && error.code === "ERR_WORKER_OUT_OF_MEMORY"))
  );
}
