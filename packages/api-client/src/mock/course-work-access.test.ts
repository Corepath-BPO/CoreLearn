// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId } from "@corelearn/contracts";

import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

/**
 * Who may read a quiz's questions and an assignment's brief, upload a file for
 * the assignment and hand work in,
 * the same on the mock as on the API (DECISIONS 319): somebody on the course,
 * once the lesson has opened, or somebody who may edit it, who reads the brief
 * even while the lesson is locked for them as a learner.
 *
 * The course is in the catalogue and has both. The learner is on it, the new
 * learner is not, and the instructor teaches it without being on it.
 */

const store = buildSeed();
const COURSE = "crs_handling-difficult-conversations";
/** One the learner is on and the instructor neither teaches nor is on. */
const ANOTHER = "crs_workplace-safety-essentials";

function client() {
  const config = new MockConfigStore({
    persona: "ADMIN",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  return (persona: Persona) => {
    config.set({ persona });
    return api;
  };
}

function workOn(courseId: string) {
  const unitIds = new Set<string>(
    store.sections
      .filter((section) => section.courseId === courseId)
      .flatMap((section) => section.units.map((unit) => unit.id)),
  );
  const quiz = store.quizzes.find((candidate) => unitIds.has(candidate.unitId));
  const assignment = store.assignments.find((candidate) => unitIds.has(candidate.unitId));
  if (!quiz || !assignment) throw new Error(`${courseId} has no quiz and assignment.`);
  return { quizId: quiz.id, assignmentId: assignment.id };
}

/** Each of the three, asked for by this person. */
function requests(api: MockApiClient, work: ReturnType<typeof workOn>) {
  return {
    quiz: () => api.quizzes.forLearner(work.quizId),
    brief: () => api.assignments.get(work.assignmentId),
    upload: () =>
      api.files.upload(
        { purpose: "SUBMISSION", assignmentId: work.assignmentId },
        new File(["%PDF-1.7"], "notes.pdf", { type: "application/pdf" }),
      ),
    handIn: () =>
      api.assignments.submit({
        assignmentId: toId(work.assignmentId),
        text: "What I would say next time.",
        fileIds: [],
      }),
  };
}

describe("a quiz, a brief and a hand-in", () => {
  it("are refused to a learner who is not on the course, until they join it", async () => {
    const api = client()("NEW_LEARNER");
    const work = workOn(COURSE);
    const { quiz, brief, upload, handIn } = requests(api, work);

    for (const ask of [quiz, brief, upload, handIn]) {
      await expect(ask()).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
    expect(await api.assignments.mySubmission(work.assignmentId)).toBeNull();

    await api.enrollments.selfEnrol(COURSE);
    expect((await quiz()).id).toBe(work.quizId);
    expect((await brief()).id).toBe(work.assignmentId);
    expect((await upload()).fileName).toBe("notes.pdf");
    expect((await handIn()).status).toBe("SUBMITTED");
  });

  it("wait for a lesson that has not opened yet", async () => {
    const as = client();
    await as("ADMIN").courses.update(toId(COURSE), { lessonsInOrder: true });

    const api = as("NEW_LEARNER");
    await api.enrollments.selfEnrol(COURSE);
    const { quiz, brief, upload, handIn } = requests(api, workOn(COURSE));
    for (const ask of [quiz, brief, upload, handIn]) {
      await expect(ask()).rejects.toMatchObject({ code: "LESSON_LOCKED" });
    }
  });

  it("are read by whoever may edit the course, who is not on it", async () => {
    const as = client();
    await as("ADMIN").courses.update(toId(COURSE), { lessonsInOrder: true });

    const work = workOn(COURSE);
    for (const persona of ["ADMIN", "INSTRUCTOR"] as const) {
      const { quiz, brief } = requests(as(persona), work);
      expect((await quiz()).id).toBe(work.quizId);
      expect((await brief()).id).toBe(work.assignmentId);
    }
  });

  it("wait for whoever may edit the course and is on it too, except the brief", async () => {
    const as = client();
    await as("ADMIN").courses.update(toId(COURSE), { lessonsInOrder: true });

    const work = workOn(COURSE);
    for (const persona of ["ADMIN", "INSTRUCTOR"] as const) {
      const api = as(persona);
      await api.enrollments.selfEnrol(COURSE);
      const { quiz, brief, upload, handIn } = requests(api, work);
      expect((await brief()).id).toBe(work.assignmentId);
      for (const ask of [quiz, () => api.quizzes.start(work.quizId), upload, handIn]) {
        await expect(ask()).rejects.toMatchObject({ code: "LESSON_LOCKED" });
      }
    }
  });

  it("wait for an instructor taking a course they do not teach, brief and all", async () => {
    const as = client();
    await as("ADMIN").courses.update(toId(ANOTHER), {
      lessonsInOrder: true,
      visibility: "CATALOG",
    });

    const api = as("INSTRUCTOR");
    await api.enrollments.selfEnrol(ANOTHER);
    const { quiz, brief, upload, handIn } = requests(api, workOn(ANOTHER));
    for (const ask of [quiz, brief, upload, handIn]) {
      await expect(ask()).rejects.toMatchObject({ code: "LESSON_LOCKED" });
    }
  });

  it("are refused to an instructor of some other course", async () => {
    const { quiz, brief, upload, handIn } = requests(
      client()("INSTRUCTOR"),
      workOn(ANOTHER),
    );
    for (const ask of [quiz, brief, upload, handIn]) {
      await expect(ask()).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
  });
});
