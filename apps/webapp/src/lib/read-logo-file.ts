/**
 * Turning a file somebody chose into something safe to store and render.
 *
 * Phase 1 has nowhere to put an uploaded file, so it becomes a data URL and
 * travels in the tenant record. That is still a URL, so nothing that renders
 * a logo has to know the difference — and when phase 2 adds object storage,
 * the only thing that changes is this function, which will POST the bytes and
 * return the address it gets back.
 *
 * SVG is accepted because logos are usually SVG, and an SVG can contain a
 * script. It is safe here for a specific reason rather than a hopeful one:
 * every place a logo renders uses `<img>`, and an SVG in an `<img>` is drawn
 * in a restricted mode with no scripting and no external fetches. That
 * guarantee is the whole argument, so it is worth saying out loud that it
 * ends the moment somebody inlines one instead — and that a real backend has
 * to sanitise on the way in regardless, because this check runs on the
 * machine of the person doing the uploading.
 */

/** What a logo may be. Anything else is not a picture we can promise to draw. */
const ACCEPTED = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"] as const;

/** The attribute value for the file picker, so the dialog filters too. */
export const LOGO_ACCEPT = ACCEPTED.join(",");

/**
 * Generous for a logo, and small enough that the mock store stays inside
 * sessionStorage: base64 adds about a third, and the seed is already 225KB.
 */
export const MAX_LOGO_BYTES = 256 * 1024;

export type LogoReadResult =
  { ok: true; dataUrl: string } | { ok: false; reason: string };

/** Human-sized, for a message somebody reads rather than parses. */
function kb(bytes: number): string {
  return `${String(Math.round(bytes / 1024))}KB`;
}

export function checkLogoFile(file: {
  type: string;
  size: number;
}): LogoReadResult | null {
  if (!ACCEPTED.includes(file.type as (typeof ACCEPTED)[number])) {
    return {
      ok: false,
      // Named rather than listed as media types: "image/svg+xml" is not what
      // anybody calls the file sitting on their desktop.
      reason: "That is not an image. PNG, JPEG, SVG and WebP all work.",
    };
  }

  if (file.size > MAX_LOGO_BYTES) {
    return {
      ok: false,
      reason: `That file is ${kb(file.size)}. A logo has to be under ${kb(
        MAX_LOGO_BYTES,
      )}.`,
    };
  }

  if (file.size === 0) {
    return { ok: false, reason: "That file is empty." };
  }

  return null;
}

/**
 * Reads a chosen file, or says why it will not.
 *
 * Never throws: a file picker is the one control where the interesting cases
 * are all failures, and a caller that has to remember to catch is a caller
 * that will not.
 */
export async function readLogoFile(file: File): Promise<LogoReadResult> {
  const problem = checkLogoFile(file);
  if (problem) return problem;

  return new Promise<LogoReadResult>((resolve) => {
    const reader = new FileReader();

    reader.onerror = () => {
      resolve({ ok: false, reason: "That file could not be read." });
    };

    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string" || !result.startsWith("data:image/")) {
        resolve({ ok: false, reason: "That file could not be read as an image." });
        return;
      }
      resolve({ ok: true, dataUrl: result });
    };

    reader.readAsDataURL(file);
  });
}
