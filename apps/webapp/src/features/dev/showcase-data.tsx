"use client";

import { useState } from "react";
import { Button } from "@corelearn/ui/components/button";
import { DataTable, type DataTableColumn } from "@corelearn/ui/components/data-table";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import {
  NoCoursesIllustration,
  NoResultsIllustration,
} from "@corelearn/ui/components/illustrations";

import { Section } from "@/features/dev/section";

const NOW = new Date("2026-03-11T10:00:00Z");
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

type Learner = {
  id: string;
  name: string;
  group: string;
  progress: number;
  minutesRemaining: number;
  due: Date | null;
};

const LEARNERS: Learner[] = [
  {
    id: "u1",
    name: "Priya Raman",
    group: "Operations",
    progress: 100,
    minutesRemaining: 0,
    due: days(-6),
  },
  {
    id: "u2",
    name: "Tom Okafor",
    group: "Customer Service",
    progress: 62,
    minutesRemaining: 12,
    due: days(2),
  },
  {
    id: "u3",
    name: "Lena Fischer",
    group: "Sales",
    progress: 10,
    minutesRemaining: 40,
    due: days(-3),
  },
  {
    id: "u4",
    name: "Sam Whitfield",
    group: "New Hires",
    progress: 0,
    minutesRemaining: 45,
    due: days(9),
  },
  {
    id: "u5",
    name: "Dana Mbeki",
    group: "Leadership",
    progress: 88,
    minutesRemaining: 6,
    due: days(0),
  },
  {
    id: "u6",
    name: "Ivan Petrov",
    group: "Operations",
    progress: 45,
    minutesRemaining: 25,
    due: days(4),
  },
  {
    id: "u7",
    name: "Mei Tanaka",
    group: "Customer Service",
    progress: 73,
    minutesRemaining: 14,
    due: days(1),
  },
];

type TableState = "populated" | "loading" | "empty" | "error";

const COLUMNS: DataTableColumn<Learner>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Learner",
    cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
  },
  {
    id: "group",
    accessorKey: "group",
    header: "Group",
  },
  {
    id: "progress",
    accessorKey: "progress",
    header: "Progress",
    cell: ({ row }) => (
      <div className="w-40">
        <ProgressBar
          size="sm"
          value={row.original.progress}
          label={`${row.original.name} progress`}
          minutesRemaining={row.original.minutesRemaining}
        />
      </div>
    ),
  },
  {
    id: "due",
    accessorKey: "due",
    header: "Due",
    enableSorting: false,
    cell: ({ row }) => (
      <DueBadge
        due={row.original.due}
        now={NOW}
        completed={row.original.progress === 100}
      />
    ),
  },
];

export function ShowcaseData() {
  const [state, setState] = useState<TableState>("populated");

  return (
    <Section
      title="DataTable — all four states"
      note="Every data-driven surface has these four. 'Nothing here yet' and 'your filter matched nothing' are separate states with separate next actions, so they are separate props."
    >
      <div className="pb-4">
        <SegmentedControl
          size="sm"
          label="Table state"
          value={state}
          onValueChange={setState}
          options={[
            { value: "populated", label: "Populated" },
            { value: "loading", label: "Loading" },
            { value: "empty", label: "Empty" },
            { value: "error", label: "Error" },
          ]}
        />
      </div>

      <DataTable
        columns={COLUMNS}
        data={state === "empty" ? [] : LEARNERS}
        getRowId={(row) => row.id}
        loading={state === "loading"}
        density="compact"
        pageSize={5}
        searchPlaceholder="Search learners"
        {...(state === "error"
          ? {
              error: {
                message: "Could not load learners. The report service did not respond.",
                retry: () => undefined,
              },
            }
          : {})}
        bulkActions={(selectedIds, clear) => (
          <>
            <Button size="sm" variant="outline">
              Send reminder to {selectedIds.length}
            </Button>
            <Button size="sm" variant="ghost" onClick={clear}>
              Reset progress
            </Button>
          </>
        )}
        emptyState={
          <EmptyState
            size="sm"
            illustration={<NoCoursesIllustration size={72} />}
            title="No one is enrolled yet"
            body="Enrol a group to start tracking progress on this course."
            action={<Button size="sm">Enrol people</Button>}
          />
        }
        noResultsState={
          <EmptyState
            size="sm"
            illustration={<NoResultsIllustration size={72} />}
            title="No learners match that search"
            body="Check the spelling, or clear the search to see everyone."
          />
        }
      />
    </Section>
  );
}
