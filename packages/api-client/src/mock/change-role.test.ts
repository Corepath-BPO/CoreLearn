// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId, type Role } from "@corelearn/contracts";

import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";

/** The demo changes a role as the API does, refusals and all. DECISIONS 313. */

function client(persona: Persona = "ADMIN") {
  const config = new MockConfigStore({
    persona,
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  return { api: new MockApiClient(config), config };
}

async function somebody(api: MockApiClient, role: Role, except?: string) {
  const people = (await api.users.list({ role, limit: 100 })).items;
  const found = people.find((user) => user.id !== except && user.status === "ACTIVE");
  if (!found) throw new Error(`no seeded ${role}`);
  return found;
}

describe("changing somebody's role", () => {
  it("lets ownership go to an instructor made an administrator", async () => {
    const { api } = client();
    const instructor = await somebody(api, "INSTRUCTOR");
    const input = { userId: toId(instructor.id) };
    await expect(api.settings.transferOwnership(input)).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });

    await api.users.changeRole(instructor.id, { role: "ADMIN" });
    expect((await api.settings.transferOwnership(input)).owner?.id).toBe(instructor.id);

    const [latest] = (await api.reports.dashboard()).recentActivity;
    expect(latest).toMatchObject({
      action: "ROLE_CHANGED",
      targetId: instructor.id,
      summary: `changed ${instructor.firstName} ${instructor.lastName} from instructor to administrator`,
    });
  });

  it("refuses your own, the owner's, and an administrator's unless you own it", async () => {
    const { api } = client();
    const me = (await api.auth.me()).user;
    await expect(api.users.changeRole(me.id, { role: "LEARNER" })).rejects.toThrow(
      "your own role",
    );

    // Hand it over, and the old owner can change neither administrator.
    const other = await somebody(api, "ADMIN", me.id);
    const third = await somebody(api, "INSTRUCTOR");
    await api.users.changeRole(third.id, { role: "ADMIN" });
    await api.settings.transferOwnership({ userId: toId(other.id) });
    await expect(api.users.changeRole(other.id, { role: "LEARNER" })).rejects.toThrow(
      "organisation's owner",
    );
    await expect(api.users.changeRole(third.id, { role: "LEARNER" })).rejects.toThrow(
      "Only the owner",
    );
  });

  it("is refused to an instructor and a learner", async () => {
    const { api, config } = client();
    const learner = await somebody(api, "LEARNER");
    for (const persona of ["INSTRUCTOR", "LEARNER"] as const) {
      config.set({ persona });
      await expect(
        api.users.changeRole(learner.id, { role: "ADMIN" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("leaves a demoted instructor on their courses, where others can still be added", async () => {
    const { api } = client();
    const [listed] = (await api.courses.list({ limit: 100 })).items;
    const course = await api.courses.byId(listed?.id ?? "");
    const [teacher] = course.instructorIds;
    if (!teacher) throw new Error("no seeded course with an instructor");
    const colleague = await somebody(api, "INSTRUCTOR", teacher);
    const learner = await somebody(api, "LEARNER");

    await api.users.changeRole(teacher, { role: "LEARNER" });
    const both = [teacher, toId(colleague.id)];
    const saved = await api.courses.update(course.id, { instructorIds: both });
    expect(saved.instructorIds).toEqual(both);

    await expect(
      api.courses.update(course.id, { instructorIds: [...both, toId(learner.id)] }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
