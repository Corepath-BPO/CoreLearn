import { crc32, inflateRawSync } from "node:zlib";

/**
 * A .docx, unpacked here and packed again for the reader.
 *
 * A .docx is a zip, and a zip says how big each file in it will be when
 * unpacked — but that is a claim, and a small upload can unpack to gigabytes
 * (a "zip bomb"). The reader (mammoth, through JSZip) unpacks whole files in
 * memory and believes the claim. So it is never given the upload. The XML
 * parts are unpacked here, with a hard cap on the bytes that come out, and the
 * reader gets a new, uncompressed archive of those parts and nothing else.
 *
 * Checking the upload and then handing it over is not enough, and was tried
 * (DECISIONS 307). The document itself names the files the reader opens, so a
 * check that skips any file can be sent round it; and two zip readers can
 * disagree about what one file contains, so the archive that was checked need
 * not be the one that is read. With one archive read once, neither matters.
 *
 * What is left out is what no import uses: pictures (DECISIONS 303), fonts,
 * embedded files, and mammoth's own style map.
 */

export type ArchiveLimits = {
  /** How many files the archive may hold. Word writes about twenty. */
  maxEntries: number;
  /** All the XML in it, unpacked, together. */
  maxXmlBytes: number;
};

export const DOCX_LIMITS: ArchiveLimits = {
  maxEntries: 2_000,
  maxXmlBytes: 8 * 1024 * 1024,
};

/** A document turned away, with a sentence that tells its author why. */
export class DocumentRefused extends Error {}

export const TOO_LARGE =
  "That document is too large to import. Split it into smaller documents and import each one.";
export const UNREADABLE =
  "That file could not be read as a Word document. Open it in Word, save it as .docx and try again.";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
/** The end record's fixed part, and the longest comment that may follow it. */
const EOCD_SIZE = 22;
const MAX_COMMENT = 0xffff;
/** The flag that says an entry's name is UTF-8. */
const UTF8_NAME = 0x800;

type Entry = {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
};

type Part = { name: string; data: Buffer };

/** The parts passed on. A document whose text is in any other file is refused. */
function isXml(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".xml") || lower.endsWith(".rels");
}

/**
 * The upload's XML parts in an archive of our own, for the reader to open.
 * Throws `DocumentRefused`, with a sentence for the author, if the upload is
 * not one to open.
 */
export function repackArchive(
  upload: Buffer,
  limits: ArchiveLimits = DOCX_LIMITS,
): Buffer {
  const entries = centralDirectory(upload, limits.maxEntries).filter((entry) =>
    isXml(entry.name),
  );

  // Files in a real archive do not overlap. Without this, thousands of entries
  // could point at the same bytes and have them unpacked once each.
  const packed = entries.reduce((total, entry) => total + entry.compressedSize, 0);
  if (packed > upload.length) throw unreadable();

  let budget = limits.maxXmlBytes;
  const parts = entries.map((entry): Part => {
    const data = unpack(upload, entry, budget);
    budget -= data.length;
    return { name: entry.name, data };
  });
  return storedArchive(parts);
}

/** A zip of these parts, uncompressed: the sizes it states are the real ones. */
function storedArchive(parts: Part[]): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const part of parts) {
    const name = Buffer.from(part.name, "utf8");

    // The fields a file's own header and its directory entry have in common.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0); // version needed: 2.0
    shared.writeUInt16LE(UTF8_NAME, 2);
    shared.writeUInt32LE(crc32(part.data), 10);
    shared.writeUInt32LE(part.data.length, 14); // packed size
    shared.writeUInt32LE(part.data.length, 18); // unpacked size
    shared.writeUInt16LE(name.length, 22);

    files.push(uint32(LOCAL_SIGNATURE), shared, name, part.data);

    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    directory.push(uint32(CENTRAL_SIGNATURE), uint16(20), shared, rest, name);

    offset += 4 + shared.length + name.length + part.data.length;
  }

  const directorySize = directory.reduce((total, piece) => total + piece.length, 0);
  const end = Buffer.alloc(EOCD_SIZE);
  end.writeUInt32LE(EOCD_SIGNATURE, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}

function uint16(value: number): Buffer {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(value);
  return bytes;
}

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}

function centralDirectory(buffer: Buffer, maxEntries: number): Entry[] {
  const end = findEndRecord(buffer);
  const count = buffer.readUInt16LE(end + 10);
  const size = buffer.readUInt32LE(end + 12);
  const offset = buffer.readUInt32LE(end + 16);

  // Zip64 marks its fields with all-ones; no Word document needs it.
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) {
    throw new DocumentRefused("That document is too large to import.");
  }
  if (count > maxEntries) {
    throw new DocumentRefused("That document holds too many files to import.");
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
      throw new DocumentRefused(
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

/** The part, unpacked, refusing as soon as it passes `budget` bytes. */
function unpack(buffer: Buffer, entry: Entry, budget: number): Buffer {
  const at = entry.localOffset;
  if (at + 30 > buffer.length || buffer.readUInt32LE(at) !== LOCAL_SIGNATURE) {
    throw unreadable();
  }
  const start = at + 30 + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28);
  const packed = buffer.subarray(start, start + entry.compressedSize);
  if (packed.length !== entry.compressedSize) throw unreadable();

  if (entry.method !== 0 && entry.method !== 8) throw unreadable();
  let data = packed;
  if (entry.method === 8) {
    try {
      // One byte past the budget is enough to know it is over.
      data = inflateRawSync(packed, { maxOutputLength: budget + 1 });
    } catch (error) {
      if (error instanceof RangeError || isBufferTooLarge(error)) throw tooBig();
      throw unreadable();
    }
  }
  if (data.length > budget) throw tooBig();
  return data;
}

function isBufferTooLarge(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ERR_BUFFER_TOO_LARGE"
  );
}

function tooBig(): DocumentRefused {
  return new DocumentRefused(TOO_LARGE);
}

function unreadable(): DocumentRefused {
  return new DocumentRefused(UNREADABLE);
}
