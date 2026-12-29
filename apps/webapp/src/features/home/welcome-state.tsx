"use client";

import Link from "next/link";
import { ArrowRight, PlayCircle } from "@phosphor-icons/react/dist/ssr";
import type { CourseSummary } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { formatDuration } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { courseHref } from "@/features/course/course-origin";
import { useProductName } from "@/lib/use-product-name";

/**
 * What a brand-new learner sees instead of the normal home.
 *
 * One suggested course, not a grid: someone with nothing assigned needs a
 * first step, and offering twelve is the same as offering none. The rest of
 * the catalog is one link away for anyone who wants to browse.
 */
export function WelcomeState({ recommended }: { recommended: readonly CourseSummary[] }) {
  const productName = useProductName();
  const first = recommended[0];

  if (!first) {
    return (
      <EmptyState
        illustration={<NoCoursesIllustration />}
        title="Nothing assigned yet"
        body="When someone enrols you on a course it will show up here. In the meantime there is nothing you need to do."
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl py-6">
      <div className="text-center">
        <h1 className="font-display text-4xl text-balance">Welcome to {productName}</h1>
        <p className="mx-auto mt-3 max-w-reading text-base text-pretty text-muted-foreground">
          Nothing has been assigned to you yet. Here is a good place to start — it takes
          about {formatDuration(first.estimatedMinutes)}.
        </p>
      </div>

      <div className="mt-8">
        <CourseCard
          variant="hero"
          course={{
            title: first.title,
            category: first.category,
            totalMinutes: first.estimatedMinutes,
            due: null,
          }}
          action={
            <Button size="lg" asChild>
              <Link href={courseHref(first.slug, "home")}>
                <PlayCircle weight={ICON_WEIGHT} />
                Start this course
              </Link>
            </Button>
          }
        />
      </div>

      <div className="mt-6 text-center">
        <Button variant="ghost" asChild>
          <Link href="/catalog">
            Browse everything else
            <ArrowRight weight={ICON_WEIGHT} />
          </Link>
        </Button>
      </div>
    </div>
  );
}
