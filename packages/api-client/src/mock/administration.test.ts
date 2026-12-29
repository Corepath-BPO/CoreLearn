// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * Running an organisation: enrolling people, grouping them, and the records
 * that come out of it.
 *
 * The enrolment wizard is the one that matters. It reported how many people it
 * would enrol and then enrolled nobody, which is the worst kind of bug — the
 * screen says it worked.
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

describe("enrolling people", () => {
  it("creates the enrolments it said it would", async () => {
    const { api } = client();
    const course = (await api.courses.list({ limit: 100 })).items.find(
      (c) => c.status === "PUBLISHED",
    );
    const users = (await api.users.list({ limit: 100 })).items.filter(
      (u) => u.role === "LEARNER",
    );
    const picked = users.slice(0, 3);
    expect(course, "a published course").toBeDefined();
    expect(picked.length).toBe(3);
    if (!course) return;

    const input = {
      courseIds: [toId(course.id)],
      pathIds: [],
      userIds: picked.map((u) => toId(u.id)),
      groupIds: [],
      dueAt: null,
    };

    const preview = await api.enrollments.preview(input);
    const before = (await api.enrollments.list({ courseId: toId(course.id), limit: 100 }))
      .total;

    const result = await api.enrollments.create(input);
    expect(result.created, "created matches what the preview promised").toBe(
      preview.newEnrollmentCount,
    );

    const after = (await api.enrollments.list({ courseId: toId(course.id), limit: 100 }))
      .total;
    expect(after - before, "the rows actually exist").toBe(result.created);
  });

  it("does not enrol anyone twice", async () => {
    const { api } = client();
    const course = (await api.courses.list({ limit: 100 })).items[0];
    const learner = (await api.users.list({ limit: 100 })).items.find(
      (u) => u.role === "LEARNER",
    );
    if (!course || !learner) return;

    const input = {
      courseIds: [toId(course.id)],
      pathIds: [],
      userIds: [toId(learner.id)],
      groupIds: [],
      dueAt: null,
    };

    await api.enrollments.create(input);
    const second = await api.enrollments.create(input);
    expect(second.created, "the second pass has nothing left to do").toBe(0);
  });

  it("gives a new enrolment a progress row per unit", async () => {
    const { api } = client();
    const courses = (await api.courses.list({ limit: 100 })).items.filter(
      (c) => c.unitCount > 0,
    );
    const learners = (await api.users.list({ limit: 100 })).items.filter(
      (u) => u.role === "LEARNER",
    );
    const existing = await api.enrollments.list({ limit: 500 });
    const taken = new Set(existing.items.map((e) => `${e.userId}:${e.courseId}`));

    // Has to be a pairing that does not already exist, or `create` correctly
    // does nothing and the assertion reads a finished enrolment instead.
    const pair = courses
      .flatMap((course) => learners.map((learner) => ({ course, learner })))
      .find(({ course, learner }) => !taken.has(`${learner.id}:${course.id}`));
    expect(pair, "somebody not yet on something").toBeDefined();
    if (!pair) return;

    const result = await api.enrollments.create({
      courseIds: [toId(pair.course.id)],
      pathIds: [],
      userIds: [toId(pair.learner.id)],
      groupIds: [],
      dueAt: null,
    });
    expect(result.created).toBe(1);

    const rows = await api.enrollments.list({
      courseId: toId(pair.course.id),
      userId: toId(pair.learner.id),
      limit: 10,
    });
    const enrollment = rows.items[0];
    expect(enrollment).toBeDefined();
    expect(enrollment?.unitsRemaining, "everything is still to do").toBe(
      pair.course.unitCount,
    );
    expect(enrollment?.progressPercent).toBe(0);
    expect(enrollment?.status).toBe("NOT_STARTED");
  });
});

describe("groups", () => {
  it("enrols people on what the group carries when they join", async () => {
    const { api } = client();
    const course = (await api.courses.list({ limit: 100 })).items.find(
      (c) => c.status === "PUBLISHED",
    );
    const learner = (await api.users.list({ limit: 100 })).items.find(
      (u) => u.role === "LEARNER",
    );
    if (!course || !learner) return;

    const group = await api.groups.save({
      groupId: null,
      name: "Night shift",
      description: "Depot cover after 8pm.",
      autoEnrollCourseIds: [toId(course.id)],
      autoEnrollPathIds: [],
    });
    expect(group.memberIds).toEqual([]);

    const before = (await api.enrollments.list({ userId: toId(learner.id), limit: 100 }))
      .total;
    await api.groups.setMembers({
      groupId: group.id,
      userIds: [toId(learner.id)],
    });
    const after = (await api.enrollments.list({ userId: toId(learner.id), limit: 100 }))
      .total;

    expect(after, "joining put them on the group's course").toBeGreaterThanOrEqual(
      before,
    );
    const theirs = await api.enrollments.list({ userId: toId(learner.id), limit: 100 });
    expect(theirs.items.some((e) => e.courseId === course.id)).toBe(true);
  });

  it("does not unenrol anyone who leaves", async () => {
    const { api } = client();
    const course = (await api.courses.list({ limit: 100 })).items[0];
    const learner = (await api.users.list({ limit: 100 })).items.find(
      (u) => u.role === "LEARNER",
    );
    if (!course || !learner) return;

    const group = await api.groups.save({
      groupId: null,
      name: "Temporary",
      description: "",
      autoEnrollCourseIds: [toId(course.id)],
      autoEnrollPathIds: [],
    });
    await api.groups.setMembers({ groupId: group.id, userIds: [toId(learner.id)] });
    const enrolled = (
      await api.enrollments.list({ userId: toId(learner.id), limit: 100 })
    ).total;

    await api.groups.setMembers({ groupId: group.id, userIds: [] });
    const after = (await api.enrollments.list({ userId: toId(learner.id), limit: 100 }))
      .total;

    expect(after, "people keep the courses they were given").toBe(enrolled);
  });

  it("applies a newly added course to the people already in the group", async () => {
    const { api } = client();
    const course = (await api.courses.list({ limit: 100 })).items[1];
    const learner = (await api.users.list({ limit: 100 })).items.find(
      (u) => u.role === "LEARNER",
    );
    if (!course || !learner) return;

    const group = await api.groups.save({
      groupId: null,
      name: "Already here",
      description: "",
      autoEnrollCourseIds: [],
      autoEnrollPathIds: [],
    });
    await api.groups.setMembers({ groupId: group.id, userIds: [toId(learner.id)] });

    await api.groups.save({
      groupId: group.id,
      name: "Already here",
      description: "",
      autoEnrollCourseIds: [toId(course.id)],
      autoEnrollPathIds: [],
    });

    const theirs = await api.enrollments.list({ userId: toId(learner.id), limit: 100 });
    expect(
      theirs.items.some((e) => e.courseId === course.id),
      "the rule applies to who is in the group, not who joins next",
    ).toBe(true);
  });
});

describe("certificates", () => {
  it("filters by how much life is left in them", async () => {
    const { api } = client();
    const all = await api.certificates.list({ limit: 100 });
    const expired = await api.certificates.list({ state: "expired", limit: 100 });
    const expiring = await api.certificates.list({ state: "expiring", limit: 100 });
    const valid = await api.certificates.list({ state: "valid", limit: 100 });

    expect(all.total).toBeGreaterThan(0);
    expect(expired.total).toBeGreaterThan(0);
    expect(expired.total + expiring.total + valid.total).toBe(all.total);

    const now = Date.now();
    for (const row of expired.items) {
      const expiresAt = row.certificate.expiresAt;
      expect(expiresAt, row.certificate.verificationCode).not.toBeNull();
      expect(new Date(expiresAt ?? "").getTime()).toBeLessThan(now);
    }
  });

  it("gives a new one for finishing again as the last runs out, and stops warning about that", async () => {
    const { api, as } = client();
    const course = await api.courses.bySlug("fire-safety-and-evacuation");
    const units = course.sections.flatMap((section) => section.units);
    // Its quiz is not what this is about.
    await api.courses.update(toId(course.id), { completionRule: "ALL_UNITS" });
    const expiring = async () => {
      as("ADMIN");
      const list = await api.certificates.list({ state: "expiring", limit: 100 });
      const card = (await api.reports.dashboard()).actions.find(
        (action) => action.kind === "EXPIRING_CERTIFICATES",
      );
      expect(card?.count ?? 0, "the dashboard counts what the list shows").toBe(
        list.total,
      );
      return list.items.map((row) => row.certificate.id);
    };
    const finish = async () => {
      as("LEARNER");
      const enrolled = await api.enrollments.forCourse(course.slug);
      let completion = null;
      for (const unit of units) {
        const result = await api.progress.completeUnit({
          enrollmentId: enrolled!.enrollment.id,
          unitId: unit.id,
        });
        completion = result.completion;
      }
      return completion?.certificateId;
    };
    const held = async () => {
      as("LEARNER");
      return (await api.certificates.mine()).filter((c) => c.courseId === course.id);
    };

    // Runs out in 21 days, inside the organisation's 30.
    const [old] = await held();
    expect(await expiring()).toContain(old!.id);

    const renewed = await finish();
    expect(await held()).toHaveLength(2);
    expect(renewed).not.toBe(old!.id);
    expect(await expiring()).not.toContain(old!.id);
    // Nor does home ask for it any more.
    as("LEARNER");
    const slugs = (await api.me.home()).todo.map((row) => row.course.slug);
    expect(slugs).not.toContain(course.slug);

    // The new one has a year left, so finishing once more gives no third.
    const enrolled = await api.enrollments.forCourse(course.slug);
    as("ADMIN");
    await api.enrollments.resetProgress(enrolled!.enrollment.id);
    expect(await finish()).toBe(renewed);
    expect(await held()).toHaveLength(2);

    // Every certificate is still in exactly one of the three lists.
    as("ADMIN");
    const total = async (state?: "expired" | "expiring" | "valid") =>
      (await api.certificates.list({ ...(state ? { state } : {}), limit: 100 })).total;
    expect(
      (await total("expired")) + (await total("expiring")) + (await total("valid")),
    ).toBe(await total());
  });

  it("stops a revoked certificate verifying", async () => {
    const { api } = client();
    const row = (await api.certificates.list({ limit: 1 })).items[0];
    if (!row) return;

    const code = row.certificate.verificationCode;
    const before = await api.certificates.verify(code);
    expect(before.result).not.toBe("NOT_FOUND");

    await api.certificates.revoke(row.certificate.id);
    const after = await api.certificates.verify(code);
    expect(after.result, "that is the point of revoking it").toBe("NOT_FOUND");
  });
});

describe("paths", () => {
  it("keeps its slug when it is renamed", async () => {
    const { api } = client();
    const path = (await api.paths.list())[0];
    if (!path) return;

    const renamed = await api.paths.save({
      pathId: path.id,
      title: "A completely different name",
      description: path.description,
      courseIds: [...path.courseIds],
      enforceOrder: path.enforceOrder,
      certificateTemplateId: path.certificateTemplateId,
    });

    expect(renamed.title).toBe("A completely different name");
    expect(renamed.slug, "the old slug is in links people have sent").toBe(path.slug);
  });

  it("builds its steps from the courses in order", async () => {
    const { api } = client();
    const courses = (await api.courses.list({ limit: 100 })).items.slice(0, 3);
    if (courses.length < 3) return;

    const created = await api.paths.save({
      pathId: null,
      title: "Shift Lead Basics",
      description: "For anyone about to run a shift.",
      courseIds: courses.map((c) => toId(c.id)),
      enforceOrder: true,
      certificateTemplateId: null,
    });
    expect(created.slug).toBe("shift-lead-basics");

    const detail = await api.paths.byId(created.id);
    expect(detail.steps.map((step) => step.course.id)).toEqual(courses.map((c) => c.id));
  });
});

describe("settings and gamification", () => {
  it("saves the organisation's settings", async () => {
    const { api } = client();
    const before = await api.settings.tenant();

    const updated = await api.settings.updateTenant({
      name: "Northwind Group Ltd",
      settings: { ...before.settings, leaderboardsEnabled: false },
    });

    expect(updated.name).toBe("Northwind Group Ltd");
    expect(updated.settings.leaderboardsEnabled).toBe(false);
    expect(updated.brandColor, "an omitted field is left alone").toBe(before.brandColor);
    expect((await api.settings.tenant()).name).toBe("Northwind Group Ltd");
  });

  /**
   * Null and "not mentioned" have to mean different things here, or an
   * organisation could put a logo up and never take it down again.
   */
  it("tells a cleared logo apart from an unmentioned one", async () => {
    const { api } = client();
    const before = await api.settings.tenant();
    expect(
      before.logoUrl,
      "the seed ships one, so there is something to clear",
    ).not.toBeNull();

    const renamed = await api.settings.updateTenant({ name: "Northwind Holdings" });
    expect(renamed.logoUrl, "left out means unchanged").toBe(before.logoUrl);

    const cleared = await api.settings.updateTenant({ logoUrl: null });
    expect(cleared.logoUrl, "null means take it down").toBeNull();
    expect(cleared.name, "and does not disturb anything else").toBe("Northwind Holdings");

    const restored = await api.settings.updateTenant({
      logoUrl: "https://northwind.example.com/logo.svg",
    });
    expect(restored.logoUrl).toBe("https://northwind.example.com/logo.svg");
    expect((await api.settings.tenant()).logoUrl).toBe(
      "https://northwind.example.com/logo.svg",
    );
  });

  /**
   * The organisation and the thing it calls its platform are two names for
   * two jobs, and a certificate wants the first one.
   */
  it("keeps the product name apart from the organisation's", async () => {
    const { api } = client();
    const before = await api.settings.tenant();
    expect(before.name).not.toBe(before.productName);

    const renamed = await api.settings.updateTenant({ name: "Northwind Holdings" });
    expect(renamed.productName, "renaming the company does not rename the app").toBe(
      before.productName,
    );

    const cleared = await api.settings.updateTenant({ productName: null });
    expect(cleared.productName, "null falls back to the organisation").toBeNull();
    expect(cleared.name).toBe("Northwind Holdings");

    const named = await api.settings.updateTenant({ productName: "Holdings Academy" });
    expect(named.productName).toBe("Holdings Academy");
    expect((await api.settings.tenant()).productName).toBe("Holdings Academy");
  });

  it("puts the organisation, not the product, on a certificate", async () => {
    const { api, as } = client();
    const tenant = await api.settings.tenant();
    expect(tenant.productName, "the seed names the platform separately").not.toBeNull();

    const certificate = (await as("LEARNER").certificates.mine())[0];
    expect(certificate, "a seeded certificate").toBeDefined();
    if (!certificate) return;

    const checked = await api.certificates.verify(certificate.verificationCode);
    // A code that does not resolve carries no organisation at all, so the
    // union has to be narrowed before the interesting assertion can be made.
    expect(checked.result).not.toBe("NOT_FOUND");
    if (checked.result === "NOT_FOUND") return;

    expect(
      checked.organizationName,
      "an auditor checks the company, not what it calls its LMS",
    ).toBe(tenant.name);
  });

  /**
   * The mark exists because one picture cannot be both a wordmark and a
   * 64px square, so the two have to be settable and clearable apart.
   */
  it("keeps the square mark apart from the logo", async () => {
    const { api } = client();
    const before = await api.settings.tenant();
    expect(before.markUrl).not.toBe(before.logoUrl);

    const logoOnly = await api.settings.updateTenant({ logoUrl: null });
    expect(logoOnly.markUrl, "clearing one leaves the other").toBe(before.markUrl);

    const neither = await api.settings.updateTenant({ markUrl: null });
    expect(neither.markUrl).toBeNull();
    expect(neither.logoUrl).toBeNull();

    const uploaded = await api.settings.updateTenant({
      markUrl: "data:image/png;base64,iVBORw0KGgo=",
    });
    expect(uploaded.markUrl, "an uploaded mark is a data URL like any other").toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
  });

  it("takes an earned badge away with the badge itself", async () => {
    const { as } = client();
    const summary = await as("LEARNER").gamification.summary();
    const earned = summary.badges.find((entry) => entry.earnedAt !== null);
    expect(earned, "somebody has earned a badge").toBeDefined();
    if (!earned) return;

    await as("ADMIN").gamification.removeBadge(earned.badge.id);

    const after = await as("LEARNER").gamification.summary();
    expect(
      after.badges.some((entry) => entry.badge.id === earned.badge.id),
      "a medal with nothing behind it is worse than no medal",
    ).toBe(false);
  });
});
