import { parentPort, workerData } from "node:worker_threads";

import { importWord, type WordJob, type WordResults } from "./word-import.js";
import { DocumentRefused } from "./zip-guard.js";

/** The thread `readWord` starts: one document in, one answer out. */

export type WordReply =
  | { ok: true; result: WordResults[keyof WordResults] }
  /** `reason` is a sentence for the author, when there is one to give. */
  | { ok: false; reason: string | null };

async function reply(): Promise<WordReply> {
  try {
    return { ok: true, result: await importWord(workerData as WordJob) };
  } catch (error) {
    // The reader throws on a file it cannot make sense of. That is the file's
    // fault and an ordinary answer, not a fault of ours to log.
    return { ok: false, reason: error instanceof DocumentRefused ? error.message : null };
  }
}

parentPort?.postMessage(await reply());
