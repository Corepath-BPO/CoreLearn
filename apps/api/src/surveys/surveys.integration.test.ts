import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  CourseDetailSchema,
  SurveyResultsSchema,
  type SurveyContent,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Surveys: answered once, totalled for whoever runs the course, and — when
 * anonymous — kept without the name. DECISIONS 217.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let dev: string;
let ada: string;
let bo: string;
let unitId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    patch: (url: string) =>
      agent.patch(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

const SURVEY: SurveyContent = {
  type: "SURVEY",
  anonymous: false,
  questions: [
    {
      id: "rate",
      type: "RATING",
      prompt: "How useful was it?",
      required: true,
      lowLabel: "Not",
      highLabel: "Very",
    },
    {
      id: "pick",
      type: "SINGLE",
      prompt: "Which part helped most?",
      required: false,
      options: [
        { id: "a", text: "The videos" },
        { id: "b", text: "The quiz" },
      ],
    },
    { id: "say", type: "TEXT", prompt: "Anything else?", required: false },
  ],
};

async function setSurvey(content: SurveyContent): Promise<void> {
  await api()
    .patch(`/api/v1/units/${unitId}`)
    .set("Cookie", admin)
    .send({ content })
    .expect(200);
}

function answer(cookie: string, answers: unknown[]) {
  return api()
    .post("/api/v1/surveys/responses")
    .set("Cookie", cookie)
    .send({ unitId, answers });
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  dev = await signIn(fixture.otherInstructorEmail);
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);

  const section = await fixture.owner.section.findFirstOrThrow({
    where: { courseId: fixture.courseId },
    select: { id: true },
  });
  const created = await api()
    .post("/api/v1/units")
    .set("Cookie", admin)
    .send({ sectionId: section.id, title: "What did you think?", type: "SURVEY" })
    .expect(201);
  const unit = CourseDetailSchema.parse(created.body)
    .sections.flatMap((s) => s.units)
    .find((candidate) => candidate.type === "SURVEY");
  unitId = unit!.id;
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.surveyResponse.deleteMany({ where: { unitId } });
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await setSurvey(SURVEY);
  for (const cookie of [ada, bo]) {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", cookie)
      .expect(200);
  }
});

describe("a new survey lesson", () => {
  it("starts with a question worth keeping, and is finished by sending answers", async () => {
    const unit = await fixture.owner.unit.findUniqueOrThrow({
      where: { id: unitId },
      select: { completionCriteria: true },
    });
    expect(unit.completionCriteria).toEqual({ kind: "SUBMITTED" });
  });
});

describe("answering", () => {
  it("is once, and finishes the lesson", async () => {
    await answer(ada, [{ type: "RATING", questionId: "rate", value: 4 }]).expect(204);

    const progress = await fixture.owner.unitProgress.findFirstOrThrow({
      where: { unitId, enrollment: { user: { email: fixture.learnerEmail } } },
      select: { status: true },
    });
    expect(progress.status).toBe("COMPLETED");

    const again = await answer(ada, [{ type: "RATING", questionId: "rate", value: 2 }]);
    expect(again.status).toBe(409);
  });

  it("needs the required questions answered, in the shape they ask", async () => {
    const missing = await answer(ada, [{ type: "TEXT", questionId: "say", text: "Hi" }]);
    expect(missing.status).toBe(422);
    expect(missing.body.message).toContain("How useful was it?");

    const wrongChoice = await answer(ada, [
      { type: "RATING", questionId: "rate", value: 3 },
      { type: "SINGLE", questionId: "pick", optionId: "nope" },
    ]);
    expect(wrongChoice.status).toBe(422);
  });

  it("is the only way to finish it", async () => {
    const enrollment = await fixture.owner.enrollment.findFirstOrThrow({
      where: { courseId: fixture.courseId, user: { email: fixture.learnerEmail } },
      select: { id: true },
    });
    const complete = () =>
      api()
        .post("/api/v1/progress/complete")
        .set("Cookie", ada)
        .send({ enrollmentId: enrollment.id, unitId, completed: true });

    expect((await complete()).status).toBe(422);
    await answer(ada, [{ type: "RATING", questionId: "rate", value: 5 }]).expect(204);
    // The player's follow-up, for the celebration, goes through afterwards.
    expect((await complete()).status).toBe(200);
  });
});

describe("the results", () => {
  it("total the answers and, on a named survey, say who gave them", async () => {
    await answer(ada, [
      { type: "RATING", questionId: "rate", value: 4 },
      { type: "SINGLE", questionId: "pick", optionId: "a" },
      { type: "TEXT", questionId: "say", text: "More of this." },
    ]).expect(204);
    await answer(bo, [{ type: "RATING", questionId: "rate", value: 2 }]).expect(204);

    const response = await api()
      .get(`/api/v1/surveys/${unitId}/results`)
      .set("Cookie", admin)
      .expect(200);
    const results = SurveyResultsSchema.parse(response.body);

    expect(results.responseCount).toBe(2);
    const rating = results.questions.find((q) => q.questionId === "rate");
    expect(rating).toMatchObject({ type: "RATING", average: 3, counts: [0, 1, 0, 1, 0] });
    const pick = results.questions.find((q) => q.questionId === "pick");
    expect(pick).toMatchObject({ answered: 1 });
    const said = results.questions.find((q) => q.questionId === "say");
    expect(said?.type === "TEXT" && said.answers[0]?.by?.firstName).toBe("Ada");
    expect(results.respondents).toHaveLength(2);
  });

  it("keep no name on an anonymous survey", async () => {
    await setSurvey({ ...SURVEY, anonymous: true });
    await answer(ada, [
      { type: "RATING", questionId: "rate", value: 5 },
      { type: "TEXT", questionId: "say", text: "Quietly great." },
    ]).expect(204);

    const stored = await fixture.owner.surveyResponse.findFirstOrThrow({
      where: { unitId },
      select: { userId: true },
    });
    expect(stored.userId).toBeNull();

    const response = await api()
      .get(`/api/v1/surveys/${unitId}/results`)
      .set("Cookie", admin)
      .expect(200);
    const results = SurveyResultsSchema.parse(response.body);
    expect(results.respondents).toBeNull();
    const said = results.questions.find((q) => q.questionId === "say");
    expect(said?.type === "TEXT" && said.answers[0]?.by).toBeNull();
  });

  it("are not for an instructor who does not teach the course, nor a learner", async () => {
    await api().get(`/api/v1/surveys/${unitId}/results`).set("Cookie", dev).expect(403);
    await api().get(`/api/v1/surveys/${unitId}/results`).set("Cookie", ada).expect(403);
  });
});
