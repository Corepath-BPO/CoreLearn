import type { CourseDetail, Unit } from "@corelearn/contracts";

/**
 * A quiz has two editors — the lesson's own details and its questions — and
 * every other lesson has one. The questions are the point of a quiz, so they
 * are what opens first.
 */
/** "questions" is a quiz's; "results" is a survey's (DECISIONS 217). */
export type UnitView = "details" | "questions" | "results";

/**
 * What the builder's main pane is showing: the course home (the learner's
 * course page, edited in place), the outline planner, the settings, or one
 * lesson. DECISIONS 276.
 */
export type BuilderSelection =
  | { kind: "home" }
  | { kind: "outline" }
  | { kind: "settings" }
  | { kind: "unit"; unitId: string; view: UnitView };

export const HOME: BuilderSelection = { kind: "home" };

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
 * The selection a URL asks for: `?view=settings`, `?view=outline`,
 * `?lesson=<id>`, or `?lesson=<id>&view=details` for a quiz's details.
 * Anything it cannot place — a lesson since deleted, a view that does not
 * exist — is the course home.
 */
export function selectionFromQuery(
  query: { lesson?: string; view?: string },
  course: CourseDetail,
): BuilderSelection {
  if (query.lesson) {
    const unit = allUnits(course).find((candidate) => candidate.id === query.lesson);
    if (!unit) return HOME;
    const view =
      (unit.content.type === "QUIZ" &&
        (query.view === "details" || query.view === "questions")) ||
      (unit.content.type === "SURVEY" && query.view === "results")
        ? query.view
        : defaultView(unit);
    return { kind: "unit", unitId: unit.id, view };
  }
  if (query.view === "settings") return { kind: "settings" };
  if (query.view === "outline") return { kind: "outline" };
  return HOME;
}

/** The query string for a selection, leaving out whatever is the default. */
export function queryFromSelection(
  selection: BuilderSelection,
  course: CourseDetail,
): string {
  const params = new URLSearchParams();
  if (selection.kind === "settings" || selection.kind === "outline") {
    params.set("view", selection.kind);
  }
  if (selection.kind === "unit") {
    params.set("lesson", selection.unitId);
    const unit = allUnits(course).find((candidate) => candidate.id === selection.unitId);
    if (unit && selection.view !== defaultView(unit)) params.set("view", selection.view);
  }
  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}
