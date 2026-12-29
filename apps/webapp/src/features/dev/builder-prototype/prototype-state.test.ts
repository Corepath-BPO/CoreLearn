import { describe, expect, it } from "vitest";
import { newBlock, toId, type Question } from "@corelearn/contracts";

import { newId } from "@/features/admin/builder/block-id";

import {
  newLesson,
  publishProblems,
  unsavableReason,
  type ProtoCourse,
  type ProtoLesson,
} from "./prototype-state";

/** The owner's prototype run on 29 Dec: what should have stopped publishing. */

function courseWith(lesson: ProtoLesson): ProtoCourse {
  return {
    title: "A course",
    summary: "What it covers.",
    status: "DRAFT",
    modules: [{ id: newId(), title: "Module 1", lessons: [lesson] }],
  };
}

/** As the quiz editor's blankQuestion adds a one-right-answer question. */
function blankQuestion(): Question {
  return {
    id: toId("q1"),
    type: "SINGLE",
    prompt: "New question",
    explanation: null,
    points: 10,
    options: [
      { id: toId("q1_o0"), text: "First option" },
      { id: toId("q1_o1"), text: "Second option" },
    ],
    correctOptionId: toId("q1_o0"),
  };
}

function quizWith(question: Question): ProtoLesson {
  return { ...newLesson("QUIZ"), title: "Check", questions: [question] };
}

function written(question: Question): Question {
  if (question.type !== "SINGLE") return question;
  return {
    ...question,
    prompt: "Which is right?",
    options: question.options.map((option, index) => ({
      ...option,
      text: `Answer ${String(index + 1)}`,
    })),
  };
}

describe("publishProblems on a quiz", () => {
  it("passes a written question", () => {
    expect(publishProblems(courseWith(quizWith(written(blankQuestion()))))).toEqual([]);
  });

  it("stops a question still holding its starter words", () => {
    const problems = publishProblems(courseWith(quizWith(blankQuestion())));
    expect(problems.map((problem) => problem.id[0])).toContain("s");
  });

  it("stops a question whose options were emptied", () => {
    const question = blankQuestion();
    if (question.type !== "SINGLE") throw new Error("single");
    const blank: Question = {
      ...question,
      options: question.options.map((option) => ({ ...option, text: "" })),
    };
    const problems = publishProblems(courseWith(quizWith(blank)));
    expect(problems.some((problem) => problem.text.includes("nothing in it"))).toBe(true);
  });
});

describe("a video the player cannot play", () => {
  const video = (playbackUrl: string): ProtoLesson => {
    const block = newBlock("VIDEO", newId());
    if (block.kind !== "VIDEO") throw new Error("video");
    return {
      ...newLesson("LESSON"),
      title: "Watch",
      started: true,
      page: { type: "PAGE", blocks: [{ ...block, playbackUrl }] },
    };
  };

  it("is not saved and stops publishing", () => {
    const lesson = video("www.example.com/my-video");
    expect(unsavableReason(lesson)).not.toBeNull();
    expect(
      publishProblems(courseWith(lesson)).some((problem) => problem.id.startsWith("v-")),
    ).toBe(true);
  });

  it("is fine once it is a YouTube link", () => {
    const lesson = video("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(unsavableReason(lesson)).toBeNull();
    expect(publishProblems(courseWith(lesson))).toEqual([]);
  });
});
