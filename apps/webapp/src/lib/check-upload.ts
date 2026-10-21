import { describeExtensions, extensionOf, formatFileLimit } from "@corelearn/contracts";

/**
 * The gate in front of a file somebody chose, before it is sent anywhere.
 *
 * The API decides — it also reads the file's first bytes, which this does not
 * — but a refusal that arrives after a 40MB upload is a minute of somebody's
 * time spent finding out the file was a .mov. So the two checks that need
 * nothing but the file's name and size happen here first, from the same rules
 * and in the same words.
 */

export type UploadRules = { extensions: readonly string[]; maxBytes: number };

/** The file picker's `accept`, so the dialog filters by the same list. */
export function acceptFor(rules: UploadRules): string {
  return rules.extensions.join(",");
}

/** "PDF or DOCX, up to 10MB" — for the hint under a control. */
export function describeRules(rules: UploadRules): string {
  return `${describeExtensions(rules.extensions)}, up to ${formatFileLimit(rules.maxBytes)}`;
}

/** Why this file will not do, or null if it may be sent. */
export function checkUpload(
  file: { name: string; size: number },
  rules: UploadRules,
): string | null {
  if (!rules.extensions.includes(extensionOf(file.name))) {
    return `This takes ${describeExtensions(rules.extensions)} files.`;
  }
  if (file.size === 0) return "That file is empty.";
  if (file.size > rules.maxBytes) {
    return `That file is ${formatFileLimit(file.size)}. The limit here is ${formatFileLimit(rules.maxBytes)}.`;
  }
  return null;
}
