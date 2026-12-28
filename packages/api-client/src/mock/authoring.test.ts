// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  COURSE_SUMMARY_PLACEHOLDER,
  toId,
  type CourseDetail,
} from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * The authoring side, where the damage is structural rather than cosmetic.
 *
 * A builder that leaves a course claiming forty minutes of content it no
 * longer has, or a learner sitting at 67% of a denominator that shrank
 * underneath them, is worse than one that refuses the edit.
 */

/**
 * One client over one store, with a switchable persona.
 *
 * Two MockApiClient instances each call `loadStore()`, and with no
 * sessionStorage in node each builds its own seed — so an edit made through
 * one is invisible to the other. Switching the shared config is what the dev
 * toolbar does in the browser, and it keeps both sides looking at one dataset.
 */
function client() {
  const config = new MockConfigStore({
    persona: "ADMIN",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  const as = (persona: "ADMIN" | "LEARNER") => {
    config.set({ persona });
    return api;
  };
  return { api, as };
}

const SAFETY = "crs_workplace-safety-essentials";
const PRIVACY = "crs_data-privacy-basics";

function unitIds(course: CourseDetail): string[] {
  return course.sections.flatMap((section) => section.units.map((unit) => unit.id));
}

function summed(course: CourseDetail): number {
  return course.sections
    .flatMap((section) => section.units)
    .reduce((sum, unit) => sum + unit.estimatedMinutes, 0);
}

describe("sections", () => {
  it("adds one at the end and numbers it", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const after = await api.sections.create({
      courseId: toId(SAFETY),
      title: "After the shift",
    });

    expect(after.sections.length).toBe(before.sections.length + 1);
    after.sections.forEach((section, index) => {
      expect(section.order, section.title).toBe(index);
    });
    expect(after.sections.at(-1)?.title).toBe("After the shift");
  });

  it("reorders without renumbering anything twice", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const reversed = [...before.sections].reverse().map((section) => section.id);

    const after = await api.sections.reorder({
      courseId: toId(SAFETY),
      sectionIds: reversed.map(toId),
    });

    expect(after.sections.map((section) => section.id)).toEqual(reversed);
    after.sections.forEach((section, index) => {
      expect(section.order).toBe(index);
    });
  });

  it("takes the section's units and their quizzes with it", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const doomed = before.sections.find((section) =>
      section.units.some((unit) => unit.type === "QUIZ"),
    );
    expect(doomed, "a section with a quiz in it").toBeDefined();
    if (!doomed) return;

    const quizUnit = doomed.units.find((unit) => unit.type === "QUIZ");
    const quizId = quizUnit?.content.type === "QUIZ" ? quizUnit.content.quizId : null;
    expect(quizId).not.toBeNull();
    if (!quizId) return;

    await expect(api.quizzes.forAuthor(quizId)).resolves.toBeDefined();

    const after = await api.sections.remove(doomed.id);
    expect(after.sections.some((section) => section.id === doomed.id)).toBe(false);
    await expect(api.quizzes.forAuthor(quizId)).rejects.toThrow();
  });
});

describe("planning the outline", () => {
  it("builds a new course's modules and lessons in one call, as the API does", async () => {
    const { api } = client();
    const created = await api.courses.create({
      title: "Planned course",
      category: "Onboarding",
      stage: null,
      level: null,
      templateId: null,
    });

    const course = await api.sections.plan({
      courseId: toId(created.id),
      modules: [
        {
          id: null,
          title: "Start",
          lessons: [
            { id: null, title: "Welcome", type: "TEXT" },
            { id: null, title: "Check", type: "QUIZ" },
          ],
        },
        {
          id: null,
          title: "Finish",
          lessons: [{ id: null, title: "Tell us", type: "SURVEY" }],
        },
      ],
    });

    expect(course.sections.map((section) => section.title)).toEqual(["Start", "Finish"]);
    expect(
      course.sections.flatMap((section) => section.units.map((unit) => unit.type)),
    ).toEqual(["TEXT", "QUIZ", "SURVEY"]);
    expect(new Set(unitIds(course)).size).toBe(3);
    expect(course.unitCount).toBe(3);
    expect(course.estimatedMinutes).toBe(summed(course));
  });

  it("moves, renames and removes what is there, keeping ids", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const [first, second] = before.sections;
    const kept = first?.units[0];
    if (!first || !second || !kept) throw new Error("The seed changed.");

    const after = await api.sections.plan({
      courseId: toId(SAFETY),
      modules: [
        {
          id: second.id,
          title: "Second, first now",
          lessons: [{ id: kept.id, title: "Moved here", type: "TEXT" }],
        },
      ],
    });

    expect(after.sections.map((section) => [section.id, section.title])).toEqual([
      [second.id, "Second, first now"],
    ]);
    expect(unitIds(after)).toEqual([kept.id]);
    expect(after.sections[0]?.units[0]?.title).toBe("Moved here");
    expect(after.unitCount).toBe(1);
  });
});

describe("units", () => {
  it("keeps the course's unit count and estimate in step", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const section = before.sections[0];
    if (!section) return;

    const after = await api.units.create({
      sectionId: section.id,
      title: "A new lesson",
      type: "TEXT",
    });

    expect(after.unitCount, "unit count follows the outline").toBe(unitIds(after).length);
    expect(after.unitCount).toBe(before.unitCount + 1);
    expect(after.estimatedMinutes, "estimate is summed, never entered").toBe(
      summed(after),
    );

    const created = after.sections
      .flatMap((s) => s.units)
      .find((unit) => unit.title === "A new lesson");
    const removed = await api.units.remove(created?.id ?? "");
    expect(removed.unitCount).toBe(before.unitCount);
    expect(removed.estimatedMinutes).toBe(before.estimatedMinutes);
  });

  it("moves a unit between sections in one call", async () => {
    const { api } = client();
    const before = await api.courses.byId(SAFETY);
    const [first, second] = before.sections;
    if (!first || !second) return;

    const moving = first.units[0];
    if (!moving) return;

    const after = await api.units.reorder({
      sectionId: second.id,
      unitIds: [moving.id, ...second.units.map((unit) => unit.id)].map(toId),
    });

    const target = after.sections.find((s) => s.id === second.id);
    const source = after.sections.find((s) => s.id === first.id);

    expect(target?.units[0]?.id).toBe(moving.id);
    expect(target?.units[0]?.sectionId, "the unit knows where it lives now").toBe(
      second.id,
    );
    expect(source?.units.some((unit) => unit.id === moving.id)).toBe(false);
    expect(unitIds(after).length, "nothing was lost or duplicated").toBe(
      unitIds(before).length,
    );

    for (const section of after.sections) {
      section.units.forEach((unit, index) => {
        expect(unit.order, unit.title).toBe(index);
      });
    }
  });

  it("refuses content of the wrong type", async () => {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const textUnit = course.sections
      .flatMap((section) => section.units)
      .find((unit) => unit.type === "TEXT");
    if (!textUnit) return;

    await expect(
      api.units.update(textUnit.id, { content: { type: "QUIZ", quizId: toId("qz_x") } }),
    ).rejects.toThrow(/QUIZ content on a PAGE lesson/);
  });

  it("reads a page's type off the block it leads with", async () => {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const textUnit = course.sections
      .flatMap((section) => section.units)
      .find((unit) => unit.type === "TEXT");
    if (textUnit?.content.type !== "PAGE") return;

    const after = await api.units.update(textUnit.id, {
      content: {
        type: "PAGE",
        blocks: [
          ...textUnit.content.blocks,
          {
            id: toId("added_audio"),
            kind: "AUDIO",
            fileUrl: "/media/sample-lesson.mp3",
            durationSeconds: 120,
            transcript: null,
            requiredPercent: null,
          },
        ],
      },
    });
    const updated = after.sections
      .flatMap((section) => section.units)
      .find((unit) => unit.id === textUnit.id);
    expect(
      updated?.type,
      "a reading page with a recording added is an audio lesson",
    ).toBe("AUDIO");
  });

  it("recalculates enrolment progress when the denominator changes", async () => {
    const { api, as } = client();

    const before = await as("LEARNER").enrollments.forCourse(
      "workplace-safety-essentials",
    );
    expect(before, "the learner is enrolled").not.toBeNull();

    const course = await as("ADMIN").courses.byId(SAFETY);
    const section = course.sections[0];
    if (!section) return;

    await api.units.create({
      sectionId: section.id,
      title: "An extra lesson",
      type: "TEXT",
    });

    const after = await as("LEARNER").enrollments.forCourse(
      "workplace-safety-essentials",
    );
    expect(
      after?.enrollment.unitsRemaining,
      "a unit added under a learner is one they now have left",
    ).toBe((before?.enrollment.unitsRemaining ?? 0) + 1);
    expect(after?.enrollment.progressPercent).toBeLessThan(
      before?.enrollment.progressPercent ?? 100,
    );
  });
});

describe("publish checks", () => {
  it("blocks a course whose unit is still the placeholder", async () => {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const section = course.sections[0];
    if (!section) return;

    const clean = await api.courses.publishCheck(SAFETY);
    expect(clean.issues.some((issue) => issue.code === "EMPTY_UNIT")).toBe(false);

    const after = await api.units.create({
      sectionId: section.id,
      title: "Untouched",
      type: "TEXT",
    });
    const created = after.sections
      .flatMap((s) => s.units)
      .find((unit) => unit.title === "Untouched");

    const blocked = await api.courses.publishCheck(SAFETY);
    const issue = blocked.issues.find((item) => item.code === "EMPTY_UNIT");
    expect(issue, "a placeholder unit is flagged").toBeDefined();
    expect(issue?.blocking).toBe(true);
    expect(issue?.unitId, "the issue says where to go and fix it").toBe(created?.id);
    const placeholder =
      created?.content.type === "PAGE" ? created.content.blocks[0]?.id : undefined;
    expect(issue?.blockId, "and which block of it, so it opens there").toBe(placeholder);
    expect(placeholder).toBeDefined();
    expect(blocked.canPublish).toBe(false);

    await api.units.update(created?.id ?? "", {
      content: {
        type: "PAGE",
        blocks: [
          {
            id: toId("written"),
            kind: "TEXT",
            style: "PLAIN",
            html: "<p>Actually written now.</p>",
          },
        ],
      },
    });
    const fixed = await api.courses.publishCheck(SAFETY);
    expect(fixed.issues.some((item) => item.code === "EMPTY_UNIT")).toBe(false);
  });

  it("will not publish while a blocking issue stands", async () => {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const section = course.sections[0];
    if (!section) return;

    await api.units.create({ sectionId: section.id, title: "Untouched", type: "TEXT" });
    await expect(api.courses.publish(SAFETY)).rejects.toThrow(/checklist/);
  });

  /*
   * The checklist is the API's, not one the mock keeps for itself (DECISIONS
   * 288). Each case below is one the mock's old list answered differently, so
   * these fail if the mock ever goes back to its own.
   */
  describe("is the API's checklist", () => {
    async function aQuiz() {
      const { api } = client();
      const course = await api.courses.byId(SAFETY);
      const unit = course.sections
        .flatMap((section) => section.units)
        .find((candidate) => candidate.type === "QUIZ");
      const quizId = unit?.content.type === "QUIZ" ? unit.content.quizId : null;
      if (!unit || !quizId) throw new Error("the seed has a quiz on this course");
      const quiz = await api.quizzes.forAuthor(quizId);
      const save = (questions: typeof quiz.questions) =>
        api.quizzes.save({ ...quiz, quizId: quiz.id, questions });
      return { api, unitId: unit.id, quiz, save };
    }

    it("lets a short summary through, and stops only the placeholder", async () => {
      const { api } = client();

      // The old list blocked anything under 20 characters.
      await api.courses.update(SAFETY, { summary: "Stay safe at work." });
      const short = await api.courses.publishCheck(SAFETY);
      expect(short.issues.some((issue) => issue.code === "NO_SUMMARY")).toBe(false);

      await api.courses.update(SAFETY, { summary: COURSE_SUMMARY_PLACEHOLDER });
      const unwritten = await api.courses.publishCheck(SAFETY);
      const issue = unwritten.issues.find((item) => item.code === "NO_SUMMARY");
      expect(issue, "a summary nobody wrote is flagged").toBeDefined();
      expect(issue?.blocking).toBe(true);
      expect(issue?.message).toBe(
        "Write a summary — it is what people read in the catalogue.",
      );
    });

    it("blocks a quiz question still holding the words it was added with", async () => {
      const { api, unitId, quiz, save } = await aQuiz();
      const [first, ...rest] = quiz.questions;
      if (!first) throw new Error("the seed quiz has questions");

      // The old list looked only at whether a quiz had any questions at all.
      await save([{ ...first, prompt: "New question" }, ...rest]);
      const check = await api.courses.publishCheck(SAFETY);
      const issue = check.issues.find(
        (item) => item.code === "EMPTY_UNIT" && item.unitId === unitId,
      );
      expect(issue, "a starter question is flagged on its lesson").toBeDefined();
      expect(issue?.blocking).toBe(true);
      expect(issue?.message).toMatch(/still has the words it was added with/);
      expect(check.canPublish).toBe(false);
    });

    it("calls a quiz with no questions empty, as the API does", async () => {
      const { api, unitId, save } = await aQuiz();

      // The old list called this QUIZ_WITHOUT_CORRECT_ANSWER.
      await save([]);
      const check = await api.courses.publishCheck(SAFETY);
      const forUnit = check.issues.filter((item) => item.unitId === unitId);
      expect(forUnit.map((item) => item.code)).toContain("EMPTY_UNIT");
      expect(forUnit.map((item) => item.code)).not.toContain(
        "QUIZ_WITHOUT_CORRECT_ANSWER",
      );
      expect(forUnit.find((item) => item.code === "EMPTY_UNIT")?.message).toMatch(
        /is a quiz with no questions/,
      );
    });
  });
});

describe("deleting a course", () => {
  it("deletes one nobody is enrolled on, and takes it out of the paths it was in", async () => {
    const { api } = client();
    const course = await api.courses.create({
      title: "A Spare Draft",
      category: "Compliance",
      templateId: null,
    });
    await api.sections.create({ courseId: course.id, title: "Part one" });
    const path = await api.paths.save({
      pathId: null,
      title: "With the spare draft",
      description: "",
      courseIds: [toId(SAFETY), course.id],
      enforceOrder: false,
      certificateTemplateId: null,
    });

    expect(await api.courses.deleteCheck(course.id)).toMatchObject({
      enrolments: 0,
      paths: 1,
      canDelete: true,
    });

    await api.courses.remove(course.id);

    await expect(api.courses.byId(course.id)).rejects.toThrow();
    const paths = await api.paths.list();
    expect(paths.find((item) => item.id === path.id)?.courseIds).toEqual([SAFETY]);
  });

  it("refuses one somebody is enrolled on, and leaves it as it was", async () => {
    const { api } = client();
    const check = await api.courses.deleteCheck(SAFETY);

    expect(check.enrolments).toBeGreaterThan(0);
    expect(check.canDelete).toBe(false);
    await expect(api.courses.remove(SAFETY)).rejects.toThrow(/Archive it instead/);
    expect((await api.courses.byId(SAFETY)).id).toBe(SAFETY);
  });
});

describe("the dashboard", () => {
  it("counts active learners out of learners, not out of everybody", async () => {
    const { api } = client();
    const dashboard = await api.reports.dashboard();

    expect(dashboard.totalLearners).toBeGreaterThan(0);
    expect(
      dashboard.activeLearners30Days,
      "a share of a population cannot exceed it",
    ).toBeLessThanOrEqual(dashboard.totalLearners);
  });

  it("counts on the marking card what the grading screen lists", async () => {
    const { api } = client();
    const dashboard = await api.reports.dashboard();
    const submissions = await api.assignments.gradingQueue();
    const answers = await api.quizzes.markingQueue();

    // The seed has written answers waiting, which is the case the card used
    // to leave out: it read 3 above a queue of 5.
    expect(answers.total).toBeGreaterThan(0);

    const card = dashboard.actions.find(
      (action) => action.kind === "SUBMISSIONS_TO_GRADE",
    );
    expect(card?.count).toBe(submissions.total + answers.total);
  });

  it("shows the same five cards the API does, including the empty ones", async () => {
    const { api } = client();
    const dashboard = await api.reports.dashboard();

    // The API always returns all five, with a neutral tone at zero. The mock
    // used to drop the zeros, so the two backends drew different dashboards.
    expect(dashboard.actions.map((action) => action.kind)).toEqual([
      "OVERDUE_LEARNERS",
      "SUBMISSIONS_TO_GRADE",
      "DRAFT_COURSES",
      "EXPIRING_CERTIFICATES",
      "PENDING_INVITES",
    ]);
  });

  it("gives every action card somewhere to go", async () => {
    const { api } = client();
    const dashboard = await api.reports.dashboard();

    expect(dashboard.actions.length).toBeGreaterThan(0);
    for (const action of dashboard.actions) {
      expect(action.href, action.label).toMatch(/^\//);
      expect(action.actionLabel.length, action.label).toBeGreaterThan(0);
    }
  });
});

describe("quiz authoring", () => {
  it("hands the author the answer key the learner never sees", async () => {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const quizUnit = course.sections
      .flatMap((section) => section.units)
      .find((unit) => unit.type === "QUIZ");
    const quizId = quizUnit?.content.type === "QUIZ" ? quizUnit.content.quizId : null;
    if (!quizId) return;

    const authored = await api.quizzes.forAuthor(quizId);
    const forLearner = await api.quizzes.forLearner(quizId);

    expect(JSON.stringify(authored)).toContain("correctOptionId");
    expect(JSON.stringify(forLearner)).not.toContain("correctOptionId");
  });

  it("throws away attempts against questions that have changed", async () => {
    const { api, as } = client();
    // The privacy quiz is the one the signed-in learner has actually sat.
    const course = await api.courses.byId(PRIVACY);
    const quizUnit = course.sections
      .flatMap((section) => section.units)
      .find((unit) => unit.type === "QUIZ");
    const quizId = quizUnit?.content.type === "QUIZ" ? quizUnit.content.quizId : null;
    if (!quizId) return;

    const quiz = await api.quizzes.forAuthor(quizId);

    // `attempts` is scoped to whoever is asking, and the seeded attempts on
    // this quiz belong to learners — an admin sees an empty list, and the
    // assertion would pass while proving nothing.
    const before = await as("LEARNER").quizzes.attempts(quizId);
    expect(before.length, "somebody has attempted this quiz").toBeGreaterThan(0);

    await as("ADMIN").quizzes.save({
      quizId: quiz.id,
      title: quiz.title,
      passMark: quiz.passMark,
      timeLimitSeconds: quiz.timeLimitSeconds,
      attemptsAllowed: quiz.attemptsAllowed,
      shuffleQuestions: quiz.shuffleQuestions,
      feedbackMode: quiz.feedbackMode,
      questions: quiz.questions.slice(0, 1),
    });

    const after = await as("LEARNER").quizzes.attempts(quizId);
    expect(after.length, "a mark against questions that changed is meaningless").toBe(0);
  });
});

/*
 * A page the API refuses, the mock refuses too: the two run one check
 * (`findPageProblem`). The mock used to check only the content type, so a
 * save could pass in the demo and fail for real. DECISIONS 288.
 */
describe("page checks, as the API's", () => {
  async function aPageLesson() {
    const { api } = client();
    const course = await api.courses.byId(SAFETY);
    const unit = course.sections
      .flatMap((section) => section.units)
      .find((candidate) => candidate.content.type === "PAGE");
    if (!unit) throw new Error("The course has no page lesson.");
    return { api, unitId: unit.id };
  }

  const text = (id: string) => ({
    id: toId(id),
    kind: "TEXT" as const,
    style: "PLAIN" as const,
    html: "<p>Written.</p>",
  });

  it("refuses two blocks with one id", async () => {
    const { api, unitId } = await aPageLesson();
    await expect(
      api.units.update(unitId, {
        content: { type: "PAGE", blocks: [text("same"), text("same")] },
      }),
    ).rejects.toMatchObject({
      fieldErrors: { "content.blocks.1.id": ["Two blocks on this page share an id."] },
    });
  });

  it("refuses a practice question whose right answer is not an option", async () => {
    const { api, unitId } = await aPageLesson();
    await expect(
      api.units.update(unitId, {
        content: {
          type: "PAGE",
          blocks: [
            {
              id: toId("practice"),
              kind: "QUESTION",
              image: null,
              question: {
                id: toId("q"),
                type: "SINGLE",
                prompt: "Which is right?",
                points: 1,
                explanation: null,
                options: [
                  { id: toId("o1"), text: "This one" },
                  { id: toId("o2"), text: "That one" },
                ],
                correctOptionId: toId("o9"),
              },
            },
          ],
        },
      }),
    ).rejects.toMatchObject({
      fieldErrors: { "content.blocks.0.question": ["Pick which option is right."] },
    });
  });
});

/* ---- phase 2: templates, chosen lessons, publish and assign (DECISIONS 302) */

describe("starting from a template", () => {
  it("makes the self-paced outline, ending in a quiz, as a draft", async () => {
    const { api } = client();
    const { course, pathId } = await api.courses.createFromTemplate({
      template: "SELF_PACED",
      title: "Handling Returns",
    });

    expect(pathId).toBeNull();
    expect(course).toMatchObject({
      status: "DRAFT",
      category: "General",
      completionRule: "ALL_UNITS",
      unitCount: 3,
    });
    expect(course.sections.map((section) => section.title)).toEqual([
      "Introduction",
      "The essentials",
      "Check your understanding",
    ]);
    expect(course.sections.at(-1)?.units[0]?.type).toBe("QUIZ");
    expect((await api.courses.publishCheck(course.id)).canPublish).toBe(false);
  });

  it("makes onboarding in order, due in two weeks, with a path to carry on in", async () => {
    const { api } = client();
    const { course, pathId } = await api.courses.createFromTemplate({
      template: "ONBOARDING",
      title: "Starting Here",
    });

    expect(course).toMatchObject({ lessonsInOrder: true, dueInDays: 14, unitCount: 5 });
    expect(pathId).not.toBeNull();
    const path = await api.paths.byId(pathId ?? "");
    expect(path.enforceOrder).toBe(true);
    expect(path.courseIds).toEqual([course.id]);
  });
});

describe("publishing and assigning in one step", () => {
  /** A draft with one written lesson and a summary. */
  async function readyDraft(api: MockApiClient): Promise<string> {
    const course = await api.courses.create({
      title: "Given Out",
      category: "Compliance",
      templateId: null,
    });
    await api.courses.update(course.id, { summary: "Written by a person." });
    const withSection = await api.sections.create({ courseId: course.id, title: "One" });
    const withUnit = await api.units.create({
      sectionId: withSection.sections[0]!.id,
      title: "Read me",
      type: "TEXT",
    });
    await api.units.update(withUnit.sections[0]!.units[0]!.id, {
      content: {
        type: "PAGE",
        blocks: [{ id: toId("t"), kind: "TEXT", style: "PLAIN", html: "<p>Done.</p>" }],
      },
    });
    return course.id;
  }

  it("publishes and enrols, and counts who will be emailed", async () => {
    const { api } = client();
    const courseId = await readyDraft(api);
    const people = (await api.users.list({ role: "LEARNER" })).items
      .filter((user) => user.status === "ACTIVE")
      .slice(0, 2);

    const result = await api.courses.publish(courseId, {
      assign: { userIds: people.map((user) => user.id), groupIds: [], dueAt: null },
    });

    expect(result.course.status).toBe("PUBLISHED");
    expect(result.enrolledCount).toBe(2);
    expect(result.emailCount).toBe(2);
  });

  it("publishes nothing when there is nobody to give it to", async () => {
    const { api } = client();
    const courseId = await readyDraft(api);

    await expect(
      api.courses.publish(courseId, {
        assign: { userIds: [], groupIds: [], dueAt: null },
      }),
    ).rejects.toThrow(/one person/);
    expect((await api.courses.byId(courseId)).status).toBe("DRAFT");
  });
});

describe("the chosen lessons rule", () => {
  it("finishes a learner whose only unfinished lessons are unticked", async () => {
    const { api, as } = client();
    const course = await api.courses.byId(SAFETY);
    const units = course.sections.flatMap((section) => section.units);
    const before = await as("LEARNER").enrollments.forCourse(
      "workplace-safety-essentials",
    );
    expect(before?.enrollment.status).not.toBe("COMPLETED");

    // Untick everything but the first lesson, and finish that one.
    as("ADMIN");
    for (const unit of units.slice(1)) {
      await api.units.update(unit.id, { countsTowardCompletion: false });
    }
    await api.courses.update(SAFETY, { completionRule: "CHOSEN_UNITS" });
    const learnerApi = as("LEARNER");
    const enrolment = await learnerApi.enrollments.forCourse(
      "workplace-safety-essentials",
    );
    await learnerApi.progress.completeUnit({
      enrollmentId: enrolment!.enrollment.id,
      unitId: units[0]!.id,
    });

    const after = await learnerApi.enrollments.forCourse("workplace-safety-essentials");
    expect(after?.enrollment.status).toBe("COMPLETED");
    expect(after?.enrollment.progressPercent).toBe(100);
  });
});
