import type { CourseDetail, Unit } from "@corelearn/contracts";

/**
 * A quiz has two editors — the lesson's own details and its questions — and
 * every other lesson has one. The questions are the point of a quiz, so they
 * are what opens first.
 */
/** "questions" is a quiz's; "results" is a survey's (DECISIONS 217). */
export type UnitView = "details" | "questions" | "results";

/** What the builder's main pane is showing. */
export type BuilderSelection =
  | { kind: "overview" }
  | { kind: "settings" }
  | { kind: "unit"; unitId: string; view: UnitView };

export const OVERVIEW: BuilderSelection = { kind: "overview" };

export function defaultView(unit: Unit): UnitView {
  return unit.content.type === "QUIZ" ? "questions" : "details";
}

/** Every lesson, in the order a learner meets them. */
export function allUnits(course: CourseDetail): Unit[] {
  return course.sections.flatMap((section) => section.units);
}

export function sameSelection(a: BuilderSelection, b: BuilderSelection): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "unit" && b.kind === "unit") {
    return a.unitId === b.unitId && a.view === b.view;
  }
  return true;
}

/**
 * The selection a URL asks for: `?view=settings`, `?lesson=<id>`, or
 * `?lesson=<id>&view=details` for a quiz's details. Anything it cannot place
 * — a lesson since deleted, a view that does not exist — is the overview.
 */
export function selectionFromQuery(
  query: { lesson?: string; view?: string },
  course: CourseDetail,
): BuilderSelection {
  if (query.lesson) {
    const unit = allUnits(course).find((candidate) => candidate.id === query.lesson);
    if (!unit) return OVERVIEW;
    const view =
      (unit.content.type === "QUIZ" &&
        (query.view === "details" || query.view === "questions")) ||
      (unit.content.type === "SURVEY" && query.view === "results")
        ? query.view
        : defaultView(unit);
    return { kind: "unit", unitId: unit.id, view };
  }
  return query.view === "settings" ? { kind: "settings" } : OVERVIEW;
}

/** The query string for a selection, leaving out whatever is the default. */
export function queryFromSelection(
  selection: BuilderSelection,
  course: CourseDetail,
): string {
  const params = new URLSearchParams();
  if (selection.kind === "settings") params.set("view", "settings");
  if (selection.kind === "unit") {
    params.set("lesson", selection.unitId);
    const unit = allUnits(course).find((candidate) => candidate.id === selection.unitId);
    if (unit && selection.view !== defaultView(unit)) params.set("view", selection.view);
  }
  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}
