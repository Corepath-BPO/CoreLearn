import { describe, expect, it } from "vitest";

import { ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER } from "./assessment";
import { COURSE_SUMMARY_PLACEHOLDER } from "./course";
import {
  hasStarterText,
  isUnready,
  lacksAnswer,
  publishIssues,
  questionRowOf,
  unfinishedBlockOf,
  type PublishCheckCourse,
} from "./publish";

const writtenPage = {
  type: "PAGE",
  blocks: [{ id: "b1", kind: "TEXT", style: "PLAIN", html: "<p>Written.</p>" }],
};
const answered = {
  id: "q1",
  type: "SINGLE",
  prompt: "Which colour is the sky?",
  points: 1,
  explanation: null,
  options: [
    { id: "o1", text: "Blue" },
    { id: "o2", text: "Green" },
  ],
  correctOptionId: "o1",
};
const lesson = (overrides: Record<string, unknown> = {}) => ({
  id: "u1",
  title: "Lesson",
  content: writtenPage,
  quiz: null,
  assignment: null,
  ...overrides,
});
const course = (overrides: Partial<PublishCheckCourse> = {}): PublishCheckCourse => ({
  summary: "What this course is about, in a sentence.",
  coverImageUrl: "/cover.png",
  sections: [{ id: "s1", title: "Module", units: [lesson()] }],
  ...overrides,
});

const codes = (input: PublishCheckCourse) => publishIssues(input).map((i) => i.code);

describe("publishIssues", () => {
  it("finds nothing wrong with a finished course", () => {
    expect(publishIssues(course())).toEqual([]);
  });

  it("blocks the placeholder summary but not a short written one", () => {
    expect(codes(course({ summary: COURSE_SUMMARY_PLACEHOLDER }))).toEqual([
      "NO_SUMMARY",
    ]);
    expect(codes(course({ summary: "Short." }))).toEqual([]);
  });

  it("nags about a missing cover without blocking", () => {
    const [issue] = publishIssues(course({ coverImageUrl: null }));
    expect(issue).toMatchObject({ code: "NO_COVER_IMAGE", blocking: false });
  });

  it("blocks a course with no modules, and a module with no lessons", () => {
    expect(codes(course({ sections: [] }))).toEqual(["EMPTY_SECTION"]);
    const [issue] = publishIssues(
      course({ sections: [{ id: "s1", title: "Module", units: [] }] }),
    );
    expect(issue).toMatchObject({
      code: "EMPTY_SECTION",
      sectionId: "s1",
      blocking: true,
    });
  });

  it("names the first unfinished block of an unfinished page", () => {
    const content = {
      type: "PAGE",
      blocks: [
        { id: "b1", kind: "TEXT", style: "PLAIN", html: "<p>Written.</p>" },
        { id: "b2", kind: "TEXT", style: "PLAIN", html: "<p>Write this lesson.</p>" },
        { id: "b3", kind: "TEXT", style: "PLAIN", html: "<p>Write this lesson.</p>" },
      ],
    };
    const sections = [{ id: "s1", title: "Module", units: [lesson({ content })] }];
    const [issue] = publishIssues(course({ sections }));
    expect(issue).toMatchObject({ code: "EMPTY_UNIT", unitId: "u1", blockId: "b2" });
    expect(unfinishedBlockOf(writtenPage)).toBeNull();
    expect(
      unfinishedBlockOf({ type: "SURVEY", anonymous: false, questions: [] }),
    ).toBeNull();
  });

  it("blocks an unwritten assignment and a survey with no questions", () => {
    const sections = [
      {
        id: "s1",
        title: "Module",
        units: [
          lesson({
            id: "a",
            content: { type: "ASSIGNMENT", assignmentId: "x" },
            assignment: { instructions: ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER },
          }),
          lesson({
            id: "s",
            content: { type: "SURVEY", anonymous: false, questions: [] },
          }),
        ],
      },
    ];
    expect(publishIssues(course({ sections })).map((i) => [i.code, i.unitId])).toEqual([
      ["EMPTY_UNIT", "a"],
      ["EMPTY_UNIT", "s"],
    ]);
  });

  it("blocks a quiz with no questions, and a question with no right answer", () => {
    const quiz = (questions: unknown[]) => ({
      id: "q",
      content: { type: "QUIZ", quizId: "quiz-1" },
      quiz: { questions: questions.map((q) => questionRowOf(q as typeof answered)) },
    });
    expect(
      codes(course({ sections: [{ id: "s1", title: "M", units: [lesson(quiz([]))] }] })),
    ).toEqual(["EMPTY_UNIT"]);
    expect(
      codes(
        course({
          sections: [
            {
              id: "s1",
              title: "M",
              units: [lesson(quiz([{ ...answered, correctOptionId: "" }]))],
            },
          ],
        }),
      ),
    ).toEqual(["QUIZ_WITHOUT_CORRECT_ANSWER"]);
  });
});

describe("question rows", () => {
  it("reads a parsed question the way the database stores it", () => {
    const row = questionRowOf(answered);
    expect(row).toMatchObject({ id: "q1", type: "SINGLE", explanation: null });
    expect(row.body).toEqual({ options: answered.options, correctOptionId: "o1" });
    expect(lacksAnswer(row)).toBe(false);
    expect(hasStarterText(row)).toBe(false);
  });

  it("treats a question that does not parse as having no answer", () => {
    expect(lacksAnswer({ ...questionRowOf(answered), body: {} })).toBe(true);
  });

  it("calls a lesson unready on any failing rule", () => {
    expect(isUnready(lesson())).toBe(false);
    expect(isUnready(lesson({ quiz: { questions: [] } }))).toBe(true);
  });
});
