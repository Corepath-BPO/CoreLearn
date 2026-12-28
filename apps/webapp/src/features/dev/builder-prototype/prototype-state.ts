import {
  isPlaceholderBlock,
  newBlock,
  type PageContent,
  type Question,
} from "@corelearn/contracts";

import { newId } from "@/features/admin/builder/block-id";

/**
 * The prototype's course, held in the browser only. COR-8, step 1.
 *
 * Nothing here is sent anywhere: the prototype is for trying the flow, and the
 * build wires the same editor to the real unit PATCH.
 */
export type LessonKind = "LESSON" | "QUIZ" | "ASSIGNMENT" | "SURVEY";

export type ProtoLesson = {
  id: string;
  kind: LessonKind;
  title: string;
  /** Lessons, assignments' briefs and surveys' intros. */
  page: PageContent;
  /** Quizzes. */
  questions: Question[];
  /**
   * Whether a lesson has been started, from scratch or a template. Until it
   * is, it opens on PR 67's "How do you want to start this lesson?" screen.
   * Quizzes, assignments and surveys start straight away.
   */
  started: boolean;
};

export type ProtoModule = { id: string; title: string; lessons: ProtoLesson[] };

export type ProtoCourse = {
  title: string;
  summary: string;
  status: "DRAFT" | "PUBLISHED";
  modules: ProtoModule[];
};

export const KIND_NAMES: Record<LessonKind, string> = {
  LESSON: "Lesson",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
  SURVEY: "Survey",
};

export function newLesson(kind: LessonKind): ProtoLesson {
  return {
    id: newId(),
    kind,
    title: "",
    page: { type: "PAGE", blocks: [newBlock("TEXT", newId())] },
    questions: [],
    started: kind !== "LESSON",
  };
}

export function newCourse(title: string): ProtoCourse {
  return {
    title,
    summary: "",
    status: "DRAFT",
    modules: [{ id: newId(), title: "Module 1", lessons: [newLesson("LESSON")] }],
  };
}

/** Whether a lesson has anything in it yet, for the outline's label. */
export function isEmptyLesson(lesson: ProtoLesson): boolean {
  if (lesson.kind === "QUIZ") return lesson.questions.length === 0;
  return lesson.page.blocks.every(
    (block) => block.kind === "CONTINUE" || isPlaceholderBlock(block),
  );
}

export function lessonName(lesson: ProtoLesson): string {
  return lesson.title.trim() === "" ? `Untitled ${KIND_NAMES[lesson.kind].toLowerCase()}` : lesson.title;
}

export type CheckItem = {
  id: string;
  text: string;
  /** The lesson to open to fix it, if it is in one. */
  lessonId: string | null;
};

/** What stops publishing, as the publish dialog lists it. */
export function publishProblems(course: ProtoCourse): CheckItem[] {
  const problems: CheckItem[] = [];
  for (const mod of course.modules) {
    if (mod.lessons.length === 0) {
      problems.push({
        id: `m-${mod.id}`,
        text: `${mod.title} has no lessons.`,
        lessonId: null,
      });
    }
    for (const lesson of mod.lessons) {
      if (lesson.title.trim() === "") {
        problems.push({
          id: `t-${lesson.id}`,
          text: `A ${KIND_NAMES[lesson.kind].toLowerCase()} in ${mod.title} has no title.`,
          lessonId: lesson.id,
        });
      }
      if (isEmptyLesson(lesson)) {
        problems.push({
          id: `e-${lesson.id}`,
          text:
            lesson.kind === "QUIZ"
              ? `"${lessonName(lesson)}" has no questions.`
              : `"${lessonName(lesson)}" has nothing in it yet.`,
          lessonId: lesson.id,
        });
      }
    }
  }
  return problems;
}

/** Groups to assign to, as the seed's Northwind has them. */
export const PROTO_GROUPS = [
  { id: "g1", name: "New starters, December", people: 8 },
  { id: "g2", name: "Customer support", people: 14 },
  { id: "g3", name: "Team leads", people: 5 },
  { id: "g4", name: "Quality and compliance", people: 6 },
] as const;
