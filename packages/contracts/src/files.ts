import { z } from "zod";

import { IdSchema } from "./primitives";

/**
 * Uploaded files.
 *
 * A file is uploaded on its own and comes back with a URL; whatever it is for
 * — a submission, a logo, a lesson's PDF — then stores that URL like any other
 * address. So the logo field, the cover field and a lesson's file field did
 * not change shape: they already took a path or a URL, and an uploaded file is
 * a path. See docs/DECISIONS.md 189.
 */

/** What a file is for. Decides who may upload it, who may read it, and its limits. */
export const FilePurposeSchema = z.enum([
  "SUBMISSION",
  "LOGO",
  "MARK",
  "COURSE_COVER",
  "LESSON_PDF",
  "LESSON_AUDIO",
  "LESSON_VIDEO",
  "LESSON_CAPTIONS",
  "LESSON_IMAGE",
]);
export type FilePurpose = z.infer<typeof FilePurposeSchema>;

/**
 * Where every uploaded file is read from: a path on the app's own origin.
 *
 * Same-origin so that an image, an audio lesson and a PDF load under the
 * page's own CSP (`'self'`) with the session cookie first-party. The webapp
 * forwards these paths to the API.
 */
export const FILE_URL_PREFIX = "/api/v1/files/";

/**
 * What each kind of file may be, by extension, and how big.
 *
 * The extension is what a person recognises and what a file picker filters
 * on; the API also checks the file's first bytes agree with it, so renaming
 * `setup.exe` to `setup.pdf` gets nowhere. A submission takes whatever its
 * assignment lists, up to the assignment's own limit, inside the cap here.
 */
export const FILE_RULES: Record<
  FilePurpose,
  { extensions: readonly string[]; maxBytes: number }
> = {
  LOGO: { extensions: [".png", ".jpg", ".jpeg", ".webp", ".svg"], maxBytes: 1024 * 1024 },
  MARK: { extensions: [".png", ".jpg", ".jpeg", ".webp", ".svg"], maxBytes: 1024 * 1024 },
  COURSE_COVER: {
    extensions: [".png", ".jpg", ".jpeg", ".webp"],
    maxBytes: 5 * 1024 * 1024,
  },
  LESSON_PDF: { extensions: [".pdf"], maxBytes: 50 * 1024 * 1024 },
  LESSON_AUDIO: {
    extensions: [".mp3", ".m4a", ".ogg", ".wav"],
    maxBytes: 200 * 1024 * 1024,
  },
  /*
   * Played as uploaded — there is no transcoding — so only what every browser
   * plays: MP4 (H.264) and WebM. A gigabyte is about an hour of 1080p from a
   * screen recorder. See docs/DECISIONS.md 199.
   */
  LESSON_VIDEO: {
    extensions: [".mp4", ".m4v", ".webm"],
    maxBytes: 1024 * 1024 * 1024,
  },
  LESSON_CAPTIONS: { extensions: [".vtt"], maxBytes: 1024 * 1024 },
  /*
   * A page's pictures: an image block, a practice question's picture. No
   * SVG — it can carry script, and these are shown inline to learners.
   */
  LESSON_IMAGE: {
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif"],
    maxBytes: 10 * 1024 * 1024,
  },
  SUBMISSION: {
    extensions: [
      ".pdf",
      ".docx",
      ".doc",
      ".xlsx",
      ".xls",
      ".pptx",
      ".ppt",
      ".txt",
      ".csv",
      ".md",
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
      ".gif",
      ".zip",
      ".mp3",
      ".m4a",
    ],
    maxBytes: 100 * 1024 * 1024,
  },
};

/** `Report.Final.PDF` → `.pdf`; no dot, no extension. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot <= 0 ? "" : fileName.slice(dot).toLowerCase();
}

/** `[".pdf", ".docx"]` → "PDF or DOCX", for a message somebody reads. */
export function describeExtensions(extensions: readonly string[]): string {
  const names = [...new Set(extensions.map((e) => e.replace(/^\./, "").toUpperCase()))];
  if (names.length <= 1) return names[0] ?? "no";
  return `${names.slice(0, -1).join(", ")} or ${names.at(-1) ?? ""}`;
}

/**
 * What a submission to this assignment may be: the assignment's own list and
 * limit, inside what the product takes at all. An empty list means anything a
 * submission may be.
 */
export function submissionRules(assignment: {
  acceptedFileTypes: readonly string[];
  maxFileSizeBytes: number;
}): { extensions: readonly string[]; maxBytes: number } {
  const cap = FILE_RULES.SUBMISSION;
  const listed = assignment.acceptedFileTypes
    .map((type) => (type.startsWith(".") ? type : `.${type}`).toLowerCase())
    .filter((type) => cap.extensions.includes(type));

  return {
    extensions: listed.length > 0 ? listed : cap.extensions,
    maxBytes: Math.min(assignment.maxFileSizeBytes, cap.maxBytes),
  };
}

/** `5242880` → "5MB"; `1572864` → "1.5MB"; `262144` → "256KB"; `1073741824` → "1GB". */
export function formatFileLimit(bytes: number): string {
  const gb = Math.round((bytes / (1024 * 1024 * 1024)) * 10) / 10;
  if (gb >= 1) return `${String(gb)}GB`;
  const mb = Math.round((bytes / (1024 * 1024)) * 10) / 10;
  return mb >= 1 ? `${String(mb)}MB` : `${String(Math.round(bytes / 1024))}KB`;
}

/** `POST /files?purpose=…`. A submission says which assignment, for its limits. */
export const UploadFileParamsSchema = z.object({
  purpose: FilePurposeSchema,
  assignmentId: IdSchema.optional(),
});
export type UploadFileParams = z.infer<typeof UploadFileParamsSchema>;

export const StoredFileSchema = z.object({
  id: IdSchema,
  /**
   * From the API, always a path under FILE_URL_PREFIX. The mock has nowhere
   * to keep a file, so it hands back the picture itself for an image and a
   * bundled sample for anything else — which is why this is a string rather
   * than an AssetPath.
   */
  url: z.string().min(1),
  fileName: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
});
export type StoredFile = z.infer<typeof StoredFileSchema>;

/** The id in an uploaded file's URL, or null for any other address. */
export function fileIdFromUrl(url: string | null | undefined): string | null {
  if (!url?.startsWith(FILE_URL_PREFIX)) return null;
  const id = url.slice(FILE_URL_PREFIX.length);
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

export function fileUrl(id: string): string {
  return `${FILE_URL_PREFIX}${id}`;
}
