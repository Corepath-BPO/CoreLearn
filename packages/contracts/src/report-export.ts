import { z } from "zod";

import { toCsv } from "./csv";
import type { CourseCompletionRow, LearnerProgressRow, ReportRange } from "./reports";

/**
 * The two reports that can be taken away as a file, and what is in each file.
 *
 * The API builds the CSV (`GET /reports/:report/export`), because whether a
 * file may be made at all is a rule the server keeps: `report:export`, and the
 * organisation's `reportsExport` feature (DECISIONS 316). The columns live here
 * so the API and the mock make the same file.
 */
export const ExportableReportSchema = z.enum(["course-completion", "learner-progress"]);
export type ExportableReport = z.infer<typeof ExportableReportSchema>;

export const COURSE_COMPLETION_COLUMNS = [
  "Course",
  "Category",
  "Enrolled",
  "Finished",
  "In progress",
  "Overdue",
  "Completion %",
  "Course length (minutes)",
  "Median days to finish",
] as const;

export const LEARNER_PROGRESS_COLUMNS = [
  "First name",
  "Last name",
  "Email",
  "Groups",
  "Assigned",
  "Finished",
] as const;

export function courseCompletionTable(rows: readonly CourseCompletionRow[]): string[][] {
  return [
    [...COURSE_COMPLETION_COLUMNS],
    ...rows.map((row) => [
      row.title,
      row.category,
      String(row.enrolled),
      String(row.completed),
      String(row.inProgress),
      String(row.overdue),
      String(row.completionRate),
      String(row.lengthMinutes),
      row.medianDaysToFinish === null ? "" : String(row.medianDaysToFinish),
    ]),
  ];
}

export function learnerProgressTable(rows: readonly LearnerProgressRow[]): string[][] {
  return [
    [...LEARNER_PROGRESS_COLUMNS],
    ...rows.map((row) => [
      row.user.firstName,
      row.user.lastName,
      row.user.email,
      row.groupNames.join("; "),
      String(row.assigned),
      String(row.completed),
    ]),
  ];
}

/**
 * A table as the file a spreadsheet opens. Every cell goes through `csvCell`,
 * so text somebody typed cannot become a formula. A byte-order mark first,
 * written as an escape: Excel reads a UTF-8 CSV without one as Latin-1 and
 * turns every accented name into mojibake.
 */
export function reportCsv(table: readonly (readonly string[])[]): string {
  return String.fromCharCode(0xfeff) + toCsv(table);
}

export function reportFileName(report: ExportableReport, range: ReportRange): string {
  return `${report}-${range}.csv`;
}
