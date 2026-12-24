import { inflateRawSync } from "node:zlib";

/**
 * Whether a .docx is safe to hand to the reader, decided by opening it.
 *
 * A .docx is a zip, and a zip says how big each file in it will be when
 * unpacked — but that is a claim, and a small upload can unpack to gigabytes
 * (a "zip bomb"). The reader (mammoth, through JSZip) unpacks the XML parts
 * whole, in memory, and believes the claim. So before it sees the file, every
 * part it may read is unpacked here with a hard cap on the bytes that come
 * out, which no claim can talk past. The parts left unchecked are the ones
 * nothing reads: pictures, which the import leaves out (DECISIONS 303).
 *
 * Inflating the same compressed bytes always gives the same output, so a
 * part that fits here is the size it will be when the reader opens it.
 */

export type ArchiveLimits = {
  /** How many files the archive may hold. Word writes about twenty. */
  maxEntries: number;
  /** All the XML in it, unpacked, together. */
  maxXmlBytes: number;
};

export const DOCX_LIMITS: ArchiveLimits = {
  maxEntries: 2_000,
  maxXmlBytes: 25 * 1024 * 1024,
};

export class ArchiveRefused extends Error {}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
/** The end record's fixed part, and the longest comment that may follow it. */
const EOCD_SIZE = 22;
const MAX_COMMENT = 0xffff;

type Entry = {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
};

/** Parts that are read as XML: everything the reader opens is one of these. */
function isRead(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".xml") || lower.endsWith(".rels");
}

/**
 * Throws `ArchiveRefused` with a sentence for the author if the archive is
 * not one to open; returns quietly if it is.
 */
export function checkArchive(buffer: Buffer, limits: ArchiveLimits = DOCX_LIMITS): void {
  const entries = centralDirectory(buffer, limits.maxEntries);

  let budget = limits.maxXmlBytes;
  for (const entry of entries) {
    if (!isRead(entry.name)) continue;
    budget -= unpackedSize(buffer, entry, budget);
  }
}

function centralDirectory(buffer: Buffer, maxEntries: number): Entry[] {
  const end = findEndRecord(buffer);
  const count = buffer.readUInt16LE(end + 10);
  const size = buffer.readUInt32LE(end + 12);
  const offset = buffer.readUInt32LE(end + 16);

  // Zip64 marks its fields with all-ones; no Word document needs it.
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) {
    throw new ArchiveRefused("That document is too large to import.");
  }
  if (count > maxEntries) {
    throw new ArchiveRefused("That document holds too many files to import.");
  }
  if (offset + size > end) throw unreadable();

  const entries: Entry[] = [];
  let at = offset;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > end || buffer.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      throw unreadable();
    }
    const flags = buffer.readUInt16LE(at + 8);
    const method = buffer.readUInt16LE(at + 10);
    const compressedSize = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const localOffset = buffer.readUInt32LE(at + 42);
    const name = buffer.subarray(at + 46, at + 46 + nameLength).toString("utf8");

    // Encrypted parts cannot be read by anybody without the password.
    if ((flags & 0x1) !== 0) {
      throw new ArchiveRefused(
        "That document is password-protected. Remove the password in Word and try again.",
      );
    }
    entries.push({ name, method, compressedSize, localOffset });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function findEndRecord(buffer: Buffer): number {
  const earliest = Math.max(0, buffer.length - EOCD_SIZE - MAX_COMMENT);
  for (let at = buffer.length - EOCD_SIZE; at >= earliest; at -= 1) {
    if (buffer.readUInt32LE(at) === EOCD_SIGNATURE) return at;
  }
  throw unreadable();
}

/** The part's real unpacked size, refusing as soon as it passes `budget`. */
function unpackedSize(buffer: Buffer, entry: Entry, budget: number): number {
  const at = entry.localOffset;
  if (at + 30 > buffer.length || buffer.readUInt32LE(at) !== LOCAL_SIGNATURE) {
    throw unreadable();
  }
  const start = at + 30 + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28);
  const data = buffer.subarray(start, start + entry.compressedSize);
  if (data.length !== entry.compressedSize) throw unreadable();

  if (entry.method === 0) {
    if (data.length > budget) throw tooBig();
    return data.length;
  }
  if (entry.method !== 8) throw unreadable();

  let size: number;
  try {
    // One byte past the budget is enough to know it is over.
    size = inflateRawSync(data, { maxOutputLength: budget + 1 }).length;
  } catch (error) {
    if (error instanceof RangeError || isBufferTooLarge(error)) throw tooBig();
    throw unreadable();
  }
  if (size > budget) throw tooBig();
  return size;
}

function isBufferTooLarge(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ERR_BUFFER_TOO_LARGE"
  );
}

function tooBig(): ArchiveRefused {
  return new ArchiveRefused(
    "That document is too large to import. Split it into smaller documents and import each one.",
  );
}

function unreadable(): ArchiveRefused {
  return new ArchiveRefused(
    "That file could not be opened as a Word document. Open it in Word, save it as .docx and try again.",
  );
}
