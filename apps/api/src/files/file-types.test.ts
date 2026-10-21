import { describe, expect, it } from "vitest";

import { describeExtensions } from "@corelearn/contracts";

import { classify, isInline, sniff } from "./file-types.js";
import { parseRange, uuidv7 } from "./files.service.js";
import { cleanFileName } from "./multipart.js";

const bytes = (...values: number[]) => Buffer.from(values);

describe("sniff", () => {
  it.each([
    ["pdf", Buffer.from("%PDF-1.4\n")],
    ["png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)],
    ["jpeg", bytes(0xff, 0xd8, 0xff, 0xe0)],
    ["gif", Buffer.from("GIF89a....")],
    ["webp", Buffer.from("RIFF\0\0\0\0WEBPVP8 ")],
    ["wav", Buffer.from("RIFF\0\0\0\0WAVEfmt ")],
    ["ogg", Buffer.from("OggS\0\x02")],
    ["mp4", Buffer.from("\0\0\0\x20ftypM4A ")],
    ["mp3", Buffer.from("ID3\x04\0")],
    ["mp3", bytes(0xff, 0xfb, 0x90, 0x00)],
    ["zip", bytes(0x50, 0x4b, 0x03, 0x04, 0x14)],
    ["ole", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
    ["svg", Buffer.from('<?xml version="1.0"?>\n<!-- made by hand -->\n<svg xmlns="x">')],
    ["svg", Buffer.from('\uFEFF<svg viewBox="0 0 1 1"/>')],
    ["text", Buffer.from("Dear marker,\nplease find attached… my essay.")],
  ] as const)("recognises %s", (kind, head) => {
    expect(sniff(head)).toBe(kind);
  });

  it("does not take AAC's header for an MP3", () => {
    // ADTS: the same sync bits, with layer 0.
    expect(sniff(bytes(0xff, 0xf1, 0x50, 0x80))).not.toBe("mp3");
  });

  it("calls anything with a NUL byte in it binary, and unknown", () => {
    expect(sniff(Buffer.from("MZ\x90\x00\x03"))).toBeNull();
  });

  it("allows a character cut in half at the end of the head", () => {
    const text = Buffer.from("café");
    expect(sniff(text.subarray(0, text.length - 1))).toBe("text");
  });
});

describe("classify", () => {
  const pdf = Buffer.from("%PDF-1.7");

  it("types a file by its extension, once its bytes agree", () => {
    expect(classify("Report.PDF", pdf, [".pdf"])).toEqual({
      ok: true,
      contentType: "application/pdf",
    });
  });

  it("refuses a renamed file", () => {
    const result = classify("setup.pdf", Buffer.from("MZ\x90\x00"), [".pdf"]);
    expect(result).toEqual({
      ok: false,
      reason:
        "That file is named .pdf but is not one. Save it as a .pdf file and try again.",
    });
  });

  it("refuses an extension the purpose does not list, naming what it does take", () => {
    expect(classify("notes.pdf", pdf, [".docx", ".txt"])).toEqual({
      ok: false,
      reason: "This takes DOCX or TXT files.",
    });
  });

  it("refuses an empty file", () => {
    expect(classify("notes.txt", Buffer.alloc(0), [".txt"])).toEqual({
      ok: false,
      reason: "That file is empty.",
    });
  });

  it("refuses a file with no extension", () => {
    expect(classify("README", Buffer.from("hello"), [".txt"]).ok).toBe(false);
  });
});

describe("describeExtensions", () => {
  it("reads as a list", () => {
    expect(describeExtensions([".pdf"])).toBe("PDF");
    expect(describeExtensions([".pdf", ".docx", ".txt"])).toBe("PDF, DOCX or TXT");
  });
});

describe("isInline", () => {
  it("shows pictures, sound and PDFs, and downloads the rest", () => {
    expect(isInline("image/png")).toBe(true);
    expect(isInline("audio/mpeg")).toBe(true);
    expect(isInline("application/pdf")).toBe(true);
    expect(isInline("image/svg+xml")).toBe(false);
    expect(isInline("text/plain; charset=utf-8")).toBe(false);
  });
});

describe("parseRange", () => {
  it("resolves the three forms against the size", () => {
    expect(parseRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=900-", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
  });

  it("clamps an end past the file to its last byte", () => {
    expect(parseRange("bytes=500-5000", 1000)).toEqual({ start: 500, end: 999 });
  });

  it("calls a range that starts past the end unsatisfiable", () => {
    expect(parseRange("bytes=1000-", 1000)).toBe("unsatisfiable");
    expect(parseRange("bytes=-0", 1000)).toBe("unsatisfiable");
  });

  it("answers several ranges, or nonsense, with the whole file", () => {
    expect(parseRange(undefined, 1000)).toBeNull();
    expect(parseRange("bytes=0-1,5-6", 1000)).toBeNull();
    expect(parseRange("pages=1-2", 1000)).toBeNull();
  });
});

describe("cleanFileName", () => {
  it("keeps only the last path segment", () => {
    expect(cleanFileName("C:\\Users\\sam\\Desktop\\essay.docx")).toBe("essay.docx");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
  });

  it("drops control characters, and names a nameless file", () => {
    expect(cleanFileName("a\u0000b\nc.txt")).toBe("abc.txt");
    expect(cleanFileName("   ")).toBe("file");
    expect(cleanFileName(undefined)).toBe("file");
  });

  it("shortens a long name but keeps its extension", () => {
    const name = cleanFileName(`${"x".repeat(300)}.pdf`);
    expect(name).toHaveLength(200);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});

describe("uuidv7", () => {
  it("is a version 7 UUID that starts with the time", () => {
    const id = uuidv7(0x0190_0000_0000);
    expect(id).toMatch(/^01900000-0000-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
