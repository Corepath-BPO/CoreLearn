import { createOwnerClient, hashPassword, type PrismaClient } from "@corelearn/database";

import { DEMO_PASSWORD } from "./app-fixture.js";

/**
 * A small organisation with one course, built for the write-path tests.
 *
 * The seeded Northwind dataset is deliberately not used here. These tests
 * complete units, pass quizzes and award points — they change things — and
 * running them against the shared demo data would mean each one depends on
 * what the last one did to it, and on nobody having clicked around in the
 * browser first.
 *
 * The course is shaped to exercise the rules rather than to look realistic:
 * one unit of each completion criterion that can actually be checked, and a
 * completion rule that needs the quiz passed as well as the units finished.
 */

export type LearningFixture = {
  owner: PrismaClient;
  tenantId: string;
  host: string;
  learnerEmail: string;
  otherLearnerEmail: string;
  instructorEmail: string;
  otherInstructorEmail: string;
  adminEmail: string;
  courseId: string;
  courseSlug: string;
  textUnitId: string;
  videoUnitId: string;
  quizUnitId: string;
  quizId: string;
  /** Correct answer for the single-choice question. */
  rightOptionId: string;
  wrongOptionId: string;
  questionId: string;
  /**
   * Records a lesson as opened some time ago — an hour, unless told — so the
   * watched time a report claims is not cut back for arriving too soon. What
   * a video can be credited with is bounded by real time since the lesson
   * opened (DECISIONS 268), and tests are not going to wait it out.
   */
  openedAgo: (enrollmentId: string, unitId: string, seconds?: number) => Promise<void>;
  cleanUp: () => Promise<void>;
};

const SLUG = "fixture-academy";

/** The video block on the "Watch this" page, for reporting a position against. */
export const VIDEO_BLOCK_ID = "video_b1";

export async function buildLearningFixture(): Promise<LearningFixture> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");

  const owner = createOwnerClient({ connectionString: url });

  // Start from nothing, so a previous crashed run cannot leave rows behind
  // that change what these tests see.
  await owner.tenant.deleteMany({ where: { slug: SLUG } });

  const tenant = await owner.tenant.create({
    data: {
      name: "Fixture Academy",
      slug: SLUG,
      productName: null,
      logoUrl: null,
      markUrl: null,
      brandColor: "#7bc043",
      // Low enough that one unit of the fixture course meets it, so the
      // streak tests have something to assert.
      weeklyGoalMinutes: 5,
      gamificationEnabled: true,
      leaderboardsEnabled: true,
      selfEnrolmentEnabled: true,
      certificateExpiryRemindersDays: 30,
    },
    select: { id: true },
  });

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const person = (email: string, firstName: string) => ({
    tenantId: tenant.id,
    email,
    firstName,
    lastName: "Fixture",
    avatarUrl: null,
    passwordHash,
    role: "LEARNER" as const,
    status: "ACTIVE" as const,
    department: null,
    location: null,
    hireDate: null,
    reduceMotion: false,
    theme: "system" as const,
    leaderboardOptIn: true,
    notifyCourseAssigned: true,
    notifyDueSoon: true,
    notifyOverdue: true,
    notifySubmissionGraded: true,
    notifyCertificateEarned: true,
    notifyWeeklySummary: false,
    lastActiveAt: null,
  });

  await owner.user.createMany({
    data: [
      person("ada@fixture.example", "Ada"),
      person("bo@fixture.example", "Bo"),
      // An instructor who teaches nothing, so "may edit a course" and "may
      // edit *this* course" can be told apart, and an admin for the screens
      // that need one.
      { ...person("cleo@fixture.example", "Cleo"), role: "INSTRUCTOR" as const },
      { ...person("dev@fixture.example", "Dev"), role: "INSTRUCTOR" as const },
      { ...person("eve@fixture.example", "Eve"), role: "ADMIN" as const },
    ],
  });

  // Every organisation has an owner; here, the administrator.
  const eve = await owner.user.findFirstOrThrow({
    where: { tenantId: tenant.id, email: "eve@fixture.example" },
    select: { id: true },
  });
  await owner.tenant.update({ where: { id: tenant.id }, data: { ownerId: eve.id } });

  const course = await owner.course.create({
    data: {
      tenantId: tenant.id,
      title: "Fixture Course",
      slug: "fixture-course",
      summary: "Exists to be completed by a test.",
      description: "",
      coverImageUrl: null,
      category: "Compliance",
      status: "PUBLISHED",
      visibility: "CATALOG",
      estimatedMinutes: 25,
      unitCount: 3,
      // Needs the quiz passed as well as every unit finished, which is the
      // rule that makes "all units done" and "course complete" differ.
      completionRule: "ALL_UNITS_AND_PASS_QUIZZES",
      certificateTemplateId: null,
      dueInDays: null,
      sections: {
        create: {
          tenantId: tenant.id,
          title: "The only section",
          order: 0,
        },
      },
    },
    select: { id: true, sections: { select: { id: true } } },
  });

  const sectionId = course.sections[0]!.id;

  const unit = (
    title: string,
    order: number,
    type: "TEXT" | "VIDEO" | "QUIZ",
    content: object,
    completionCriteria: object,
  ) => ({
    tenantId: tenant.id,
    sectionId,
    title,
    order,
    type,
    estimatedMinutes: 5,
    content,
    completionCriteria,
  });

  const text = await owner.unit.create({
    data: unit(
      "Read this",
      0,
      "TEXT",
      {
        type: "PAGE",
        blocks: [{ id: "text_b1", kind: "TEXT", style: "PLAIN", html: "<p>Words.</p>" }],
      },
      {
        kind: "REACHED_END",
      },
    ),
    select: { id: true },
  });

  const video = await owner.unit.create({
    data: unit(
      "Watch this",
      1,
      "VIDEO",
      {
        type: "PAGE",
        blocks: [
          {
            id: VIDEO_BLOCK_ID,
            kind: "VIDEO",
            playbackUrl: "https://example.org/stream.m3u8",
            durationSeconds: 100,
            captionsUrl: null,
            transcript: null,
            requiredPercent: 90,
          },
        ],
      },
      { kind: "REACHED_END" },
    ),
    select: { id: true },
  });

  const quizUnit = await owner.unit.create({
    data: unit(
      "Answer this",
      2,
      "QUIZ",
      { type: "QUIZ", quizId: "placeholder" },
      {
        kind: "PASSED_QUIZ",
      },
    ),
    select: { id: true },
  });

  const quiz = await owner.quiz.create({
    data: {
      tenantId: tenant.id,
      unitId: quizUnit.id,
      title: "Fixture Quiz",
      passMark: 50,
      timeLimitSeconds: null,
      // Two attempts, so the limit can be tested without a long loop.
      attemptsAllowed: 2,
      shuffleQuestions: false,
      feedbackMode: "AFTER_SUBMIT",
    },
    select: { id: true },
  });

  // The unit's content names its quiz, so it has to be written back once the
  // quiz exists.
  await owner.unit.update({
    where: { id: quizUnit.id },
    data: { content: { type: "QUIZ", quizId: quiz.id } },
  });

  const rightOptionId = "opt_right";
  const wrongOptionId = "opt_wrong";

  const question = await owner.question.create({
    data: {
      quizId: quiz.id,
      tenantId: tenant.id,
      order: 0,
      type: "SINGLE",
      prompt: "Which one is right?",
      explanation: "The right one.",
      points: 10,
      body: {
        options: [
          { id: rightOptionId, text: "This one" },
          { id: wrongOptionId, text: "Not this one" },
        ],
        correctOptionId: rightOptionId,
      },
    },
    select: { id: true },
  });

  return {
    owner,
    tenantId: tenant.id,
    host: `${SLUG}.corelearn.app`,
    learnerEmail: "ada@fixture.example",
    otherLearnerEmail: "bo@fixture.example",
    instructorEmail: "cleo@fixture.example",
    otherInstructorEmail: "dev@fixture.example",
    adminEmail: "eve@fixture.example",
    courseId: course.id,
    courseSlug: "fixture-course",
    textUnitId: text.id,
    videoUnitId: video.id,
    quizUnitId: quizUnit.id,
    quizId: quiz.id,
    rightOptionId,
    wrongOptionId,
    questionId: question.id,
    openedAgo: async (enrollmentId, unitId, seconds = 3600) => {
      const openedAt = new Date(Date.now() - seconds * 1000);
      await owner.unitProgress.upsert({
        where: { enrollmentId_unitId: { enrollmentId, unitId } },
        create: {
          enrollmentId,
          unitId,
          tenantId: tenant.id,
          status: "IN_PROGRESS",
          openedAt,
        },
        update: { openedAt, watchCreditedAt: null },
      });
    },
    cleanUp: async () => {
      await owner.tenant.deleteMany({ where: { slug: SLUG } });
      await owner.$disconnect();
    },
  };
}
