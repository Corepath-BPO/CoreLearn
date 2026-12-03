import type {
  CourseDetail,
  PlannedModule,
  PlannedUnitType,
  Unit,
  UnitType,
} from "@corelearn/contracts";

/**
 * The outline planner's list, as it is being typed, and the request it
 * becomes. DECISIONS 276.
 */
export type DraftLesson = {
  /** For React and for focus; a lesson's id is not known until it is built. */
  key: string;
  id: string | null;
  title: string;
  type: PlannedUnitType;
  /** What an existing lesson was called, kept if its title is cleared. */
  original: string | null;
};

export type DraftModule = {
  key: string;
  id: string | null;
  title: string;
  lessons: DraftLesson[];
};

/** A page of any kind is a lesson; the others are what they are. */
export function plannedTypeOf(type: UnitType): PlannedUnitType {
  return type === "QUIZ" || type === "ASSIGNMENT" || type === "SURVEY" ? type : "TEXT";
}

export function newDraftLesson(key: string): DraftLesson {
  return { key, id: null, title: "", type: "TEXT", original: null };
}

/**
 * The course as the planner opens it: what it has, or one empty module with
 * one empty lesson to start typing in.
 */
export function draftOf(course: CourseDetail, makeKey: () => string): DraftModule[] {
  if (course.sections.length === 0) {
    return [
      { key: makeKey(), id: null, title: "", lessons: [newDraftLesson(makeKey())] },
    ];
  }
  return course.sections.map((section) => ({
    key: section.id,
    id: section.id,
    title: section.title,
    lessons: section.units.map((unit) => ({
      key: unit.id,
      id: unit.id,
      title: unit.title,
      type: plannedTypeOf(unit.type),
      original: unit.title,
    })),
  }));
}

/**
 * What gets sent. A new lesson left blank is a line nobody typed in, so it is
 * left out; a module left blank is named by its place; an existing lesson
 * cleared keeps its name.
 */
export function requestOf(draft: readonly DraftModule[]): PlannedModule[] {
  const modules: PlannedModule[] = [];
  for (const entry of draft) {
    const lessons = entry.lessons.flatMap((lesson) => {
      const typed = lesson.title.trim();
      const title = typed === "" ? (lesson.original ?? "") : typed;
      if (title === "") return [];
      return [{ id: lesson.id as PlannedModule["id"], title, type: lesson.type }];
    });
    const title = entry.title.trim();
    if (entry.id === null && title === "" && lessons.length === 0) continue;
    modules.push({
      id: entry.id as PlannedModule["id"],
      title: title === "" ? `Module ${String(modules.length + 1)}` : title,
      lessons,
    });
  }
  return modules;
}

/** Whether the list says anything the course does not already. */
export function changesOutline(
  course: CourseDetail,
  request: readonly PlannedModule[],
): boolean {
  const now = requestOf(draftOf(course, () => ""));
  return JSON.stringify(now) !== JSON.stringify(request);
}

/** The lessons the course has that the list leaves out, so would be deleted. */
export function lessonsRemovedBy(
  course: CourseDetail,
  request: readonly PlannedModule[],
): Unit[] {
  const kept = new Set(
    request.flatMap((module) =>
      module.lessons.map((lesson) => lesson.id as string | null),
    ),
  );
  return course.sections.flatMap((section) =>
    section.units.filter((unit) => !kept.has(unit.id)),
  );
}

/** The modules the course has that the list leaves out. */
export function modulesRemovedBy(
  course: CourseDetail,
  request: readonly PlannedModule[],
): string[] {
  const kept = new Set(request.map((module) => module.id as string | null));
  return course.sections
    .filter((section) => !kept.has(section.id))
    .map((section) => section.title);
}

const KIND_WORDS: Record<PlannedUnitType, [string, string]> = {
  TEXT: ["lesson", "lessons"],
  QUIZ: ["quiz", "quizzes"],
  ASSIGNMENT: ["assignment", "assignments"],
  SURVEY: ["survey", "surveys"],
};

function count(n: number, [one, many]: [string, string]): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

/** "2 modules · 9 lessons", for the preview's heading. */
export function totalsLine(request: readonly PlannedModule[]): string {
  const lessons = request.reduce((sum, module) => sum + module.lessons.length, 0);
  return `${count(request.length, ["module", "modules"])} · ${count(lessons, [
    "lesson",
    "lessons",
  ])}`;
}

/** "2 modules, 7 lessons and 1 quiz", every kind that is there. */
export function contentsLine(request: readonly PlannedModule[]): string {
  const lessons = request.flatMap((module) => module.lessons);
  const parts = (["TEXT", "QUIZ", "ASSIGNMENT", "SURVEY"] as const)
    .map(
      (type) => [type, lessons.filter((lesson) => lesson.type === type).length] as const,
    )
    .filter(([type, n]) => n > 0 || type === "TEXT")
    .map(([type, n]) => count(n, KIND_WORDS[type]));
  const kinds =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
  return `${count(request.length, ["module", "modules"])}, ${kinds ?? ""}`;
}

/** How many lessons the list would make that the course does not have yet. */
export function newLessonCount(request: readonly PlannedModule[]): number {
  return request.reduce(
    (sum, module) => sum + module.lessons.filter((lesson) => lesson.id === null).length,
    0,
  );
}
