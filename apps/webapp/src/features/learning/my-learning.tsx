"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  EnrolledCourse,
  EnrollmentStatus,
  MyLearningParams,
  PathDetail,
} from "@corelearn/contracts";
import {
  useCourseCategories,
  useMyCertificates,
  useMyLearning,
  usePathDetails,
  usePaths,
} from "@corelearn/api-client";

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
import { PathRingCard } from "@/features/paths/path-ring-card";
import { pathPercent } from "@/features/paths/path-progress";
import { toDate } from "@/lib/dates";
import {
  NEXT_ACTION_LABELS,
  actionOf,
  expiredCourses,
  nextHref,
} from "@/lib/learner-next";

type Tab = "IN_PROGRESS" | "NOT_STARTED" | "COMPLETED" | "EXPIRED";
type View = "list" | "grid";

const TABS: { value: Tab; label: string }[] = [
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "NOT_STARTED", label: "Not started" },
  { value: "COMPLETED", label: "Completed" },
  { value: "EXPIRED", label: "Expired" },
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
 *
 * Expired is a finished course whose certificate has run out: it is no longer
 * under Completed, because it has to be taken again.
 *
 * Paths sit under the courses, each under the tab its percentage puts it in,
 * but only paths with a course this person is on: My learning is what is
 * theirs, and the Paths page is where every path is. They have no category,
 * so a category filter hides them. DECISIONS 275.
 */
function RowAction({ item, renew }: { item: EnrolledCourse; renew: boolean }) {
  const action = renew ? "RENEW" : actionOf(item);
  const label = action === "REVIEW" ? "Review" : NEXT_ACTION_LABELS[action];
  const href = nextHref(item, action, "learning");
  return (
    <Button size="sm" variant="outline" asChild>
      <Link href={href} aria-label={`${label}: ${item.course.title}`}>
        {label}
      </Link>
    </Button>
  );
}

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

  const certificates = useMyCertificates();
  const expired = useMemo(
    () => expiredCourses(certificates.data ?? [], new Date()),
    [certificates.data],
  );

  const items = useMemo(() => {
    const all = learning.data?.items ?? [];
    const wanted: EnrollmentStatus[] =
      tab === "IN_PROGRESS"
        ? ["IN_PROGRESS", "OVERDUE"]
        : tab === "EXPIRED"
          ? ["COMPLETED"]
          : [tab];

    const filtered = all.filter(
      (item) =>
        wanted.includes(item.enrollment.status) &&
        (tab === "EXPIRED"
          ? expired.has(item.course.id)
          : tab !== "COMPLETED" || !expired.has(item.course.id)),
    );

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
  }, [expired, learning.data, sort, tab]);

  const counts = useMemo(() => {
    const all = learning.data?.items ?? [];
    return {
      IN_PROGRESS: all.filter(
        (i) => i.enrollment.status === "IN_PROGRESS" || i.enrollment.status === "OVERDUE",
      ).length,
      NOT_STARTED: all.filter((i) => i.enrollment.status === "NOT_STARTED").length,
      COMPLETED: all.filter(
        (i) => i.enrollment.status === "COMPLETED" && !expired.has(i.course.id),
      ).length,
      EXPIRED: all.filter(
        (i) => i.enrollment.status === "COMPLETED" && expired.has(i.course.id),
      ).length,
    };
  }, [expired, learning.data]);

  const filtering = category !== ALL_CATEGORIES;

  const paths = usePaths();
  const pathDetails = usePathDetails((paths.data ?? []).map((path) => path.slug));
  const mine = new Set((learning.data?.items ?? []).map((item) => item.course.id));
  const shownPaths =
    filtering || tab === "EXPIRED"
      ? []
      : pathDetails
          .map((query) => query.data)
          .filter((path): path is PathDetail => path !== undefined)
          .filter((path) => path.steps.some((step) => mine.has(step.course.id)))
          .map((path) => ({ path, percent: pathPercent(path) }))
          .filter(({ percent }) =>
            tab === "COMPLETED"
              ? percent === 100
              : tab === "NOT_STARTED"
                ? percent === 0
                : percent > 0 && percent < 100,
          )
          .sort((a, b) => b.percent - a.percent)
          .map(({ path }) => path);

  return (
    <>
      <PageHeader
        title="My learning"
        description="Everything assigned to you, and everything you started."
        below={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Filter by status"
              // Four do not fit across a phone.
              className="flex-wrap"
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

      <div className="flex flex-col gap-10 pt-6">
        <section aria-labelledby={shownPaths.length > 0 ? "courses-heading" : undefined}>
          {shownPaths.length > 0 ? (
            <h2 id="courses-heading" className="pb-4 font-display text-2xl font-semibold">
              Courses
            </h2>
          ) : null}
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
                  tab === "EXPIRED"
                    ? "No expired certificates"
                    : tab === "COMPLETED"
                      ? "Nothing finished yet"
                      : tab === "NOT_STARTED"
                        ? "Nothing waiting to be started"
                        : "Nothing in progress"
                }
                body={
                  tab === "EXPIRED"
                    ? "When a certificate runs out, its course shows here. To earn it again, ask your administrator to reopen the course."
                    : tab === "COMPLETED"
                      ? "Courses you finish will collect here, with their certificates."
                      : "Browse the catalog to pick something up."
                }
                action={
                  tab === "COMPLETED" || tab === "EXPIRED" ? undefined : (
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
                      completed: tab === "COMPLETED",
                    }}
                    action={<RowAction item={item} renew={tab === "EXPIRED"} />}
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
                        completed: tab === "COMPLETED",
                      }}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {shownPaths.length > 0 ? (
          <section aria-labelledby="paths-heading">
            <h2 id="paths-heading" className="pb-4 font-display text-2xl font-semibold">
              Learning paths
            </h2>
            <ul className="grid gap-4 lg:grid-cols-2">
              {shownPaths.map((path) => (
                <li key={path.id}>
                  <PathRingCard path={path} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
