"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourses,
  useAllCourseCategories,
  useCreateCourse,
} from "@corelearn/api-client";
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
  CourseActionDialog,
  CourseActionsMenu,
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
 * Two fields, because a course is created to be edited — asking for a summary,
 * a visibility and a due date up front is asking someone to guess at answers
 * before they have written the thing. Everything else has a default the
 * builder can change.
 */
function NewCourseDialog({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: readonly string[];
}) {
  const router = useRouter();
  const href = useAreaHref();
  const createCourse = useCreateCourse();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");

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
              { title: title.trim(), category: category.trim(), templateId: null },
              {
                onSuccess: (course) => {
                  onOpenChange(false);
                  setTitle("");
                  router.push(href(`/courses/${course.id}`));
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
            <Label htmlFor="new-course-category">Category</Label>
            <CategoryField
              id="new-course-category"
              value={category}
              known={categories}
              onChange={setCategory}
            />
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
              {createCourse.isPending ? "Creating…" : "Create and open"}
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
  const [creating, setCreating] = useState(false);
  const [acting, setActing] = useState<{
    course: CourseSummary;
    action: CourseAction;
  } | null>(null);

  const params: CourseListParams = {
    ...(status === ALL ? {} : { status: status as CourseStatus }),
    ...(category === ALL ? {} : { category }),
    limit: 100,
  };

  const courses = useAdminCourses(params);
  // Every category in use, drafts and hidden courses included — not just the
  // catalogue's, which left a draft-only category out of the filter.
  const categories = useAllCourseCategories();
  const knownCategories = categories.data ?? [];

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

  const filtered = status !== ALL || category !== ALL;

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
          </>
        }
        emptyState={
          filtered ? (
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="No courses match those filters"
              body="Try another status or category."
              action={
                <Button
                  onClick={() => {
                    setStatus(ALL);
                    setCategory(ALL);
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
      />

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
