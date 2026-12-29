"use client";

import { useMemo, useState } from "react";
import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import {
  useCourseCompletionReport,
  useExportReport,
  useLearnerProgressReport,
  useSession,
  useTenant,
} from "@corelearn/api-client";
import {
  hasPermission,
  type CourseCompletionRow,
  type LearnerProgressRow,
  type ReportRange,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { DataTable, type DataTableColumn } from "@corelearn/ui/components/data-table";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { NoResultsIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatDuration } from "@corelearn/ui/lib/format";

import { useArea } from "@/lib/area";

const RANGES: { value: ReportRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "12m", label: "12 months" },
];

type Report = "courses" | "people";

/** Hands a file the API made to the browser to save. */
function saveFile(fileName: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function AdminReports() {
  // The instructor sidebar calls this page Progress, administration Reports.
  const area = useArea();
  const [range, setRange] = useState<ReportRange>("30d");
  const [report, setReport] = useState<Report>("courses");

  const courses = useCourseCompletionReport(range);
  const people = useLearnerProgressReport(range);

  const courseColumns = useMemo<DataTableColumn<CourseCompletionRow>[]>(
    () => [
      { id: "title", accessorKey: "title", header: "Course" },
      { id: "category", accessorKey: "category", header: "Category" },
      {
        id: "enrolled",
        accessorKey: "enrolled",
        header: "Enrolled",
        cell: ({ row }) => <span className="tabular-nums">{row.original.enrolled}</span>,
      },
      {
        id: "completed",
        accessorKey: "completed",
        header: "Finished",
        cell: ({ row }) => <span className="tabular-nums">{row.original.completed}</span>,
      },
      {
        id: "overdue",
        accessorKey: "overdue",
        header: "Overdue",
        cell: ({ row }) => (
          <span
            className={
              row.original.overdue > 0
                ? "font-medium text-destructive tabular-nums"
                : "tabular-nums"
            }
          >
            {row.original.overdue}
          </span>
        ),
      },
      {
        id: "completionRate",
        accessorKey: "completionRate",
        header: "Completion",
        cell: ({ row }) => (
          <div className="flex w-36 items-center gap-2">
            <ProgressBar
              size="sm"
              value={row.original.completionRate}
              label={`${row.original.title} completion`}
            />
            <span className="shrink-0 text-sm tabular-nums">
              {row.original.completionRate}%
            </span>
          </div>
        ),
      },
      {
        id: "lengthMinutes",
        accessorKey: "lengthMinutes",
        header: "Course length",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {formatDuration(row.original.lengthMinutes)}
          </span>
        ),
      },
      {
        id: "medianDaysToFinish",
        accessorKey: "medianDaysToFinish",
        header: "Days to finish",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {formatDaysToFinish(row.original.medianDaysToFinish)}
          </span>
        ),
      },
    ],
    [],
  );

  const peopleColumns = useMemo<DataTableColumn<LearnerProgressRow>[]>(
    () => [
      {
        id: "name",
        accessorFn: (row) => `${row.user.firstName} ${row.user.lastName}`,
        header: "Person",
        cell: ({ row }) => (
          <span className="font-medium">
            {row.original.user.firstName} {row.original.user.lastName}
          </span>
        ),
      },
      {
        id: "groups",
        accessorFn: (row) => row.groupNames.join(", "),
        header: "Groups",
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.groupNames.join(", ") || "—"}
          </span>
        ),
      },
      {
        id: "assigned",
        accessorKey: "assigned",
        header: "Assigned",
        cell: ({ row }) => <span className="tabular-nums">{row.original.assigned}</span>,
      },
      {
        id: "completed",
        accessorKey: "completed",
        header: "Finished",
        cell: ({ row }) => <span className="tabular-nums">{row.original.completed}</span>,
      },
    ],
    [],
  );

  const active = report === "courses" ? courses : people;
  /*
   * The API builds the file and refuses it without `report:export` or with the
   * organisation's export switched off (DECISIONS 316). The button follows the
   * same two rules, so nobody is offered a download that would be refused.
   */
  const session = useSession();
  const features = useTenant().data?.features;
  const canExport =
    (features?.reportsExport ?? false) &&
    (session.data ? hasPermission(session.data, "report:export") : false);
  const exportReport = useExportReport();

  function exportCsv() {
    exportReport.mutate(
      { report: report === "courses" ? "course-completion" : "learner-progress", range },
      { onSuccess: ({ fileName, data }) => saveFile(fileName, data) },
    );
  }

  return (
    <>
      <PageHeader
        title={area === "teach" ? "Progress" : "Reports"}
        description="Completion and progress, for a period you choose."
        actions={
          canExport ? (
            <Button
              variant="outline"
              disabled={
                exportReport.isPending ||
                active.isPending ||
                (active.data ?? []).length === 0
              }
              onClick={exportCsv}
            >
              <DownloadSimple weight={ICON_WEIGHT} aria-hidden />
              {exportReport.isPending ? "Preparing…" : "Export CSV"}
            </Button>
          ) : null
        }
        below={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Which report"
              options={[
                { value: "courses", label: "By course" },
                { value: "people", label: "By person" },
              ]}
              value={report}
              onValueChange={setReport}
            />
            <SegmentedControl
              label="Over what period"
              options={RANGES}
              value={range}
              onValueChange={setRange}
            />
            {exportReport.error ? (
              <p role="alert" className="text-sm text-destructive">
                {exportReport.error.message}
              </p>
            ) : null}
          </div>
        }
      />

      {report === "courses" ? (
        <DataTable
          columns={courseColumns}
          data={courses.data ?? []}
          getRowId={(row) => row.courseId}
          density="compact"
          pageSize={25}
          searchPlaceholder="Search courses"
          loading={courses.isPending}
          {...(courses.error
            ? {
                error: {
                  message: courses.error.message,
                  retry: () => void courses.refetch(),
                },
              }
            : {})}
          emptyState={
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nothing in this period"
              body="No course had any activity in the last window. Try a longer one."
              action={
                <Button
                  onClick={() => {
                    setRange("12m");
                  }}
                >
                  Look at 12 months
                </Button>
              }
            />
          }
          noResultsState={
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nothing matches that search"
              body="Try part of a course title."
            />
          }
        />
      ) : (
        <DataTable
          columns={peopleColumns}
          data={people.data ?? []}
          getRowId={(row) => row.user.id}
          density="compact"
          pageSize={25}
          searchPlaceholder="Search people"
          loading={people.isPending}
          {...(people.error
            ? {
                error: {
                  message: people.error.message,
                  retry: () => void people.refetch(),
                },
              }
            : {})}
          emptyState={
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nobody to report on"
              body="Nobody was assigned anything in this period."
            />
          }
          noResultsState={
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nothing matches that search"
              body="Try part of a name."
            />
          }
        />
      )}
    </>
  );
}

/** Median days from enrolment to finishing, in words. DECISIONS 243. */
function formatDaysToFinish(days: number | null): string {
  if (days === null) return "—";
  if (days < 1) return "Same day";
  const whole = Math.round(days);
  return whole === 1 ? "1 day" : `${String(whole)} days`;
}
