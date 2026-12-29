"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { MagnifyingGlass, SealCheck, X } from "@phosphor-icons/react/dist/ssr";
import {
  useCatalog,
  useCatalogLevels,
  useCourseCategories,
  useSelfEnrol,
  useTenant,
} from "@corelearn/api-client";
import type { CatalogParams, CourseSummary } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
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
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { courseHref } from "@/features/course/course-origin";
import { HomeError } from "@/features/home/home-error";
import { compareLevels } from "@/lib/course-labels";

const ALL = "__all__";

const DURATIONS: { value: NonNullable<CatalogParams["duration"]>; label: string }[] = [
  { value: "under-15", label: "Under 15 min" },
  { value: "15-45", label: "15 to 45 min" },
  { value: "45-plus", label: "45 min or more" },
];

function CatalogSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
      {[0, 1, 2, 3, 4, 5].map((card) => (
        <div key={card} className="space-y-3">
          <Skeleton className="aspect-video w-full rounded-card" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/**
 * One catalog tile.
 *
 * The enrol mutation lives per tile so its pending and error states belong to
 * the course you pressed, not to the page. Adding a course succeeds into a
 * link rather than a toast — the useful next move after adding something is
 * opening it.
 *
 * No button at all unless the organisation lets people join directly: the
 * API refuses the press otherwise, and a button that only ever fails is worse
 * than none. Until the setting is known there is no button either, rather
 * than one that might vanish under the pointer.
 */
function CatalogTile({ course, canJoin }: { course: CourseSummary; canJoin: boolean }) {
  const enrol = useSelfEnrol();

  return (
    <li className="flex flex-col gap-3">
      <CourseCard
        variant="grid"
        course={{
          title: course.title,
          category: course.category,
          level: course.level,
          ...(course.coverImageUrl === null
            ? {}
            : { coverImageUrl: course.coverImageUrl }),
          totalMinutes: course.estimatedMinutes,
        }}
        action={
          !canJoin ? undefined : enrol.isSuccess ? (
            <Button size="sm" asChild>
              <Link href={courseHref(course.slug, "catalog")}>Open it</Link>
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={enrol.isPending}
              onClick={() => {
                enrol.mutate(course.id);
              }}
            >
              {enrol.isPending ? "Adding…" : "Add to my learning"}
            </Button>
          )
        }
      />

      {enrol.error ? (
        <p role="alert" className="text-sm text-destructive">
          {enrol.error.message}
        </p>
      ) : null}

      <p className="text-sm text-pretty text-muted-foreground">{course.summary}</p>

      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-sm text-muted-foreground">
        <span>
          {course.unitCount} {course.unitCount === 1 ? "lesson" : "lessons"}
        </span>
        {course.certificateTemplateId !== null ? (
          <Badge variant="outline">
            <SealCheck weight={ICON_WEIGHT} aria-hidden />
            Certificate
          </Badge>
        ) : null}
        <Link
          href={courseHref(course.slug, "catalog")}
          className="ml-auto font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Details
        </Link>
      </div>
    </li>
  );
}

/**
 * The catalog.
 *
 * Search is deferred rather than debounced: the mock answers in milliseconds,
 * so a debounce would only add lag, and `useDeferredValue` keeps the input
 * responsive while the list catches up. The filters are query params rather
 * than client-side filtering, because the real API will page and the screen
 * should not need rewriting when it does.
 */
export function Catalog() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [duration, setDuration] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [certificateOnly, setCertificateOnly] = useState(false);

  const deferredSearch = useDeferredValue(search);
  const params: CatalogParams = {
    ...(deferredSearch.trim() ? { search: deferredSearch.trim() } : {}),
    ...(category === ALL ? {} : { category }),
    ...(duration === ALL
      ? {}
      : { duration: duration as NonNullable<CatalogParams["duration"]> }),
    ...(level === ALL ? {} : { level }),
    ...(certificateOnly ? { hasCertificate: true } : {}),
  };

  const catalog = useCatalog(params);
  // Off means the organisation enrols people itself (COR-29 F06).
  const selfEnrolment = useTenant().data?.settings.selfEnrolmentEnabled;
  const categories = useCourseCategories();
  // Only the levels the catalogue's courses use, the suggested ones in their
  // order: picking one never finds nothing. DECISIONS 277.
  const levels = [...(useCatalogLevels().data ?? [])].sort(compareLevels);

  const filtered =
    category !== ALL ||
    duration !== ALL ||
    level !== ALL ||
    certificateOnly ||
    search.trim().length > 0;

  function clearFilters() {
    setSearch("");
    setCategory(ALL);
    setDuration(ALL);
    setLevel(ALL);
    setCertificateOnly(false);
  }

  return (
    <>
      <PageHeader
        title="Catalog"
        description={
          selfEnrolment === false
            ? "Courses your organisation offers. Your administrator enrols people on them; ask them for one you want."
            : "Courses you can take whenever you want. Add one and it appears in My learning."
        }
        below={
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <Label htmlFor="catalog-search" className="sr-only">
                Search the catalog
              </Label>
              <div className="relative">
                <MagnifyingGlass
                  size={18}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="catalog-search"
                  type="search"
                  value={search}
                  placeholder="Search by title"
                  className="pl-9"
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="catalog-category" className="sr-only">
                Category
              </Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="catalog-category" className="w-44">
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
            </div>

            <div>
              <Label htmlFor="catalog-duration" className="sr-only">
                Length
              </Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger id="catalog-duration" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any length</SelectItem>
                  {DURATIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* A filter with nothing to pick from is left out, until some
                course in the catalogue has a level. */}
            {levels.length > 0 || level !== ALL ? (
              <div>
                <Label htmlFor="catalog-level" className="sr-only">
                  Level
                </Label>
                <Select value={level} onValueChange={setLevel}>
                  <SelectTrigger id="catalog-level" className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Any level</SelectItem>
                    {levels.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <Button
              variant={certificateOnly ? "secondary" : "outline"}
              aria-pressed={certificateOnly}
              onClick={() => {
                setCertificateOnly((on) => !on);
              }}
            >
              <SealCheck weight={certificateOnly ? "fill" : ICON_WEIGHT} aria-hidden />
              With a certificate
            </Button>

            {filtered ? (
              <Button variant="ghost" onClick={clearFilters}>
                <X weight={ICON_WEIGHT} aria-hidden />
                Clear
              </Button>
            ) : null}
          </div>
        }
      />

      {catalog.isPending ? (
        <CatalogSkeleton />
      ) : catalog.error ? (
        <HomeError
          error={catalog.error}
          onRetry={() => void catalog.refetch()}
          title="The catalog could not load"
        />
      ) : (catalog.data?.items.length ?? 0) === 0 ? (
        filtered ? (
          <EmptyState
            illustration={<NoResultsIllustration />}
            title="Nothing matches those filters"
            body="Try a shorter search, or widen the length, category and level."
            action={<Button onClick={clearFilters}>Clear the filters</Button>}
          />
        ) : (
          <EmptyState
            illustration={<NoCoursesIllustration />}
            title="The catalog is empty"
            body="Nothing has been opened up for self-enrolment yet. Your assigned courses are in My learning."
            action={
              <Button asChild>
                <Link href="/learning">Go to My learning</Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <p className="pb-4 text-sm text-muted-foreground" aria-live="polite">
            {catalog.data?.total === 1
              ? "1 course"
              : `${String(catalog.data?.total ?? 0)} courses`}
          </p>

          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(catalog.data?.items ?? []).map((course) => (
              <CatalogTile
                key={course.id}
                course={course}
                canJoin={selfEnrolment === true}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
