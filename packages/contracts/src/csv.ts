/**
 * One CSV cell. Quoted when it must be; and a value that a spreadsheet would
 * read as a formula — it starts with `=`, `+`, `-` or `@`, or a tab or carriage
 * return — is given a leading apostrophe, because a cell can carry text that
 * somebody else typed: a learner's name, a course title, an organisation's
 * name. Opened in Excel or Sheets, `=HYPERLINK(...)` would otherwise run.
 *
 * Here rather than in the API so that every export — the server's and the
 * one the reports screen builds in the browser — follows the same rule.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Rows of cells as CSV text, with the line endings spreadsheets expect. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
