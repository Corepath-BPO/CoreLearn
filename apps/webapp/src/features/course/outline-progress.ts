import type { CourseOutline } from "@corelearn/contracts";

/**
 * How far along a course is, module by module, read from its outline.
 *
 * A course's sections are its modules: "Module 2 of 4" in the player, the
 * pieces of its progress bar and the cards on the course home all come from
 * here, so they cannot disagree.
 */
export type ModuleProgress = {
  id: string;
  /** 1-based. */
  number: number;
  title: string;
  done: number;
  total: number;
  minutes: number;
  minutesLeft: number;
  /** Whole percent of its lessons finished. */
  percent: number;
};

export function modulesOf(outline: CourseOutline): ModuleProgress[] {
  return outline.sections.map((section, index) => {
    const done = section.units.filter((unit) => unit.status === "completed").length;
    const total = section.units.length;
    const minutes = section.units.reduce((sum, unit) => sum + unit.estimatedMinutes, 0);
    const minutesLeft = section.units
      .filter((unit) => unit.status !== "completed")
      .reduce((sum, unit) => sum + unit.estimatedMinutes, 0);
    return {
      id: section.id,
      number: index + 1,
      title: section.title,
      done,
      total,
      minutes,
      minutesLeft,
      percent: total === 0 ? 0 : Math.round((done / total) * 100),
    };
  });
}

/** The whole course's lessons: how many, how many done, and the minutes left. */
export function lessonTotals(outline: CourseOutline) {
  const modules = modulesOf(outline);
  const total = modules.reduce((sum, module) => sum + module.total, 0);
  const done = modules.reduce((sum, module) => sum + module.done, 0);
  return {
    total,
    done,
    minutes: modules.reduce((sum, module) => sum + module.minutes, 0),
    minutesLeft: modules.reduce((sum, module) => sum + module.minutesLeft, 0),
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

/** Which module a lesson is in, 0-based, or -1. */
export function moduleIndexOf(outline: CourseOutline, unitId: string): number {
  return outline.sections.findIndex((section) =>
    section.units.some((unit) => unit.id === unitId),
  );
}

const SMALL = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];

/** "Three", "12": a count as a sentence would say it. */
export function countWord(count: number, capital = false): string {
  const word = SMALL[count] ?? String(count);
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}
