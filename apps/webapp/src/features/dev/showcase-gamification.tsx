"use client";

import { useState } from "react";
import { Certificate, Fire, Medal, Rocket } from "@phosphor-icons/react/dist/ssr";

import { BadgeMedal } from "@corelearn/ui/components/badge-medal";
import { Button } from "@corelearn/ui/components/button";
import { Celebration } from "@corelearn/ui/components/celebration";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { WeeklyStreak } from "@corelearn/ui/components/weekly-streak";
import { CourseCompleteIllustration } from "@corelearn/ui/components/illustrations";

import { Section } from "@/features/dev/section";
import { Specimen, SpecimenGrid } from "@/features/dev/specimen";

const WEEKS = [
  { label: "W6", state: "met" },
  { label: "W7", state: "met" },
  { label: "W8", state: "frozen" },
  { label: "W9", state: "met" },
  { label: "W10", state: "missed" },
  { label: "W11", state: "met" },
  { label: "W12", state: "current" },
  { label: "W13", state: "upcoming" },
] as const;

export function ShowcaseGamification() {
  const [celebrating, setCelebrating] = useState(false);

  return (
    <>
      <Section
        title="Rewards"
        note="Gold is reserved for things you earned. Green means progress. Keeping them apart is what stops a reward from reading as another progress bar."
      >
        <SpecimenGrid>
          <Specimen label="PointsPill">
            <div className="flex flex-wrap items-center gap-3">
              <PointsPill points={1280} />
              <PointsPill points={25} delta />
              <PointsPill points={7770} size="sm" />
            </div>
          </Specimen>

          <Specimen
            label="StreakChip"
            note="Weeks, not days — a daily streak punishes people for taking a weekend off."
          >
            <div className="flex flex-wrap items-center gap-3">
              <StreakChip weeks={0} />
              <StreakChip weeks={1} />
              <StreakChip weeks={6} freezeAvailable />
              <StreakChip weeks={12} size="sm" />
            </div>
          </Specimen>

          <Specimen label="WeeklyStreak" wide>
            <WeeklyStreak weeks={WEEKS} />
          </Specimen>

          <Specimen label="BadgeMedal — earned and locked" wide>
            <div className="flex flex-wrap items-start gap-8">
              <BadgeMedal
                name="Fast starter"
                criteria="Finish a course in a week"
                earned
                earnedOn="Earned 4 Mar"
                icon={Rocket}
              />
              <BadgeMedal
                name="Perfect score"
                criteria="Pass a quiz with 100%"
                earned
                earnedOn="Earned 27 Feb"
                icon={Medal}
              />
              <BadgeMedal
                name="Six week streak"
                criteria="Learn six weeks running"
                icon={Fire}
              />
              <BadgeMedal
                name="Fully certified"
                criteria="Earn every compliance certificate"
                icon={Certificate}
              />
              <BadgeMedal name="Mentor" criteria="Help five teammates finish" size="sm" />
            </div>
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Celebration"
        note="The one orchestrated moment. With Reduce motion on — either the OS setting or the in-app one — the confetti is not shortened, it is not shown at all, and the announcement carries the achievement instead."
      >
        <div className="rounded-hero border border-border bg-card p-8">
          <div className="flex flex-col items-center gap-5 text-center">
            <Celebration
              active={celebrating}
              announcement="Course complete. You earned 150 points and the Fast starter badge."
            >
              <div className="flex flex-col items-center gap-4">
                <CourseCompleteIllustration size={110} />
                <div>
                  <p className="font-display text-4xl">Course complete</p>
                  <p className="mt-2 text-muted-foreground">
                    Workplace Safety Essentials · 45 min
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <PointsPill points={150} delta />
                  <BadgeMedal
                    name="Fast starter"
                    criteria=""
                    earned
                    earnedOn="Just now"
                    size="sm"
                    icon={Rocket}
                  />
                </div>
              </div>
            </Celebration>

            <Button
              variant={celebrating ? "outline" : "default"}
              onClick={() => {
                setCelebrating((previous) => !previous);
              }}
            >
              {celebrating ? "Reset" : "Play the completion moment"}
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
