import { AutosaveIndicator } from "@corelearn/ui/components/autosave-indicator";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { GoalRing } from "@corelearn/ui/components/goal-ring";
import { LevelProgress } from "@corelearn/ui/components/level-progress";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { TimeLeft } from "@corelearn/ui/components/time-left";
import {
  UnitStatusIcon,
  type UnitState,
} from "@corelearn/ui/components/unit-status-icon";
import type { UnitType } from "@corelearn/contracts";

import { Section } from "@/features/dev/section";
import { Specimen, SpecimenGrid } from "@/features/dev/specimen";

/** Fixed clock so this page renders identically every time it is reviewed. */
const NOW = new Date("2026-03-11T10:00:00Z");
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

const UNIT_TYPES: readonly UnitType[] = [
  "VIDEO",
  "TEXT",
  "PDF",
  "EMBED",
  "AUDIO",
  "QUIZ",
  "ASSIGNMENT",
];

const UNIT_STATES: readonly UnitState[] = [
  "not-started",
  "in-progress",
  "completed",
  "locked",
];

export function ShowcaseProgress() {
  return (
    <>
      <Section
        title="Progress"
        note="Progress is stated in time wherever it is known. The percentage stays in the aria value, where assistive tech expects it."
      >
        <SpecimenGrid>
          <Specimen label="ProgressBar — not started">
            <ProgressBar value={0} label="Course progress" minutesRemaining={45} />
          </Specimen>
          <Specimen label="ProgressBar — in progress">
            <ProgressBar value={62} label="Course progress" minutesRemaining={12} />
          </Specimen>
          <Specimen label="ProgressBar — complete">
            <ProgressBar value={100} label="Course progress" minutesRemaining={0} />
          </Specimen>
          <Specimen label="ProgressBar — lessons instead of minutes">
            <ProgressBar value={40} label="Path progress" unitsRemaining={3} />
          </Specimen>
          <Specimen label="ProgressBar — small, reward tone">
            <ProgressBar
              value={78}
              size="sm"
              tone="reward"
              label="Points to next level"
            />
          </Specimen>
          <Specimen label="ProgressRing — three sizes">
            <div className="flex items-center gap-4">
              <ProgressRing value={25} size={40} strokeWidth={4} label="25 percent" />
              <ProgressRing value={62} label="62 percent">
                62%
              </ProgressRing>
              <ProgressRing
                value={100}
                size={72}
                strokeWidth={6}
                tone="reward"
                label="Complete"
              >
                100%
              </ProgressRing>
            </div>
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Goal and level"
        note="The weekly goal switches wording and colour once it is met, so hitting it registers as an event rather than a number ticking over."
      >
        <SpecimenGrid>
          <Specimen label="GoalRing — under the goal">
            <GoalRing minutesDone={38} minutesGoal={90} />
          </Specimen>
          <Specimen label="GoalRing — goal met">
            <GoalRing minutesDone={95} minutesGoal={90} />
          </Specimen>
          <Specimen label="LevelProgress — mid level">
            <LevelProgress
              level={4}
              levelName="Practitioner"
              points={1280}
              levelStartPoints={1000}
              nextLevelPoints={1750}
              nextLevelName="Specialist"
            />
          </Specimen>
          <Specimen label="LevelProgress — top level">
            <LevelProgress
              level={8}
              levelName="Mentor"
              points={7770}
              levelStartPoints={7000}
            />
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Time and due dates"
        note="Every urgency state carries an icon and a word as well as a colour. The wording and the tone are derived together, so a badge cannot say Due Friday in the overdue style."
      >
        <SpecimenGrid>
          <Specimen label="TimeLeft">
            <div className="flex flex-col gap-3">
              <TimeLeft minutes={12} />
              <TimeLeft minutes={95} lessonsToCertificate={3} />
              <TimeLeft minutes={0} />
            </div>
          </Specimen>
          <Specimen label="DueBadge — every state">
            <div className="flex flex-wrap items-center gap-2">
              <DueBadge due={days(30)} now={NOW} />
              <DueBadge due={days(0)} now={NOW} />
              <DueBadge due={days(1)} now={NOW} />
              <DueBadge due={days(2)} now={NOW} />
              <DueBadge due={days(-3)} now={NOW} />
              <DueBadge due={days(-3)} now={NOW} completed />
            </div>
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Unit status"
        note="The type icon gives way to a tick or a lock, because at a glance those matter more than what kind of unit it is. The accessible name always says both."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-md text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="py-2 text-left font-medium text-muted-foreground">Type</th>
                {UNIT_STATES.map((state) => (
                  <th
                    key={state}
                    className="py-2 text-left font-medium text-muted-foreground"
                  >
                    {state}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {UNIT_TYPES.map((type) => (
                <tr key={type} className="border-b border-border last:border-0">
                  <td className="py-2.5 font-mono text-xs">{type}</td>
                  {UNIT_STATES.map((state) => (
                    <td key={state} className="py-2.5">
                      <UnitStatusIcon type={type} state={state} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Autosave"
        note="Announced politely, not assertively — the state changes on every pause in typing, and an assertive region would interrupt whatever the author is reading."
      >
        <div className="flex flex-wrap items-center gap-6 rounded-card border border-border bg-card p-5">
          <AutosaveIndicator state="idle" />
          <AutosaveIndicator state="saving" />
          <AutosaveIndicator state="saved" detail="Saved 2 min ago" />
          <AutosaveIndicator state="offline" />
          <AutosaveIndicator state="error" />
        </div>
      </Section>
    </>
  );
}
