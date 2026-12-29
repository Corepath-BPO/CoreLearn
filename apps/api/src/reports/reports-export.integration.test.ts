import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Exporting a report is a decision the server makes (DECISIONS 316, which
 * supersedes 263's "the one switch the API cannot enforce"): `report:export`
 * and the organisation's `reportsExport` feature are checked on a CSV the API
 * builds, rather than on a button hidden in the browser. COR-6.
 */

let app: INestApplication;
let fixture: LearningFixture;
let eve: string;
let cleo: string;
let ada: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

const EXPORT = "/api/v1/reports/learner-progress/export?range=30d";

const setExport = (on: boolean) =>
  fixture.owner.tenant.update({
    where: { id: fixture.tenantId },
    data: { featuresDisabled: on ? [] : ["reportsExport"] },
  });

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  eve = await signIn(fixture.adminEmail);
  cleo = await signIn(fixture.instructorEmail);
  ada = await signIn(fixture.learnerEmail);
});

afterAll(async () => {
  await setExport(true);
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(() => setExport(true));

describe("exporting a report", () => {
  it("gives an administrator a CSV when the feature is on", async () => {
    const response = await api().get(EXPORT).set("Cookie", eve).expect(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("is refused with FEATURE_OFF when the organisation's export is switched off", async () => {
    await setExport(false);
    const response = await api().get(EXPORT).set("Cookie", eve).expect(403);
    expect(response.body.code).toBe("FEATURE_OFF");
  });

  it("is refused to somebody who may view reports but not export them", async () => {
    // An instructor holds report:view and not report:export.
    await api()
      .get("/api/v1/reports/learner-progress?range=30d")
      .set("Cookie", cleo)
      .expect(200);
    await api().get(EXPORT).set("Cookie", cleo).expect(403);
  });

  it("is refused to a learner", async () => {
    await api().get(EXPORT).set("Cookie", ada).expect(403);
  });

  it("holds the rows the report shows, as a file to save", async () => {
    const view = await api()
      .get("/api/v1/reports/learner-progress?range=30d")
      .set("Cookie", eve)
      .expect(200);
    const response = await api().get(EXPORT).set("Cookie", eve).expect(200);
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="learner-progress-30d.csv"',
    );
    const text = response.text;
    expect(text.charCodeAt(0)).toBe(0xfeff);
    const lines = text.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe("First name,Last name,Email,Groups,Assigned,Finished");
    expect(lines).toHaveLength(1 + (view.body as unknown[]).length);
    for (const row of view.body as { user: { email: string } }[]) {
      expect(text).toContain(row.user.email);
    }
  });

  it("exports the course report too, behind the same two checks", async () => {
    const path = "/api/v1/reports/course-completion/export?range=12m";
    const response = await api().get(path).set("Cookie", eve).expect(200);
    expect(response.text.slice(1).split("\r\n")[0]).toMatch(/^Course,Category,Enrolled,/);
    await api().get(path).set("Cookie", cleo).expect(403);
    await setExport(false);
    const off = await api().get(path).set("Cookie", eve).expect(403);
    expect(off.body.code).toBe("FEATURE_OFF");
  });

  it("leaves viewing the reports alone when export is off", async () => {
    await setExport(false);
    await api()
      .get("/api/v1/reports/learner-progress?range=30d")
      .set("Cookie", eve)
      .expect(200);
    await api()
      .get("/api/v1/reports/course-completion?range=30d")
      .set("Cookie", eve)
      .expect(200);
  });
});
