"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Archive, Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourses,
  useAllCourseCategories,
  useArchiveCourses,
  useCourseStagesAndLevels,
  useCreateCourse,
  useDeleteCourses,
} from "@corelearn/api-client";
import type { BulkResult } from "@corelearn/api-client";
import {
  CourseStatusSchema,
  type CourseListParams,
  type CourseStatus,
  type CourseSummary,
} from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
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
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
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
import { formatDuration, formatShortDate } from "@corelearn/ui/lib/format";

import { CategoryField } from "@/features/admin/builder/category-field";
import {
  compareLevels,
  compareStages,
  labelOrNull,
  levelOptions,
  stageOptions,
} from "@/lib/course-labels";
import { SuggestionField } from "@/features/admin/builder/suggestion-field";
import { BulkActionDialog } from "@/features/admin/bulk-action-dialog";
import {
  CourseActionDialog,
  CourseActionsMenu,
  useCourseActionRights,
  type CourseAction,
} from "@/features/admin/course-actions";
import { useArea, useAreaHref } from "@/lib/area";
import { useFilterParam } from "@/lib/use-filter-param";

const ALL = "__all__";

const STATUS_TONE: Record<CourseStatus, "default" | "secondary" | "outline"> = {
  PUBLISHED: "default",
  DRAFT: "secondary",
  ARCHIVED: "outline",
};

const STATUS_LABEL: Record<CourseStatus, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  ARCHIVED: "Archived",
};

/**
 * The new-course dialog.
 *
 * Title and category, and an optional stage and level, because a course is
 * created to be edited — asking for a summary,
 * a visibility and a due date up front is asking someone to guess at answers
 * before they have written the thing. Everything else has a default the
 * builder can change. It opens on planning the outline (DECISIONS 276).
 */
function NewCourseDialog({
  open,
  onOpenChange,
  categories,
  stages,
  levels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: readonly string[];
  /** Stages and levels this organisation already uses. DECISIONS 272. */
  stages: readonly string[];
  levels: readonly string[];
}) {
  const router = useRouter();
  const href = useAreaHref();
  const createCourse = useCreateCourse();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [stage, setStage] = useState("");
  const [level, setLevel] = useState("");

  const canSubmit = title.trim().length > 0 && category.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New course</DialogTitle>
          <DialogDescription>
            It starts as a draft. Nobody sees it until you publish.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            createCourse.mutate(
              {
                title: title.trim(),
                category: category.trim(),
                stage: labelOrNull(stage),
                level: labelOrNull(level),
                templateId: null,
              },
              {
                onSuccess: (course) => {
                  onOpenChange(false);
                  setTitle("");
                  // Straight to planning the outline. DECISIONS 276.
                  router.push(href(`/courses/${course.id}?view=outline`));
                },
              },
            );
          }}
        >
          <div>
            <Label htmlFor="new-course-title">Title</Label>
            <Input
              id="new-course-title"
              value={title}
              className="mt-2"
              placeholder="Fire Safety Refresher"
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </div>

          <div>
            <Label htmlFor="new-course-category">
              Category{" "}
              <span className="font-normal text-muted-foreground">(required)</span>
            </Label>
            <CategoryField
              id="new-course-category"
              value={category}
              known={categories}
              required
              onChange={setCategory}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="new-course-stage">Stage</Label>
              <SuggestionField
                id="new-course-stage"
                value={stage}
                options={stageOptions(stages)}
                placeholder="Optional"
                onChange={setStage}
              />
            </div>
            <div>
              <Label htmlFor="new-course-level">Level</Label>
              <SuggestionField
                id="new-course-level"
                value={level}
                options={levelOptions(levels)}
                placeholder="Optional"
                onChange={setLevel}
              />
            </div>
          </div>

          {createCourse.error ? (
            <p role="alert" className="text-sm text-destructive">
              {createCourse.error.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || createCourse.isPending}>
              {createCourse.isPending ? "Creating…" : "Create and plan the outline"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Every course in the organisation.
 *
 * Status is a filter rather than a tab strip: drafts and archived courses are
 * a minority of the list and most of the time you want all of them, which is
 * the opposite of the learner side where the tab you are on is the question.
 */
export function AdminCourses() {
  const area = useArea();
  const href = useAreaHref();
  // In the address, so the dashboard's "courses still drafts" card can link
  // straight to them.
  const [status, setStatus] = useFilterParam("status", CourseStatusSchema.options, ALL);
  const [category, setCategory] = useState(ALL);
  const [stage, setStage] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [creating, setCreating] = useState(false);
  const [acting, setActing] = useState<{
    course: CourseSummary;
    action: CourseAction;
  } | null>(null);
  // Several at once, from the rows ticked. DECISIONS 217.
  const [bulk, setBulk] = useState<{
    action: "archive" | "delete";
    ids: string[];
    clear: () => void;
  } | null>(null);
  const rights = useCourseActionRights();
  const archiveCourses = useArchiveCourses();
  const deleteCourses = useDeleteCourses();

  const params: CourseListParams = {
    ...(status === ALL ? {} : { status: status as CourseStatus }),
    ...(category === ALL ? {} : { category }),
    ...(stage === ALL ? {} : { stage }),
    ...(level === ALL ? {} : { level }),
    limit: 100,
  };

  const courses = useAdminCourses(params);
  // Every category in use, drafts and hidden courses included — not just the
  // catalogue's, which left a draft-only category out of the filter.
  const categories = useAllCourseCategories();
  const knownCategories = categories.data ?? [];
  // In journey order: "Entry" before "First 30 Days". DECISIONS 272.
  const stagesAndLevels = useCourseStagesAndLevels();
  const knownStages = useMemo(
    () => [...(stagesAndLevels.data?.stages ?? [])].sort(compareStages),
    [stagesAndLevels.data],
  );
  const knownLevels = useMemo(
    () => [...(stagesAndLevels.data?.levels ?? [])].sort(compareLevels),
    [stagesAndLevels.data],
  );

  const columns = useMemo<DataTableColumn<CourseSummary>[]>(
    () => [
      {
        id: "title",
        accessorKey: "title",
        header: "Course",
        cell: ({ row }) => (
          <Link
            href={href(`/courses/${row.original.id}`)}
            className="font-medium underline-offset-4 hover:underline"
          >
            {row.original.title}
          </Link>
        ),
      },
      {
        id: "status",
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={STATUS_TONE[row.original.status]}>
            {STATUS_LABEL[row.original.status]}
          </Badge>
        ),
      },
      { id: "category", accessorKey: "category", header: "Category" },
      {
        // Undefined rather than null, so a course without one sorts last
        // whichever way the column is sorted. DECISIONS 272.
        id: "stage",
        accessorFn: (row) => row.stage ?? undefined,
        header: "Stage",
        sortUndefined: "last",
        sortFn: (a, b, columnId) =>
          compareStages(a.getValue<string>(columnId), b.getValue<string>(columnId)),
        cell: ({ row }) => <NotSet value={row.original.stage} />,
      },
      {
        id: "level",
        accessorFn: (row) => row.level ?? undefined,
        header: "Level",
        sortUndefined: "last",
        sortFn: (a, b, columnId) =>
          compareLevels(a.getValue<string>(columnId), b.getValue<string>(columnId)),
        cell: ({ row }) => <NotSet value={row.original.level} />,
      },
      {
        id: "unitCount",
        accessorKey: "unitCount",
        header: "Lessons",
        cell: ({ row }) => <span className="tabular-nums">{row.original.unitCount}</span>,
      },
      {
        id: "estimatedMinutes",
        accessorKey: "estimatedMinutes",
        header: "Length",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {formatDuration(row.original.estimatedMinutes)}
          </span>
        ),
      },
      {
        id: "updatedAt",
        accessorKey: "updatedAt",
        header: "Updated",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {formatShortDate(new Date(row.original.updatedAt))}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end">
            <CourseActionsMenu
              course={row.original}
              onChoose={(action) => {
                setActing({ course: row.original, action });
              }}
            />
          </div>
        ),
      },
    ],
    [href],
  );

  const filtered = status !== ALL || category !== ALL || stage !== ALL || level !== ALL;

  return (
    <>
      <PageHeader
        title={area === "teach" ? "My courses" : "Courses"}
        description={
          area === "teach"
            ? "The courses you teach, published or not."
            : "Everything your organisation has built, published or not."
        }
        actions={
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            New course
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={courses.data?.items ?? []}
        getRowId={(row) => row.id}
        getRowLabel={(row) => row.title}
        {...(rights.archive || rights.delete
          ? {
              bulkActions: (ids: string[], clear: () => void) => (
                <>
                  {rights.archive ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBulk({ action: "archive", ids, clear });
                      }}
                    >
                      <Archive weight={ICON_WEIGHT} aria-hidden />
                      Archive
                    </Button>
                  ) : null}
                  {rights.delete ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        setBulk({ action: "delete", ids, clear });
                      }}
                    >
                      <Trash weight={ICON_WEIGHT} aria-hidden />
                      Delete
                    </Button>
                  ) : null}
                </>
              ),
            }
          : {})}
        density="compact"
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
        toolbar={
          <>
            <Label htmlFor="course-status" className="sr-only">
              Status
            </Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="course-status" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any status</SelectItem>
                <SelectItem value="PUBLISHED">Published</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="ARCHIVED">Archived</SelectItem>
              </SelectContent>
            </Select>

            <Label htmlFor="course-category" className="sr-only">
              Category
            </Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="course-category" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All categories</SelectItem>
                {(categories.data ?? []).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Label htmlFor="course-stage" className="sr-only">
              Stage
            </Label>
            <Select value={stage} onValueChange={setStage}>
              <SelectTrigger id="course-stage" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All stages</SelectItem>
                {knownStages.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Label htmlFor="course-level" className="sr-only">
              Level
            </Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger id="course-level" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All levels</SelectItem>
                {knownLevels.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        emptyState={
          filtered ? (
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="No courses match those filters"
              body="Try another status, category, stage or level."
              action={
                <Button
                  onClick={() => {
                    setStatus(ALL);
                    setCategory(ALL);
                    setStage(ALL);
                    setLevel(ALL);
                  }}
                >
                  Clear the filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              size="sm"
              illustration={<NoCoursesIllustration size={72} />}
              title="No courses yet"
              body="Build the first one. It stays a draft until you publish it."
              action={
                <Button
                  onClick={() => {
                    setCreating(true);
                  }}
                >
                  <Plus weight={ICON_WEIGHT} aria-hidden />
                  New course
                </Button>
              }
            />
          )
        }
        noResultsState={
          <EmptyState
            size="sm"
            illustration={<NoResultsIllustration size={72} />}
            title="Nothing matches that search"
            body="Try fewer words, or part of the title."
          />
        }
      />

      <NewCourseDialog
        open={creating}
        onOpenChange={setCreating}
        categories={knownCategories}
        stages={knownStages}
        levels={knownLevels}
      />

      {bulk ? (
        <CourseBulkDialog
          bulk={bulk}
          courses={courses.data?.items ?? []}
          archive={(ids) => archiveCourses.mutateAsync(ids)}
          remove={(ids) => deleteCourses.mutateAsync(ids)}
          onClose={() => {
            setBulk(null);
          }}
        />
      ) : null}

      <CourseActionDialog
        course={acting?.course ?? null}
        action={acting?.action ?? null}
        onClose={() => {
          setActing(null);
        }}
      />
    </>
  );
}

/** A stage or level, or a dash that a screen reader hears as "Not set". */
function NotSet({ value }: { value: string | null }) {
  if (value !== null) return <>{value}</>;
  return (
    <span className="text-muted-foreground">
      <span aria-hidden>—</span>
      <span className="sr-only">Not set</span>
    </span>
  );
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${String(count)} ${many}`;
}

/**
 * Archive or delete the ticked courses. Archiving takes only the published
 * ones — a draft is already out of the catalogue — and deleting leaves any
 * course people are on, which the summary names. DECISIONS 217.
 */
function CourseBulkDialog({
  bulk,
  courses,
  archive,
  remove,
  onClose,
}: {
  bulk: { action: "archive" | "delete"; ids: string[]; clear: () => void };
  courses: readonly CourseSummary[];
  archive: (ids: string[]) => Promise<BulkResult>;
  remove: (ids: string[]) => Promise<BulkResult>;
  onClose: () => void;
}) {
  const names = new Map(courses.map((course) => [course.id as string, course.title]));
  const chosen = courses.filter((course) => bulk.ids.includes(course.id));

  if (bulk.action === "archive") {
    const published = chosen.filter((course) => course.status === "PUBLISHED");
    const others = chosen.length - published.length;
    return (
      <BulkActionDialog
        open
        title={`Archive ${plural(published.length, "course", "courses")}?`}
        body={[
          published.length === 0
            ? "None of these is published, so there is nothing to archive."
            : "They leave the catalogue and nobody new can be enrolled. Everyone already on them keeps their place and their record.",
          others > 0
            ? `${plural(others, "course that is not published is", "courses that are not published are")} left as it is.`
            : "",
        ]
          .filter((sentence) => sentence.length > 0)
          .join(" ")}
        confirmLabel="Archive"
        pendingLabel="Archiving…"
        doneVerb="Archived"
        names={names}
        run={async () => {
          const result = await archive(published.map((course) => course.id));
          bulk.clear();
          return result;
        }}
        onClose={onClose}
      />
    );
  }

  return (
    <BulkActionDialog
      open
      tone="destructive"
      title={`Delete ${plural(chosen.length, "course", "courses")}?`}
      body="Their lessons, quizzes and assignments go with them. Any course people have been enrolled on is left as it is — archive those instead. This cannot be undone."
      confirmLabel="Delete"
      pendingLabel="Deleting…"
      doneVerb="Deleted"
      names={names}
      run={async () => {
        const result = await remove(chosen.map((course) => course.id));
        bulk.clear();
        return result;
      }}
      onClose={onClose}
    />
  );
}
