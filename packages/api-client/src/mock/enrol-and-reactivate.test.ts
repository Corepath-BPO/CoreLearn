// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * Two places the mock said yes where the API says no (COR-29 F06, F07).
 *
 * The mock is what the webapp is built and tested against, so a screen that
 * offers something the API refuses looked fine until it was live.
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

async function courseWhere(
  api: MockApiClient,
  match: (c: { status: string; visibility: string }) => boolean,
) {
  const course = (await api.courses.list({ limit: 100 })).items.find(match);
  expect(course, "a seeded course to try").toBeDefined();
  return toId(course?.id ?? "");
}

describe("joining a course from the catalog", () => {
  it("is refused when the organisation has turned self-enrolment off", async () => {
    const { api, as } = client();
    const courseId = await courseWhere(
      api,
      (c) => c.status === "PUBLISHED" && c.visibility === "CATALOG",
    );
    const tenant = await api.settings.tenant();
    await api.settings.updateTenant({
      settings: { ...tenant.settings, selfEnrolmentEnabled: false },
    });

    await expect(as("LEARNER").enrollments.selfEnrol(courseId)).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });
  });

  it("is refused for a course that is not published", async () => {
    const { api, as } = client();
    const courseId = await courseWhere(api, (c) => c.status !== "PUBLISHED");

    await expect(as("LEARNER").enrollments.selfEnrol(courseId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("is refused for a published course that is not in the catalog", async () => {
    const { api, as } = client();
    const courseId = await courseWhere(
      api,
      (c) => c.status === "PUBLISHED" && c.visibility !== "CATALOG",
    );

    await expect(as("LEARNER").enrollments.selfEnrol(courseId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("still works for a catalog course when self-enrolment is on", async () => {
    const { api, as } = client();
    const courseId = await courseWhere(
      api,
      (c) => c.status === "PUBLISHED" && c.visibility === "CATALOG",
    );

    const enrolled = await as("LEARNER").enrollments.selfEnrol(courseId);
    expect(enrolled.course.id).toBe(courseId);

    // "Add to my learning and start" opens this one. DECISIONS 320.
    const outline = await api.courses.outline(courseId);
    expect(enrolled.nextUnitId).toBe(outline.sections[0]?.units[0]?.id);
  });
});

describe("reactivating somebody", () => {
  it("puts somebody who never signed in back to Invited, not Active", async () => {
    const { api } = client();
    const users = (await api.users.list({ limit: 100 })).items;
    const neverIn = users.find((u) => u.lastActiveAt === null && u.role === "LEARNER");
    expect(neverIn, "a seeded learner who has never signed in").toBeDefined();
    if (!neverIn) return;

    await api.users.deactivate(toId(neverIn.id));
    const back = await api.users.reactivate(toId(neverIn.id));
    expect(back.status).toBe("INVITED");
  });

  it("puts somebody who has signed in back to Active", async () => {
    const { api } = client();
    const users = (await api.users.list({ limit: 100 })).items;
    const been = users.find((u) => u.lastActiveAt !== null && u.role === "LEARNER");
    expect(been).toBeDefined();
    if (!been) return;

    await api.users.deactivate(toId(been.id));
    const back = await api.users.reactivate(toId(been.id));
    expect(back.status).toBe("ACTIVE");
  });
});
