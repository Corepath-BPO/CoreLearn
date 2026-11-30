"use client";

import { useMemo, useState } from "react";
import { CheckCircle, Plus, UsersThree } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourses,
  useCreateEnrollments,
  useEnrolPreview,
  useEnrollments,
  useGroups,
  usePaths,
  useUsers,
} from "@corelearn/api-client";
import {
  EnrollmentStatusSchema,
  toId,
  type EnrolRequest,
  type Enrollment,
  type EnrollmentStatus,
} from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { DataTable, type DataTableColumn } from "@corelearn/ui/components/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import {
  NoCoursesIllustration,
  NoResultsIllustration,
} from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatQuantity, formatShortDate } from "@corelearn/ui/lib/format";

import { useFilterParam } from "@/lib/use-filter-param";

const ALL = "__all__";

/** An enrolment with the names it points at, as the table shows them. */
type EnrollmentRow = Enrollment & { learnerName: string; courseTitle: string };

const STATUS_LABEL: Record<EnrollmentStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  OVERDUE: "Overdue",
};

/** A scrollable box of checkboxes — the same shape for people, courses and groups. */
function PickerList({
  label,
  options,
  selected,
  onToggle,
  empty = "Nothing to pick from.",
}: {
  label: string;
  options: readonly { id: string; label: string; note?: string }[];
  selected: readonly string[];
  onToggle: (id: string, on: boolean) => void;
  /** What an empty list says: why there is nothing, if there is a reason. */
  empty?: string;
}) {
  return (
    // min-w-0: a fieldset is otherwise as wide as its longest line, so a long
    // path name pushed the box past the dialog instead of being cut short.
    <fieldset className="min-w-0">
      <legend className="pb-2 text-sm font-medium">{label}</legend>
      <div className="max-h-48 space-y-2 overflow-y-auto rounded-card border border-border p-3">
        {options.length === 0 ? (
          <p className="px-2 py-4 text-center text-sm text-pretty text-muted-foreground">
            {empty}
          </p>
        ) : (
          options.map((option) => (
            <label key={option.id} className="flex items-center gap-3">
              <Checkbox
                checked={selected.includes(option.id)}
                onCheckedChange={(checked) => {
                  onToggle(option.id, checked === true);
                }}
              />
              <span className="min-w-0 flex-1 truncate text-sm">{option.label}</span>
              {option.note ? (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {option.note}
                </span>
              ) : null}
            </label>
          ))
        )}
      </div>
    </fieldset>
  );
}

/**
 * The enrolment wizard.
 *
 * Who, then what, then a review that says exactly what will happen — including
 * how many of the chosen people are already on the chosen courses and will be
 * skipped. The count comes from the same `preview` call the create uses, so
 * the number on the review step is the number that happens.
 */
export function EnrolDialog({
  open,
  onOpenChange,
  initialUserIds = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ticked already — from the users list's bulk "Enrol on…". DECISIONS 217. */
  initialUserIds?: readonly string[];
}) {
  const users = useUsers({ limit: 100 });
  const groups = useGroups();
  const courses = useAdminCourses({ limit: 100 });
  const paths = usePaths();
  const createEnrollments = useCreateEnrollments();

  const [userIds, setUserIds] = useState<string[]>([...initialUserIds]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [pathIds, setPathIds] = useState<string[]>([]);

  const request: EnrolRequest = {
    userIds: userIds.map(toId),
    groupIds: groupIds.map(toId),
    courseIds: courseIds.map(toId),
    pathIds: pathIds.map(toId),
    dueAt: null,
  };

  const hasWho = userIds.length + groupIds.length > 0;
  const hasWhat = courseIds.length + pathIds.length > 0;
  const preview = useEnrolPreview(request, open && hasWho && hasWhat);

  function toggle(
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    id: string,
    on: boolean,
  ) {
    setter((current) =>
      on ? [...current, id] : current.filter((value) => value !== id),
    );
  }

  function reset() {
    setUserIds([]);
    setGroupIds([]);
    setCourseIds([]);
    setPathIds([]);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Enrol people</DialogTitle>
          <DialogDescription>
            Pick who, pick what, and check the numbers before you commit.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 sm:grid-cols-2">
          <PickerList
            label="People"
            selected={userIds}
            options={(users.data?.items ?? [])
              .filter((person) => person.status !== "DEACTIVATED")
              .map((person) => ({
                id: person.id,
                label: `${person.firstName} ${person.lastName}`,
                note: person.role === "LEARNER" ? undefined : person.role.toLowerCase(),
              }))}
            onToggle={(id, on) => {
              toggle(setUserIds, id, on);
            }}
          />

          <PickerList
            label="Groups"
            selected={groupIds}
            options={(groups.data ?? []).map((group) => ({
              id: group.id,
              label: group.name,
              note: formatQuantity(group.memberIds.length, "person", "people"),
            }))}
            onToggle={(id, on) => {
              toggle(setGroupIds, id, on);
            }}
          />

          <PickerList
            label="Courses"
            selected={courseIds}
            // Published only: the API refuses a draft, and listing one invited it.
            options={(courses.data?.items ?? [])
              .filter((course) => course.status === "PUBLISHED")
              .map((course) => ({ id: course.id, label: course.title }))}
            empty="No published courses yet. A course can be assigned once it is published."
            onToggle={(id, on) => {
              toggle(setCourseIds, id, on);
            }}
          />

          <PickerList
            label="Paths"
            selected={pathIds}
            options={(paths.data ?? []).map((path) => ({
              id: path.id,
              label: path.title,
              note: formatQuantity(path.courseIds.length, "course"),
            }))}
            onToggle={(id, on) => {
              toggle(setPathIds, id, on);
            }}
          />
        </div>

        <div className="rounded-card border border-border bg-muted p-4">
          {!hasWho || !hasWhat ? (
            <p className="text-sm text-muted-foreground">
              {!hasWho
                ? "Pick at least one person or group."
                : "Pick at least one course or path."}
            </p>
          ) : preview.isPending ? (
            <p className="text-sm text-muted-foreground">Working out the numbers…</p>
          ) : preview.data ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium">
                {preview.data.newEnrollmentCount === 0
                  ? "Nothing to do — everyone is already on all of this."
                  : `${String(preview.data.newEnrollmentCount)} new ${
                      preview.data.newEnrollmentCount === 1 ? "enrolment" : "enrolments"
                    }`}
              </p>
              <p className="text-muted-foreground">
                {preview.data.learnerCount}{" "}
                {preview.data.learnerCount === 1 ? "person" : "people"} ·{" "}
                {preview.data.courseCount + preview.data.pathCount} selected
                {preview.data.alreadyEnrolledCount > 0
                  ? ` · ${String(preview.data.alreadyEnrolledCount)} already enrolled and skipped`
                  : ""}
              </p>
            </div>
          ) : null}
        </div>

        {createEnrollments.error ? (
          <p role="alert" className="text-sm text-destructive">
            {createEnrollments.error.message}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={
              !hasWho ||
              !hasWhat ||
              (preview.data?.newEnrollmentCount ?? 0) === 0 ||
              createEnrollments.isPending
            }
            onClick={() => {
              createEnrollments.mutate(request, {
                onSuccess: () => {
                  onOpenChange(false);
                  reset();
                },
              });
            }}
          >
            {createEnrollments.isPending
              ? "Enrolling…"
              : preview.data
                ? `Enrol ${String(preview.data.newEnrollmentCount)}`
                : "Enrol"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Every enrolment in the organisation.
 *
 * Filterable by status, from the address, because that is what the
 * dashboard's "enrolments overdue → See who" has always linked to — the link
 * carried `?status=OVERDUE` to a screen that had no status filter, so it opened
 * everybody.
 */
export function AdminEnrollments() {
  const [status, setStatus] = useFilterParam(
    "status",
    EnrollmentStatusSchema.options,
    ALL,
  );
  const enrollments = useEnrollments({
    ...(status === ALL ? {} : { status: status as EnrollmentStatus }),
    limit: 100,
  });
  const users = useUsers({ limit: 100 });
  const courses = useAdminCourses({ limit: 100 });
  const [enrolling, setEnrolling] = useState(false);

  // Keyed on plain strings: the map is a display lookup, and threading the
  // branded Id through it buys nothing a name lookup can get wrong.
  const nameOf = useMemo(() => {
    const map = new Map<string, string>(
      (users.data?.items ?? []).map((user) => [
        user.id,
        `${user.firstName} ${user.lastName}`,
      ]),
    );
    return (id: string) => map.get(id) ?? "Unknown";
  }, [users.data]);

  const courseOf = useMemo(() => {
    const map = new Map<string, string>(
      (courses.data?.items ?? []).map((course) => [course.id, course.title]),
    );
    return (id: string) => map.get(id) ?? "Unknown course";
  }, [courses.data]);

  // The names go into the rows themselves, and the rows are rebuilt whenever a
  // lookup changes. The table caches every row's column values until its data
  // changes, so a name looked up before its list had arrived used to stick:
  // when the enrolments came back before the courses, every row read "Unknown
  // course" for good — and sorting and search used the stale value too.
  const rows = useMemo<EnrollmentRow[]>(
    () =>
      (enrollments.data?.items ?? []).map((enrollment) => ({
        ...enrollment,
        learnerName: nameOf(enrollment.userId),
        courseTitle: courseOf(enrollment.courseId),
      })),
    [enrollments.data, nameOf, courseOf],
  );

  const columns = useMemo<DataTableColumn<EnrollmentRow>[]>(
    () => [
      {
        id: "learner",
        accessorKey: "learnerName",
        header: "Person",
        cell: ({ row }) => (
          <span className="font-medium">{row.original.learnerName}</span>
        ),
      },
      {
        id: "course",
        accessorKey: "courseTitle",
        header: "Course",
      },
      {
        id: "status",
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === "COMPLETED"
                ? "default"
                : row.original.status === "OVERDUE"
                  ? "destructive"
                  : "secondary"
            }
          >
            {STATUS_LABEL[row.original.status].toLowerCase()}
          </Badge>
        ),
      },
      {
        id: "progressPercent",
        accessorKey: "progressPercent",
        header: "Progress",
        cell: ({ row }) => (
          <div className="w-32">
            <ProgressBar
              size="sm"
              value={row.original.progressPercent}
              label={`${row.original.learnerName} on ${row.original.courseTitle}`}
            />
          </div>
        ),
      },
      {
        id: "source",
        accessorKey: "source",
        header: "How",
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.source.toLowerCase()}
          </span>
        ),
      },
      {
        id: "dueAt",
        accessorKey: "dueAt",
        header: "Due",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {row.original.dueAt === null
              ? "—"
              : formatShortDate(new Date(row.original.dueAt))}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Enrolments"
        description="Who is on what, and how it got there."
        actions={
          <Button
            onClick={() => {
              setEnrolling(true);
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            Enrol people
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        density="compact"
        pageSize={25}
        searchPlaceholder="Search by person or course"
        loading={enrollments.isPending || users.isPending || courses.isPending}
        {...(enrollments.error
          ? {
              error: {
                message: enrollments.error.message,
                retry: () => void enrollments.refetch(),
              },
            }
          : {})}
        toolbar={
          <>
            <Label htmlFor="enrollment-status" className="sr-only">
              Status
            </Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="enrollment-status" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any status</SelectItem>
                {EnrollmentStatusSchema.options.map((option) => (
                  <SelectItem key={option} value={option}>
                    {STATUS_LABEL[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        emptyState={
          status === ALL ? (
            <EmptyState
              size="sm"
              illustration={<NoCoursesIllustration size={72} />}
              title="Nobody is enrolled on anything"
              body="Assign a course to a group or to individual people and it will show up here."
              action={
                <Button
                  onClick={() => {
                    setEnrolling(true);
                  }}
                >
                  <UsersThree weight={ICON_WEIGHT} aria-hidden />
                  Enrol people
                </Button>
              }
            />
          ) : (
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title={`No enrolments are ${STATUS_LABEL[status as EnrollmentStatus].toLowerCase()}`}
              body="Which is usually good news."
              action={
                <Button
                  onClick={() => {
                    setStatus(ALL);
                  }}
                >
                  Show every enrolment
                </Button>
              }
            />
          )
        }
        noResultsState={
          <EmptyState
            size="sm"
            illustration={<CheckCircle size={72} weight={ICON_WEIGHT} />}
            title="Nothing matches that search"
            body="Try part of a person's name, or part of a course title."
          />
        }
      />

      <EnrolDialog open={enrolling} onOpenChange={setEnrolling} />
    </>
  );
}
