import {
  ArrowRight,
  ClipboardText,
  UsersThree,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";

import { ActionCard } from "@corelearn/ui/components/action-card";
import { AvatarGroup } from "@corelearn/ui/components/avatar-group";
import { Button } from "@corelearn/ui/components/button";
import { CourseCard } from "@corelearn/ui/components/course-card";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import {
  AllCaughtUpIllustration,
  CertificateIllustration,
  CourseCompleteIllustration,
  ErrorIllustration,
  NoCoursesIllustration,
  NoNotesIllustration,
  NoResultsIllustration,
} from "@corelearn/ui/components/illustrations";

import { Section } from "@/features/dev/section";
import { Specimen, SpecimenGrid } from "@/features/dev/specimen";

const NOW = new Date("2026-03-11T10:00:00Z");
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

const TEAM = [
  { name: "Priya Raman" },
  { name: "Tom Okafor" },
  { name: "Lena Fischer" },
  { name: "Sam Whitfield" },
  { name: "Dana Mbeki" },
  { name: "Ivan Petrov" },
];

const ILLUSTRATIONS = [
  { Component: NoCoursesIllustration, name: "NoCourses" },
  { Component: NoResultsIllustration, name: "NoResults" },
  { Component: AllCaughtUpIllustration, name: "AllCaughtUp" },
  { Component: NoNotesIllustration, name: "NoNotes" },
  { Component: CertificateIllustration, name: "Certificate" },
  { Component: CourseCompleteIllustration, name: "CourseComplete" },
  { Component: ErrorIllustration, name: "Error" },
];

export function ShowcaseContent() {
  return (
    <>
      <Section
        title="Course card — hero"
        note="The one loud card on learner home. It names the exact next lesson and how long it takes, so 'what should I do next' has a one-tap answer."
      >
        <CourseCard
          variant="hero"
          now={NOW}
          course={{
            title: "Workplace Safety Essentials",
            category: "Compliance",
            progressPercent: 62,
            minutesRemaining: 12,
            nextUnitTitle: "Spotting hazards on your shift",
            due: days(2),
          }}
          action={<Button size="lg">Continue lesson</Button>}
        />
      </Section>

      <Section
        title="Course card — grid and row"
        note="Same data, three densities. The grid tile is the catalog; the row is My learning and the admin pickers."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CourseCard
            now={NOW}
            course={{
              title: "New Hire Onboarding",
              category: "Onboarding",
              totalMinutes: 75,
              progressPercent: 40,
              minutesRemaining: 45,
              due: days(5),
            }}
          />
          <CourseCard
            now={NOW}
            course={{
              title: "Handling Difficult Conversations",
              category: "Customer Service",
              totalMinutes: 50,
              due: null,
            }}
          />
          <CourseCard
            now={NOW}
            course={{
              title: "Data Privacy Basics",
              category: "Compliance",
              totalMinutes: 30,
              progressPercent: 100,
              minutesRemaining: 0,
              completed: true,
              due: days(-6),
            }}
          />
        </div>

        <div className="mt-6 space-y-2">
          <CourseCard
            variant="row"
            now={NOW}
            course={{
              title: "Leading Your First Team",
              category: "Leadership",
              minutesRemaining: 28,
              due: days(-2),
            }}
            action={<Button size="sm">Resume</Button>}
          />
          <CourseCard
            variant="row"
            now={NOW}
            course={{
              title: "Spreadsheets for Everyday Work",
              category: "Software Skills",
              totalMinutes: 60,
              due: days(20),
            }}
            action={
              <Button size="sm" variant="outline">
                Start
              </Button>
            }
          />
        </div>
      </Section>

      <Section
        title="Action cards"
        note="A count with no action is just a number. Every card names the thing to do about it."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ActionCard
            tone="urgent"
            icon={WarningCircle}
            count={12}
            label="learners overdue on Workplace Safety"
            action={<Button size="sm">Send reminders</Button>}
          />
          <ActionCard
            tone="attention"
            icon={ClipboardText}
            count={5}
            label="submissions waiting to be graded"
            action={
              <Button size="sm" variant="outline">
                Grade now
              </Button>
            }
          />
          <ActionCard
            icon={UsersThree}
            count={3}
            label="draft courses not yet published"
            action={
              <Button size="sm" variant="ghost">
                Review drafts
                <ArrowRight />
              </Button>
            }
          />
        </div>
      </Section>

      <Section
        title="Page header and avatars"
        note="No all-caps eyebrow above the heading — context goes in a real breadcrumb."
      >
        <div className="space-y-6">
          <PageHeader
            title="Customer Service"
            description="14 people enrolled · 3 courses · average completion 78%"
            above={
              <nav className="text-sm text-muted-foreground">
                <a
                  className="text-primary-strong underline-offset-4 hover:underline"
                  href="#groups"
                >
                  Groups
                </a>
                <span className="px-1.5">/</span>
                Customer Service
              </nav>
            }
            actions={
              <>
                <Button variant="outline" size="sm">
                  Export
                </Button>
                <Button size="sm">Enrol people</Button>
              </>
            }
          />
          <div className="flex flex-wrap items-center gap-8">
            <AvatarGroup people={TEAM} />
            <AvatarGroup people={TEAM.slice(0, 3)} size="sm" />
            <AvatarGroup people={TEAM.slice(0, 1)} />
          </div>
        </div>
      </Section>

      <Section
        title="Empty states"
        note="Every one invites an action. One illustration family throughout: a soft disc, a single stroke weight, and at most one gold accent for the states that are rewards."
      >
        <SpecimenGrid>
          <Specimen label="Nothing assigned yet">
            <EmptyState
              illustration={<NoCoursesIllustration />}
              title="No courses assigned yet"
              body="Browse the catalog to start learning, or ask your manager what you should take first."
              action={<Button>Browse catalog</Button>}
            />
          </Specimen>
          <Specimen label="Filter matched nothing">
            <EmptyState
              illustration={<NoResultsIllustration />}
              title="No courses match those filters"
              body="Try a different category, or clear the filters to see everything."
              action={<Button variant="outline">Clear filters</Button>}
            />
          </Specimen>
          <Specimen label="All caught up">
            <EmptyState
              illustration={<AllCaughtUpIllustration />}
              title="Nothing to grade"
              body="Every submission has been marked. New ones will appear here."
              size="sm"
            />
          </Specimen>
          <Specimen label="Error">
            <EmptyState
              illustration={<ErrorIllustration />}
              title="That report could not be built"
              body="The date range was too large to process. Pick a shorter range and try again."
              action={<Button variant="outline">Try again</Button>}
              size="sm"
            />
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Illustration family"
        note="All seven share the same construction, so they read as one set rather than a collection."
      >
        <div className="flex flex-wrap gap-8">
          {ILLUSTRATIONS.map(({ Component, name }) => (
            <div key={name} className="flex flex-col items-center gap-2">
              <Component size={80} />
              <span className="font-mono text-xs text-muted-foreground">{name}</span>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
