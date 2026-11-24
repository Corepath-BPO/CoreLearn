// @vitest-environment node
import {
  ActivityEventSchema,
  AssignmentSchema,
  BadgeSchema,
  CertificateSchema,
  CertificateTemplateSchema,
  CourseSchema,
  EnrollmentSchema,
  GroupSchema,
  LearningPathSchema,
  NoteSchema,
  NotificationSchema,
  PointsEventSchema,
  QuizAttemptSchema,
  QuizSchema,
  SectionSchema,
  SubmissionSchema,
  TenantSchema,
  UnitProgressSchema,
  UserSchema,
} from "@corelearn/contracts";
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { buildSeed } from "./seed";

/**
 * M2's exit criterion: every seeded entity parses through its schema.
 *
 * buildSeed already parses on construction, so a violation throws before this
 * test runs. Re-parsing here is deliberate belt and braces — it catches the
 * case where someone adds a collection to the store without routing it
 * through a schema.
 */

const store = buildSeed();

const COLLECTIONS = [
  ["users", store.users, UserSchema],
  ["groups", store.groups, GroupSchema],
  ["courses", store.courses, CourseSchema],
  ["sections", store.sections, SectionSchema],
  ["quizzes", store.quizzes, QuizSchema],
  ["assignments", store.assignments, AssignmentSchema],
  ["enrollments", store.enrollments, EnrollmentSchema],
  ["unitProgress", store.unitProgress, UnitProgressSchema],
  ["quizAttempts", store.quizAttempts, QuizAttemptSchema],
  ["submissions", store.submissions, SubmissionSchema],
  ["paths", store.paths, LearningPathSchema],
  ["certificateTemplates", store.certificateTemplates, CertificateTemplateSchema],
  ["certificates", store.certificates, CertificateSchema],
  ["badges", store.badges, BadgeSchema],
  ["pointsEvents", store.pointsEvents, PointsEventSchema],
  ["notes", store.notes, NoteSchema],
  ["notifications", store.notifications, NotificationSchema],
  ["activity", store.activity, ActivityEventSchema],
] as const satisfies readonly (readonly [string, readonly unknown[], z.ZodType])[];

describe("every seeded entity parses through its schema", () => {
  it("parses the tenant", () => {
    expect(() => TenantSchema.parse(store.tenant)).not.toThrow();
  });

  it.each(COLLECTIONS)("parses every %s", (name, items, schema) => {
    expect(items.length, `${name} is empty`).toBeGreaterThan(0);

    for (const [index, item] of items.entries()) {
      const result = schema.safeParse(item);
      if (!result.success) {
        throw new Error(
          `${name}[${String(index)}] does not match its schema: ${result.error.issues
            .map((issue) => `${issue.path.join(".")} ${issue.message}`)
            .join("; ")}`,
        );
      }
    }
  });
});

describe("the seed matches the content spec", () => {
  it("has one tenant, named Northwind Group", () => {
    expect(store.tenant.name).toBe("Northwind Group");
  });

  it("has about 40 people, with 2 admins and 3 instructors", () => {
    expect(store.users.length).toBeGreaterThanOrEqual(38);
    expect(store.users.length).toBeLessThanOrEqual(42);
    expect(store.users.filter((u) => u.role === "ADMIN")).toHaveLength(2);
    expect(store.users.filter((u) => u.role === "INSTRUCTOR")).toHaveLength(3);
  });

  it("has 5 groups, and every group has members", () => {
    expect(store.groups).toHaveLength(5);
    for (const group of store.groups) {
      expect(group.memberIds.length, `${group.name} has no members`).toBeGreaterThan(0);
    }
  });

  it("has 12 courses and 3 learning paths", () => {
    expect(store.courses).toHaveLength(12);
    expect(store.paths).toHaveLength(3);
  });

  it("gives every published course 2-4 sections and at least one quiz", () => {
    const published = store.courses.filter((c) => c.status === "PUBLISHED");
    expect(published.length).toBeGreaterThan(0);

    for (const course of published) {
      const sections = store.sections.filter((s) => s.courseId === course.id);
      expect(sections.length, `${course.title} section count`).toBeGreaterThanOrEqual(2);
      expect(sections.length, `${course.title} section count`).toBeLessThanOrEqual(4);

      const units = sections.flatMap((s) => s.units);
      expect(
        units.some((u) => u.type === "QUIZ"),
        `${course.title} has no quiz`,
      ).toBe(true);
    }
  });

  it("uses a mix of unit types across the catalogue", () => {
    const types = new Set(store.sections.flatMap((s) => s.units).map((u) => u.type));
    for (const type of ["VIDEO", "TEXT", "PDF", "EMBED", "AUDIO", "QUIZ", "ASSIGNMENT"]) {
      expect(types.has(type as never), `no ${type} unit anywhere`).toBe(true);
    }
  });

  it("writes real lesson text, not filler", () => {
    const textBlocks = store.sections
      .flatMap((s) => s.units)
      .flatMap((u) =>
        u.content.type === "PAGE"
          ? u.content.blocks.map((block) => ({ title: u.title, block }))
          : [],
      )
      .flatMap(({ title, block }) =>
        block.kind === "TEXT" ? [{ title, html: block.html }] : [],
      );

    expect(textBlocks.length).toBeGreaterThan(10);
    for (const { title, html } of textBlocks) {
      expect(html.length, `${title} is too short`).toBeGreaterThan(80);
      expect(html.toLowerCase()).not.toContain("lorem");
    }
  });

  it("gives every page block the id a migrated lesson's block gets", () => {
    for (const unit of store.sections.flatMap((s) => s.units)) {
      if (unit.content.type !== "PAGE") continue;
      expect(unit.content.blocks[0]?.id).toBe(`${unit.id}_b1`);
    }
  });

  it("sums estimated minutes from the units rather than storing a guess", () => {
    for (const course of store.courses) {
      const units = store.sections
        .filter((s) => s.courseId === course.id)
        .flatMap((s) => s.units);
      const summed = units.reduce((total, unit) => total + unit.estimatedMinutes, 0);
      expect(course.estimatedMinutes, `${course.title} estimate`).toBe(summed);
      expect(course.unitCount, `${course.title} unit count`).toBe(units.length);
    }
  });

  it("covers every enrolment status", () => {
    const statuses = new Set(store.enrollments.map((e) => e.status));
    for (const status of ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE"]) {
      expect(statuses.has(status as never), `no ${status} enrolment`).toBe(true);
    }
  });

  it("keeps every enrolment's derived numbers consistent with its progress", () => {
    for (const enrollment of store.enrollments) {
      const units = store.sections
        .filter((s) => s.courseId === enrollment.courseId)
        .flatMap((s) => s.units);
      const completed = store.unitProgress.filter(
        (p) => p.enrollmentId === enrollment.id && p.status === "COMPLETED",
      );

      const expectedPercent =
        units.length === 0 ? 0 : Math.round((completed.length / units.length) * 100);
      expect(enrollment.progressPercent, enrollment.id).toBe(expectedPercent);
      expect(enrollment.unitsRemaining, enrollment.id).toBe(
        units.length - completed.length,
      );
    }
  });

  it("has quiz attempts that both passed and failed", () => {
    expect(store.quizAttempts.some((a) => a.passed)).toBe(true);
    expect(store.quizAttempts.some((a) => !a.passed)).toBe(true);
  });

  it("has a live, an expiring and an expired certificate", () => {
    const now = Date.now();
    const expiry = store.certificates
      .filter((c) => c.expiresAt !== null)
      .map((c) => (new Date(c.expiresAt ?? "").getTime() - now) / 86_400_000);

    expect(
      expiry.some((days) => days < 0),
      "an expired certificate",
    ).toBe(true);
    expect(
      expiry.some((days) => days > 0 && days < 30),
      "one expiring soon",
    ).toBe(true);
    expect(
      expiry.some((days) => days > 90),
      "one with plenty of life left",
    ).toBe(true);
  });

  it("gives every certificate a unique id and verification code", () => {
    const ids = new Set(store.certificates.map((c) => c.id));
    const codes = new Set(store.certificates.map((c) => c.verificationCode));
    expect(ids.size).toBe(store.certificates.length);
    expect(codes.size).toBe(store.certificates.length);
  });

  it("has a submission in every state, including one sent back", () => {
    expect(store.submissions.some((s) => s.status === "SUBMITTED")).toBe(true);
    expect(store.submissions.some((s) => s.status === "GRADED")).toBe(true);
    expect(store.submissions.some((s) => s.status === "NEEDS_REVISION")).toBe(true);
  });

  it("gives every submission a history that starts with a submission", () => {
    for (const submission of store.submissions) {
      expect(submission.history.length, submission.id).toBeGreaterThan(0);
      expect(submission.history[0]?.kind, submission.id).toBe("SUBMITTED");
    }
  });

  // Every state the assignment screen designs for has to be reachable as the
  // learner we actually review the app as, not only by switching accounts.
  it("gives the signed-in learner both an untouched and a returned assignment", () => {
    const returned = store.submissions.find((s) => s.status === "NEEDS_REVISION");
    expect(returned, "a returned submission").toBeDefined();

    const mine = store.submissions.filter((s) => s.userId === returned?.userId);
    const mineIds = new Set(mine.map((s) => s.assignmentId));
    expect(
      store.assignments.some((assignment) => !mineIds.has(assignment.id)),
      "an assignment they have not submitted",
    ).toBe(true);
  });

  it("has both earned and unearned badges", () => {
    const earned = new Set(store.earnedBadges.map((e) => e.badgeId));
    expect(earned.size).toBeGreaterThan(0);
    expect(store.badges.some((badge) => !earned.has(badge.id))).toBe(true);
  });

  it("has a certificate expiring inside 30 days, so the warning has something to warn about", () => {
    const soon = store.certificates.filter((certificate) => {
      if (!certificate.expiresAt) return false;
      const days = (new Date(certificate.expiresAt).getTime() - Date.now()) / 86_400_000;
      return days > 0 && days < 30;
    });
    expect(soon.length).toBeGreaterThan(0);
  });

  /**
   * The regression this guards: an earlier seed pinned every date to a fixed
   * calendar day, so a few months later the whole dataset read as overdue.
   */
  it("keeps due dates relative to today, not a pinned date", () => {
    const dated = store.enrollments.filter((e) => e.dueAt !== null);
    expect(dated.length).toBeGreaterThan(0);

    const dayOffsets = dated.map(
      (e) => (new Date(e.dueAt!).getTime() - Date.now()) / 86_400_000,
    );

    // Something due in the future, something already past, and nothing absurd.
    expect(dayOffsets.some((days) => days > 0)).toBe(true);
    expect(dayOffsets.some((days) => days < 0)).toBe(true);
    expect(Math.max(...dayOffsets.map(Math.abs))).toBeLessThan(120);
  });

  it("has unread and read notifications", () => {
    expect(store.notifications.some((n) => n.readAt === null)).toBe(true);
    expect(store.notifications.some((n) => n.readAt !== null)).toBe(true);
  });

  it("gives the brand-new learner persona no enrolments at all", () => {
    const newLearnerId = store.personaUserIds.NEW_LEARNER;
    expect(store.enrollments.filter((e) => e.userId === newLearnerId)).toHaveLength(0);
  });

  it("gives the main learner persona something to continue and something overdue", () => {
    const rows = store.enrollments.filter(
      (e) => e.userId === store.personaUserIds.LEARNER,
    );
    expect(rows.some((e) => e.status === "IN_PROGRESS")).toBe(true);
    expect(rows.some((e) => e.status === "OVERDUE")).toBe(true);
    expect(rows.some((e) => e.status === "COMPLETED")).toBe(true);
    expect(rows.some((e) => e.status === "NOT_STARTED")).toBe(true);
  });

  it("is deterministic — two builds produce identical data", () => {
    const again = buildSeed();
    expect(again.users.map((u) => u.id)).toEqual(store.users.map((u) => u.id));
    expect(again.users.map((u) => `${u.firstName} ${u.lastName}`)).toEqual(
      store.users.map((u) => `${u.firstName} ${u.lastName}`),
    );
    expect(again.enrollments.length).toBe(store.enrollments.length);
  });
});
