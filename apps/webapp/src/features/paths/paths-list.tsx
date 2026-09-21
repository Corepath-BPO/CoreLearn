"use client";

import Link from "next/link";
import { ArrowRight, Path as PathIcon, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { usePaths } from "@corelearn/api-client";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";

function PathsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy>
      {[0, 1, 2].map((card) => (
        <Skeleton key={card} className="h-36 w-full rounded-card" />
      ))}
    </div>
  );
}

/**
 * Learning paths.
 *
 * The list stays deliberately thin — a path is only worth opening for its
 * journey, so the card says what it is and how many courses, and the step
 * detail lives one click away rather than being half-shown here.
 */
export function PathsList() {
  const paths = usePaths();

  if (paths.isPending) {
    return (
      <>
        <PageHeader
          title="Paths"
          description="Courses grouped into a route worth following."
        />
        <PathsSkeleton />
      </>
    );
  }

  if (paths.error) {
    return (
      <>
        <PageHeader title="Paths" />
        <HomeError
          error={paths.error}
          onRetry={() => void paths.refetch()}
          title="Paths could not load"
        />
      </>
    );
  }

  const items = paths.data ?? [];

  return (
    <>
      <PageHeader
        title="Paths"
        description="Courses grouped into a route worth following."
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<NoCoursesIllustration />}
          title="No paths yet"
          body="A path is a run of courses taken in order. When your organisation builds one, it will be here."
          action={
            <Button asChild>
              <Link href="/catalog">Browse the catalog</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((path) => (
            <li key={path.id}>
              <Link
                href={`/paths/${path.slug}` as never}
                className="group flex h-full flex-col gap-3 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:border-input"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                  <PathIcon size={20} weight={ICON_WEIGHT} aria-hidden />
                </span>

                <h2 className="font-display text-lg group-hover:underline">
                  {path.title}
                </h2>
                <p className="text-pretty text-muted-foreground">{path.description}</p>

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">
                  <span>
                    {path.courseIds.length}{" "}
                    {path.courseIds.length === 1 ? "course" : "courses"}
                  </span>
                  {path.enforceOrder ? (
                    <Badge variant="outline">In order</Badge>
                  ) : (
                    <Badge variant="outline">Any order</Badge>
                  )}
                  {path.certificateTemplateId !== null ? (
                    <Badge variant="outline">
                      <SealCheck weight={ICON_WEIGHT} aria-hidden />
                      Certificate
                    </Badge>
                  ) : null}
                  <ArrowRight
                    size={16}
                    weight={ICON_WEIGHT}
                    aria-hidden
                    className="ml-auto text-primary-strong transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
