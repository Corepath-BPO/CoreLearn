"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { EnrollmentStatus, MyLearningParams } from "@corelearn/contracts";
import { useCourseCategories, useMyLearning } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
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

import { HomeError } from "@/features/home/home-error";
import { toDate } from "@/lib/dates";

type Tab = "IN_PROGRESS" | "NOT_STARTED" | "COMPLETED";
type View = "list" | "grid";

const TABS: { value: Tab; label: string }[] = [
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "NOT_STARTED", label: "Not started" },
  { value: "COMPLETED", label: "Completed" },
];

const SORTS: { value: NonNullable<MyLearningParams["sort"]>; label: string }[] = [
  { value: "due", label: "Due date" },
  { value: "recent", label: "Recently opened" },
  { value: "shortest", label: "Shortest first" },
  { value: "title", label: "Title" },
];

const ALL_CATEGORIES = "__all__";

/**
 * My learning.
 *
 * Overdue work belongs under "In progress" as well as being overdue — it is
 * still the thing you have to finish — so the tab filters on the API status
 * and the OVERDUE rows are folded in rather than hidden behind a fourth tab
 * nobody would think to click.
 */
export function MyLearning() {
  const [tab, setTab] = useState<Tab>("IN_PROGRESS");
  const [view, setView] = useState<View>("list");
  const [category, setCategory] = useState<string>(ALL_CATEGORIES);
  const [sort, setSort] = useState<NonNullable<MyLearningParams["sort"]>>("due");

  const categories = useCourseCategories();
  // Everything for the tab in one request; the tab split is small enough that
  // three filtered requests would cost more than one unfiltered one.
  const learning = useMyLearning(
    useMemo(() => (category === ALL_CATEGORIES ? {} : { category }), [category]),
  );

  const items = useMemo(() => {
    const all = learning.data?.items ?? [];
    const wanted: EnrollmentStatus[] =
      tab === "IN_PROGRESS" ? ["IN_PROGRESS", "OVERDUE"] : [tab];

    const filtered = all.filter((item) => wanted.includes(item.enrollment.status));

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case "due":
          return (a.enrollment.dueAt ?? "9999").localeCompare(
            b.enrollment.dueAt ?? "9999",
          );
        case "shortest":
          return a.enrollment.minutesRemaining - b.enrollment.minutesRemaining;
        case "title":
          return a.course.title.localeCompare(b.course.title);
        case "recent":
        default:
          return b.enrollment.enrolledAt.localeCompare(a.enrollment.enrolledAt);
      }
    });
  }, [learning.data, sort, tab]);

  const counts = useMemo(() => {
    const all = learning.data?.items ?? [];
    return {
      IN_PROGRESS: all.filter(
        (i) => i.enrollment.status === "IN_PROGRESS" || i.enrollment.status === "OVERDUE",
      ).length,
      NOT_STARTED: all.filter((i) => i.enrollment.status === "NOT_STARTED").length,
      COMPLETED: all.filter((i) => i.enrollment.status === "COMPLETED").length,
    };
  }, [learning.data]);

  const filtering = category !== ALL_CATEGORIES;

  return (
    <>
      <PageHeader
        title="My learning"
        description="Everything assigned to you, and everything you started."
        below={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Filter by status"
              value={tab}
              onValueChange={setTab}
              options={TABS.map((item) => ({ ...item, count: counts[item.value] }))}
            />

            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-44" aria-label="Filter by category">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
                {(categories.data ?? []).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(value) => {
                setSort(value as NonNullable<MyLearningParams["sort"]>);
              }}
            >
              <SelectTrigger className="w-40" aria-label="Sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORTS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="ml-auto">
              <SegmentedControl
                size="sm"
                label="View"
                value={view}
                onValueChange={setView}
                options={[
                  { value: "list", label: "List" },
                  { value: "grid", label: "Grid" },
                ]}
              />
            </div>
          </div>
        }
      />

      <div className="pt-6">
        {learning.isPending ? (
          <div className="space-y-2" aria-busy>
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-20 w-full rounded-card" />
            ))}
          </div>
        ) : learning.error ? (
          <HomeError error={learning.error} onRetry={() => void learning.refetch()} />
        ) : items.length === 0 ? (
          filtering ? (
            <EmptyState
              illustration={<NoResultsIllustration />}
              title="Nothing in that category"
              body="Clear the category filter to see the rest of your learning."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setCategory(ALL_CATEGORIES);
                  }}
                >
                  Clear filter
                </Button>
              }
            />
          ) : (
            <EmptyState
              illustration={<NoCoursesIllustration />}
              title={
                tab === "COMPLETED"
                  ? "Nothing finished yet"
                  : tab === "NOT_STARTED"
                    ? "Nothing waiting to be started"
                    : "Nothing in progress"
              }
              body={
                tab === "COMPLETED"
                  ? "Courses you finish will collect here, with their certificates."
                  : "Browse the catalog to pick something up."
              }
              action={
                tab === "COMPLETED" ? undefined : (
                  <Button asChild>
                    <Link href="/catalog">Browse catalog</Link>
                  </Button>
                )
              }
            />
          )
        ) : view === "list" ? (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.enrollment.id}>
                <CourseCard
                  variant="row"
                  course={{
                    title: item.course.title,
                    category: item.course.category,
                    progressPercent: item.enrollment.progressPercent,
                    minutesRemaining: item.enrollment.minutesRemaining,
                    totalMinutes: item.course.estimatedMinutes,
                    due: toDate(item.enrollment.dueAt),
                    completed: item.enrollment.status === "COMPLETED",
                  }}
                  action={
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/courses/${item.course.slug}` as never}>
                        {item.enrollment.status === "COMPLETED"
                          ? "Review"
                          : item.enrollment.progressPercent > 0
                            ? "Resume"
                            : "Start"}
                      </Link>
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <li key={item.enrollment.id}>
                <Link
                  href={`/courses/${item.course.slug}` as never}
                  className="block h-full rounded-card"
                >
                  <CourseCard
                    className="h-full"
                    course={{
                      title: item.course.title,
                      category: item.course.category,
                      totalMinutes: item.course.estimatedMinutes,
                      progressPercent: item.enrollment.progressPercent,
                      minutesRemaining: item.enrollment.minutesRemaining,
                      due: toDate(item.enrollment.dueAt),
                      completed: item.enrollment.status === "COMPLETED",
                    }}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
