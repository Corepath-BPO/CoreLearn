"use client";

import Link from "next/link";
import {
  Certificate as CertificateIcon,
  Clock,
  Medal,
  Sparkle,
} from "@phosphor-icons/react/dist/ssr";
import type { CourseCompletion } from "@corelearn/contracts";
import { useLearnerHome } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Celebration } from "@corelearn/ui/components/celebration";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { CourseCompleteIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatDuration } from "@corelearn/ui/lib/format";

import { NEXT_ACTION_LABELS, nextHref } from "@/lib/learner-next";

/**
 * The moment the last unit of a course goes green.
 *
 * A dialog rather than a page: the learner is in the player and the course is
 * behind them, so this interrupts on purpose and then gets out of the way.
 * Everything earned is named in text — the confetti is decoration and is not
 * shown at all under reduced motion.
 *
 * Its second button is the next thing on the learner's To do list, not a
 * course picked for them (plan COR-5 §4, 6.1): what they have to do next is
 * what they are most likely to want. With nothing left to do there is no
 * second button.
 */
export function CourseCompleteDialog({
  completion,
  courseSlug,
  open,
  onOpenChange,
}: {
  completion: CourseCompletion;
  /** The course just finished, kept off the list while the home catches up. */
  courseSlug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // Finishing refreshes the home (`useCompleteUnit`), so this is the list after.
  const home = useLearnerHome();
  const next = home.data?.todo.find((item) => item.course.slug !== courseSlug) ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <Celebration
          active={open}
          announcement={`You finished ${completion.courseTitle}.`}
          className="text-center"
        >
          <div className="flex flex-col items-center">
            <CourseCompleteIllustration size={96} />

            <DialogTitle className="pt-4 font-display text-2xl text-balance">
              You finished {completion.courseTitle}
            </DialogTitle>
            <DialogDescription className="pt-2 text-pretty">
              Every lesson is done. Here is what it came to.
            </DialogDescription>

            <dl className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 pt-6">
              <div className="flex items-center gap-2">
                <Clock
                  size={18}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="text-muted-foreground"
                />
                <dt className="sr-only">Time spent</dt>
                <dd className="font-medium">{formatDuration(completion.minutesSpent)}</dd>
              </div>
              <div className="flex items-center gap-2">
                <dt className="sr-only">Points earned</dt>
                <dd>
                  <PointsPill points={completion.pointsEarned} />
                </dd>
              </div>
              {completion.badgeEarnedName !== null ? (
                <div className="flex items-center gap-2">
                  <Medal size={18} weight="fill" aria-hidden className="text-reward" />
                  <dt className="sr-only">Badge earned</dt>
                  <dd className="font-medium">{completion.badgeEarnedName}</dd>
                </div>
              ) : null}
            </dl>

            <div className="flex w-full flex-col gap-2 pt-7 sm:flex-row sm:flex-wrap sm:justify-center">
              {completion.certificateId !== null ? (
                <Button asChild size="lg">
                  <Link href={`/certificates/${completion.certificateId}` as never}>
                    <CertificateIcon weight={ICON_WEIGHT} aria-hidden />
                    See your certificate
                  </Link>
                </Button>
              ) : null}

              {next !== null ? (
                <Button
                  asChild
                  size="lg"
                  variant={completion.certificateId !== null ? "outline" : "default"}
                >
                  <Link href={nextHref(next, next.nextAction) as never}>
                    <Sparkle weight={ICON_WEIGHT} aria-hidden />
                    {NEXT_ACTION_LABELS[next.nextAction]} {next.course.title}
                  </Link>
                </Button>
              ) : null}

              <Button variant="ghost" size="lg" asChild>
                <Link href="/">Back to To do</Link>
              </Button>
            </div>
          </div>
        </Celebration>
      </DialogContent>
    </Dialog>
  );
}
