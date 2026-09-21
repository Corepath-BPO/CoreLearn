import {
  AdminDashboardSchema,
  AssignmentSchema,
  CertificateSchema,
  CertificateVerificationSchema,
  CourseCompletionSchema,
  CourseDetailSchema,
  CourseOutlineSchema,
  CourseSchema,
  CourseSummarySchema,
  EnrolPreviewSchema,
  EnrolledCourseSchema,
  EnrollmentSchema,
  GamificationSummarySchema,
  GroupSchema,
  InvitePreviewSchema,
  LeaderboardSchema,
  LearnerHomeSchema,
  LearningPathSchema,
  NoteSchema,
  NoteWithContextSchema,
  NotificationSchema,
  PointsEventSchema,
  PathDetailSchema,
  PlayerUnitSchema,
  PublishCheckSchema,
  QuestionResultSchema,
  QuizAttemptSchema,
  QuizForLearnerSchema,
  SessionSchema,
  SubmissionSchema,
  TenantSchema,
  UnitProgressSchema,
  UserDetailSchema,
  UserSchema,
  type ApiError,
  type Course,
  type Enrollment,
  type Paginated,
  type Permission,
  type Quiz,
  type QuizAnswer,
  type Section,
  type Unit,
  type User,
  type UserPreferences,
} from "@corelearn/contracts";
import type { z } from "zod";

import type { ApiClient } from "../client";
import { ApiClientError, notFound, unauthenticated } from "../errors";
import { LATENCY_RANGES, type MockConfigStore, type Persona } from "./config";
import { SEED_LEVELS } from "./seed";
import { loadStore, saveStore, type MockStore } from "./store";

/**
 * MockApiClient — the phase 1 implementation of ApiClient.
 *
 * Three things make it worth more than a pile of fixtures:
 *
 * 1. Every response is parsed through its contract schema on the way out. If
 *    the seed drifts from the contracts, the mock throws rather than quietly
 *    handing a screen the wrong shape.
 * 2. Mutations are real and persist for the session, so completing a lesson,
 *    passing a quiz or enrolling actually changes what the next screen shows.
 * 3. Latency, forced failures and empty mode are injectable, so the four
 *    required states of every screen can be reviewed without editing code.
 */

const PERMISSIONS_BY_ROLE: Record<User["role"], Permission[]> = {
  SUPER_ADMIN: [],
  ADMIN: [
    "course:create",
    "course:edit",
    "course:publish",
    "course:delete",
    "path:manage",
    "user:invite",
    "user:edit",
    "user:deactivate",
    "group:manage",
    "enrollment:manage",
    "submission:grade",
    "report:view",
    "report:export",
    "certificate:manage",
    "gamification:manage",
    "settings:manage",
  ],
  // Instructors own their courses and their grading, and can see reports for
  // them — but not people management or org settings.
  INSTRUCTOR: [
    "course:create",
    "course:edit",
    "course:publish",
    "submission:grade",
    "report:view",
  ],
  LEARNER: [],
};

export class MockApiClient implements ApiClient {
  #store: MockStore;
  readonly #config: MockConfigStore;

  constructor(config: MockConfigStore) {
    this.#config = config;
    this.#store = loadStore();
  }

  /* ---- plumbing -------------------------------------------------------- */

  async #settle(): Promise<void> {
    const { latency } = this.#config.get();
    const [min, max] = LATENCY_RANGES[latency];
    const ms = min + Math.random() * (max - min);
    await new Promise((resolve) => setTimeout(resolve, ms));

    if (this.#config.takeForcedFailure()) {
      // FORCED_FAILURE rather than a generic 5xx: the query client retries
      // server errors, and since the flag clears after one use the retry would
      // succeed and the error state would never appear — which is the one
      // thing this switch exists to show.
      const error: ApiError = {
        code: "FORCED_FAILURE",
        message: "The server did not respond. Check your connection and try again.",
      };
      throw new ApiClientError(error, 500);
    }
  }

  /** Parses on the way out, so the mock can never hand back a wrong shape. */
  #respond<TSchema extends z.ZodType>(schema: TSchema, value: unknown): z.infer<TSchema> {
    const result = schema.safeParse(value);
    if (!result.success) {
      throw new ApiClientError({
        code: "MOCK_CONTRACT_VIOLATION",
        message: `Mock data does not match its contract: ${result.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join(".")} ${issue.message}`)
          .join("; ")}`,
      });
    }
    return result.data;
  }

  #commit(): void {
    saveStore(this.#store);
  }

  get #emptyMode(): boolean {
    return this.#config.get().emptyMode;
  }

  #currentUser(): User {
    const persona: Persona = this.#config.get().persona;
    const id = this.#store.personaUserIds[persona];
    const user = this.#store.users.find((u) => u.id === id);
    if (!user) throw unauthenticated();
    return user;
  }

  #page<T>(items: T[], limit = 20): Paginated<T> {
    if (this.#emptyMode) return { items: [], nextCursor: null, total: 0 };
    return { items: items.slice(0, limit), nextCursor: null, total: items.length };
  }

  #sectionsFor(courseId: string): Section[] {
    return this.#store.sections
      .filter((section) => section.courseId === courseId)
      .sort((a, b) => a.order - b.order);
  }

  #unitsFor(courseId: string): Unit[] {
    return this.#sectionsFor(courseId).flatMap((section) => section.units);
  }

  #courseById(courseId: string): Course {
    const course = this.#store.courses.find((c) => c.id === courseId);
    if (!course) throw notFound("That course");
    return course;
  }

  #enrolledCourse(enrollment: Enrollment) {
    const course = this.#courseById(enrollment.courseId);
    const units = this.#unitsFor(course.id);
    const nextUnit =
      units.find((unit) => {
        const progress = this.#store.unitProgress.find(
          (p) => p.enrollmentId === enrollment.id && p.unitId === unit.id,
        );
        return progress?.status !== "COMPLETED";
      }) ?? null;

    return {
      enrollment,
      course: CourseSummarySchema.parse(course),
      nextUnitTitle: nextUnit?.title ?? null,
      nextUnitId: nextUnit?.id ?? null,
    };
  }

  #myEnrollments(): Enrollment[] {
    const user = this.#currentUser();
    return this.#store.enrollments.filter((e) => e.userId === user.id);
  }

  /** Recomputes everything derived from per-unit progress, in one place. */
  #recalculate(enrollmentId: string): Enrollment {
    const index = this.#store.enrollments.findIndex((e) => e.id === enrollmentId);
    const enrollment = this.#store.enrollments[index];
    if (index === -1 || !enrollment) throw notFound("That enrolment");

    const units = this.#unitsFor(enrollment.courseId);
    const progress = this.#store.unitProgress.filter(
      (p) => p.enrollmentId === enrollmentId,
    );
    const completedIds = new Set(
      progress.filter((p) => p.status === "COMPLETED").map((p) => p.unitId),
    );

    const remaining = units.filter((unit) => !completedIds.has(unit.id));
    const minutesRemaining = remaining.reduce((sum, u) => sum + u.estimatedMinutes, 0);
    const progressPercent =
      units.length === 0 ? 0 : Math.round((completedIds.size / units.length) * 100);
    const isComplete = remaining.length === 0 && units.length > 0;
    const overdue =
      !isComplete && enrollment.dueAt !== null && new Date(enrollment.dueAt) < new Date();

    const updated = EnrollmentSchema.parse({
      ...enrollment,
      status: isComplete
        ? "COMPLETED"
        : overdue
          ? "OVERDUE"
          : completedIds.size === 0
            ? "NOT_STARTED"
            : "IN_PROGRESS",
      progressPercent,
      minutesRemaining,
      unitsRemaining: remaining.length,
      completedAt: isComplete
        ? (enrollment.completedAt ?? new Date().toISOString())
        : null,
      lastUnitId: remaining[0]?.id ?? enrollment.lastUnitId,
    });

    this.#store.enrollments[index] = updated;
    return updated;
  }

  #pointsFor(userId: string, since: Date | null = null): number {
    return this.#store.pointsEvents
      .filter(
        (event) =>
          event.userId === userId &&
          (since === null || new Date(event.createdAt) >= since),
      )
      .reduce((sum, event) => sum + event.amount, 0);
  }

  #streakFor(userId: string) {
    // Deterministic from the user id so it is stable across reloads.
    const seed = [...userId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const weeks = 2 + (seed % 7);
    const states = [
      "met",
      "met",
      "frozen",
      "met",
      "missed",
      "met",
      "current",
      "upcoming",
    ] as const;
    return {
      weeks,
      freezeAvailable: seed % 3 !== 0,
      history: states.map((state, index) => ({
        label: `W${String(index + 6)}`,
        state,
      })),
    };
  }

  /* ---- auth ------------------------------------------------------------ */

  readonly auth: ApiClient["auth"] = {
    login: async (input) => {
      await this.#settle();
      const user = this.#store.users.find(
        (u) => u.email.toLowerCase() === input.email.toLowerCase(),
      );
      if (!user) {
        throw new ApiClientError(
          {
            code: "INVALID_CREDENTIALS",
            message: "That email and password do not match an account.",
          },
          401,
        );
      }
      // Any password works in the mock; the persona switcher is the real control.
      const persona: Persona =
        user.role === "ADMIN"
          ? "ADMIN"
          : user.role === "INSTRUCTOR"
            ? "INSTRUCTOR"
            : "LEARNER";
      this.#config.set({ persona });
      return this.auth.me();
    },

    logout: async () => {
      await this.#settle();
    },

    me: async () => {
      await this.#settle();
      const user = this.#currentUser();
      return this.#respond(SessionSchema, {
        user,
        tenant: this.#store.tenant,
        permissions: PERMISSIONS_BY_ROLE[user.role],
        canViewAsLearner: user.role === "ADMIN" || user.role === "INSTRUCTOR",
      });
    },

    forgotPassword: async () => {
      await this.#settle();
    },

    resetPassword: async () => {
      await this.#settle();
    },

    invitePreview: async () => {
      await this.#settle();
      return this.#respond(InvitePreviewSchema, {
        email: "new.starter@northwind.example",
        organizationName: this.#store.tenant.name,
        invitedByName: `${this.#store.users[0]!.firstName} ${this.#store.users[0]!.lastName}`,
        tenantId: this.#store.tenant.id,
      });
    },

    acceptInvite: async () => {
      await this.#settle();
      this.#config.set({ persona: "NEW_LEARNER" });
      return this.auth.me();
    },
  };

  /* ---- me -------------------------------------------------------------- */

  readonly me: ApiClient["me"] = {
    home: async () => {
      await this.#settle();
      const user = this.#currentUser();
      const enrollments = this.#emptyMode ? [] : this.#myEnrollments();
      const enrolled = enrollments.map((e) => this.#enrolledCourse(e));

      const active = enrolled.filter((e) => e.enrollment.status !== "COMPLETED");
      const withDue = active
        .filter((e) => e.enrollment.dueAt !== null)
        .sort((a, b) =>
          (a.enrollment.dueAt ?? "").localeCompare(b.enrollment.dueAt ?? ""),
        );

      const inProgress = active.filter((e) => e.enrollment.status === "IN_PROGRESS");
      const continueLearning =
        inProgress.sort(
          (a, b) => a.enrollment.minutesRemaining - b.enrollment.minutesRemaining,
        )[0] ??
        active[0] ??
        null;

      const enrolledIds = new Set(enrollments.map((e) => e.courseId));
      const recommended = this.#store.courses
        .filter(
          (c) =>
            c.status === "PUBLISHED" &&
            c.visibility === "CATALOG" &&
            !enrolledIds.has(c.id),
        )
        .slice(0, 4)
        .map((c) => CourseSummarySchema.parse(c));

      const minutesDone =
        this.#store.pointsEvents.filter(
          (event) =>
            event.userId === user.id &&
            new Date(event.createdAt) > new Date(Date.now() - 7 * 86_400_000),
        ).length * 15;

      return this.#respond(LearnerHomeSchema, {
        continueLearning,
        weeklyGoal: {
          minutesDone,
          minutesGoal: this.#store.tenant.settings.weeklyGoalMinutes,
        },
        streak: this.#streakFor(user.id),
        dueSoon: withDue.slice(0, 4),
        inProgress: inProgress.slice(0, 6),
        recommended,
        isNewLearner: enrollments.length === 0,
      });
    },

    learning: async (params) => {
      await this.#settle();
      let enrolled = this.#myEnrollments().map((e) => this.#enrolledCourse(e));

      if (params?.status) {
        enrolled = enrolled.filter((e) => e.enrollment.status === params.status);
      }
      if (params?.category) {
        enrolled = enrolled.filter((e) => e.course.category === params.category);
      }

      const page = this.#page(enrolled, params?.limit ?? 20);
      return {
        ...page,
        items: page.items.map((item) => EnrolledCourseSchema.parse(item)),
      };
    },

    updatePreferences: async (preferences: UserPreferences) => {
      await this.#settle();
      const user = this.#currentUser();
      const index = this.#store.users.findIndex((u) => u.id === user.id);
      const updated = UserSchema.parse({ ...user, preferences });
      this.#store.users[index] = updated;
      this.#commit();
      return updated;
    },
  };

  /* ---- courses --------------------------------------------------------- */

  readonly courses: ApiClient["courses"] = {
    list: async (params) => {
      await this.#settle();
      let list = [...this.#store.courses];

      if (params?.search) {
        const needle = params.search.toLowerCase();
        list = list.filter((c) => c.title.toLowerCase().includes(needle));
      }
      if (params?.status) list = list.filter((c) => c.status === params.status);
      if (params?.category) list = list.filter((c) => c.category === params.category);
      if (params?.instructorId) {
        list = list.filter((c) => c.instructorIds.includes(params.instructorId!));
      }

      const page = this.#page(list, params?.limit ?? 20);
      return { ...page, items: page.items.map((c) => CourseSummarySchema.parse(c)) };
    },

    catalog: async (params) => {
      await this.#settle();
      let list = this.#store.courses.filter(
        (c) => c.status === "PUBLISHED" && c.visibility === "CATALOG",
      );

      if (params?.search) {
        const needle = params.search.toLowerCase();
        list = list.filter(
          (c) =>
            c.title.toLowerCase().includes(needle) ||
            c.summary.toLowerCase().includes(needle),
        );
      }
      if (params?.category) list = list.filter((c) => c.category === params.category);
      if (params?.hasCertificate)
        list = list.filter((c) => c.certificateTemplateId !== null);
      if (params?.duration) {
        list = list.filter((c) =>
          params.duration === "under-15"
            ? c.estimatedMinutes < 15
            : params.duration === "15-45"
              ? c.estimatedMinutes >= 15 && c.estimatedMinutes <= 45
              : c.estimatedMinutes > 45,
        );
      }

      const page = this.#page(list, params?.limit ?? 20);
      return { ...page, items: page.items.map((c) => CourseSummarySchema.parse(c)) };
    },

    categories: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return [...new Set(this.#store.courses.map((c) => c.category))].sort();
    },

    bySlug: async (slug) => {
      await this.#settle();
      const course = this.#store.courses.find((c) => c.slug === slug);
      if (!course) throw notFound("That course");
      return this.#respond(CourseDetailSchema, {
        ...course,
        sections: this.#sectionsFor(course.id),
      });
    },

    outline: async (courseId) => {
      await this.#settle();
      const user = this.#currentUser();
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === courseId,
      );

      return this.#respond(CourseOutlineSchema, {
        courseId,
        sections: this.#sectionsFor(courseId).map((section) => ({
          id: section.id,
          title: section.title,
          units: section.units.map((unit) => {
            const progress = enrollment
              ? this.#store.unitProgress.find(
                  (p) => p.enrollmentId === enrollment.id && p.unitId === unit.id,
                )
              : undefined;
            return {
              id: unit.id,
              title: unit.title,
              type: unit.type,
              estimatedMinutes: unit.estimatedMinutes,
              status: unit.isLocked
                ? "locked"
                : progress?.status === "COMPLETED"
                  ? "completed"
                  : progress?.status === "IN_PROGRESS"
                    ? "in-progress"
                    : "not-started",
            };
          }),
        })),
      });
    },

    create: async (input) => {
      await this.#settle();
      const slug = input.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const course = CourseSchema.parse({
        id: `crs_${slug}_${String(Date.now())}`,
        tenantId: this.#store.tenant.id,
        title: input.title,
        slug: `${slug}-${String(this.#store.courses.length + 1)}`,
        summary: "Add a summary so people know what this covers.",
        description: "",
        coverImageUrl: null,
        category: input.category,
        status: "DRAFT",
        visibility: "ASSIGNED_ONLY",
        estimatedMinutes: 0,
        instructorIds: [this.#currentUser().id],
        prerequisiteCourseIds: [],
        completionRule: "ALL_UNITS",
        certificateTemplateId: null,
        dueInDays: null,
        unitCount: 0,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      });
      this.#store.courses.push(course);
      this.#commit();
      return course;
    },

    update: async (courseId, input) => {
      await this.#settle();
      const index = this.#store.courses.findIndex((c) => c.id === courseId);
      const existing = this.#store.courses[index];
      if (index === -1 || !existing) throw notFound("That course");

      const updated = CourseSchema.parse({
        ...existing,
        ...input,
        updatedAt: new Date().toISOString(),
      });
      this.#store.courses[index] = updated;
      this.#commit();
      return updated;
    },

    publishCheck: async (courseId) => {
      await this.#settle();
      const course = this.#courseById(courseId);
      const sections = this.#sectionsFor(courseId);
      const issues: {
        code: string;
        message: string;
        unitId: string | null;
        blocking: boolean;
      }[] = [];

      if (!course.coverImageUrl) {
        issues.push({
          code: "NO_COVER_IMAGE",
          message: "No cover image. The course will use its initials in the catalog.",
          unitId: null,
          blocking: false,
        });
      }
      if (course.summary.length < 20) {
        issues.push({
          code: "NO_SUMMARY",
          message: "The summary is too short to tell anyone what this covers.",
          unitId: null,
          blocking: true,
        });
      }
      for (const section of sections) {
        if (section.units.length === 0) {
          issues.push({
            code: "EMPTY_SECTION",
            message: `"${section.title}" has no units in it.`,
            unitId: null,
            blocking: true,
          });
        }
      }
      for (const quiz of this.#store.quizzes) {
        const unit = this.#unitsFor(courseId).find((u) => u.id === quiz.unitId);
        if (unit && quiz.questions.length === 0) {
          issues.push({
            code: "QUIZ_WITHOUT_CORRECT_ANSWER",
            message: `"${quiz.title}" has no questions yet.`,
            unitId: unit.id,
            blocking: true,
          });
        }
      }

      return this.#respond(PublishCheckSchema, {
        issues,
        canPublish: !issues.some((issue) => issue.blocking),
      });
    },

    publish: async (courseId) => {
      await this.#settle();

      // Publishing runs the same checklist the builder shows, so the API and
      // the UI cannot disagree about whether a course is ready.
      const check = await this.courses.publishCheck(courseId);
      if (!check.canPublish) {
        throw new ApiClientError(
          {
            code: "PUBLISH_BLOCKED",
            message: "Fix the blocking items on the checklist before publishing.",
          },
          422,
        );
      }

      const index = this.#store.courses.findIndex((c) => c.id === courseId);
      const existing = this.#store.courses[index];
      if (index === -1 || !existing) throw notFound("That course");

      const updated = CourseSchema.parse({
        ...existing,
        status: "PUBLISHED",
        updatedAt: new Date().toISOString(),
      });
      this.#store.courses[index] = updated;
      this.#commit();
      return updated;
    },

    archive: async (courseId) => {
      await this.#settle();
      const index = this.#store.courses.findIndex((c) => c.id === courseId);
      const existing = this.#store.courses[index];
      if (index === -1 || !existing) throw notFound("That course");
      const updated = CourseSchema.parse({ ...existing, status: "ARCHIVED" });
      this.#store.courses[index] = updated;
      this.#commit();
      return updated;
    },
  };

  /* ---- enrolments ------------------------------------------------------ */

  readonly enrollments: ApiClient["enrollments"] = {
    list: async (params) => {
      await this.#settle();
      let list = [...this.#store.enrollments];
      if (params?.courseId) list = list.filter((e) => e.courseId === params.courseId);
      if (params?.userId) list = list.filter((e) => e.userId === params.userId);
      if (params?.status) list = list.filter((e) => e.status === params.status);
      const page = this.#page(list, params?.limit ?? 20);
      return { ...page, items: page.items.map((e) => EnrollmentSchema.parse(e)) };
    },

    forCourse: async (courseSlug) => {
      await this.#settle();
      const user = this.#currentUser();
      const course = this.#store.courses.find((c) => c.slug === courseSlug);
      if (!course) throw notFound("That course");
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === course.id,
      );
      if (!enrollment) return null;
      return this.#respond(EnrolledCourseSchema, this.#enrolledCourse(enrollment));
    },

    selfEnrol: async (courseId) => {
      await this.#settle();
      const user = this.#currentUser();
      const course = this.#courseById(courseId);

      const existing = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === courseId,
      );
      if (existing) {
        return this.#respond(EnrolledCourseSchema, this.#enrolledCourse(existing));
      }

      const id = `enr_${String(Date.now())}`;
      const units = this.#unitsFor(courseId);
      const enrollment = EnrollmentSchema.parse({
        id,
        tenantId: this.#store.tenant.id,
        userId: user.id,
        courseId,
        source: "SELF",
        status: "NOT_STARTED",
        progressPercent: 0,
        minutesRemaining: units.reduce((sum, u) => sum + u.estimatedMinutes, 0),
        unitsRemaining: units.length,
        dueAt:
          course.dueInDays === null
            ? null
            : new Date(Date.now() + course.dueInDays * 86_400_000).toISOString(),
        enrolledAt: new Date().toISOString(),
        completedAt: null,
        lastUnitId: units[0]?.id ?? null,
        lastPositionSeconds: 0,
      });

      this.#store.enrollments.push(enrollment);
      for (const unit of units) {
        this.#store.unitProgress.push(
          UnitProgressSchema.parse({
            enrollmentId: id,
            unitId: unit.id,
            status: "NOT_STARTED",
            positionSeconds: 0,
            completedAt: null,
          }),
        );
      }
      this.#commit();
      return this.#respond(EnrolledCourseSchema, this.#enrolledCourse(enrollment));
    },

    preview: async (input) => {
      await this.#settle();
      const userIds = new Set(input.userIds);
      for (const groupId of input.groupIds) {
        const group = this.#store.groups.find((g) => g.id === groupId);
        for (const memberId of group?.memberIds ?? []) userIds.add(memberId);
      }

      const courseIds = new Set(input.courseIds);
      for (const pathId of input.pathIds) {
        const path = this.#store.paths.find((p) => p.id === pathId);
        for (const courseId of path?.courseIds ?? []) courseIds.add(courseId);
      }

      let already = 0;
      for (const userId of userIds) {
        for (const courseId of courseIds) {
          if (
            this.#store.enrollments.some(
              (e) => e.userId === userId && e.courseId === courseId,
            )
          ) {
            already += 1;
          }
        }
      }

      const total = userIds.size * courseIds.size;
      return this.#respond(EnrolPreviewSchema, {
        courseCount: input.courseIds.length,
        pathCount: input.pathIds.length,
        learnerCount: userIds.size,
        alreadyEnrolledCount: already,
        newEnrollmentCount: total - already,
      });
    },

    create: async (input) => {
      await this.#settle();
      const preview = await this.enrollments.preview(input);
      return { created: preview.newEnrollmentCount };
    },

    resetProgress: async (enrollmentId) => {
      await this.#settle();
      for (const progress of this.#store.unitProgress) {
        if (progress.enrollmentId === enrollmentId) {
          progress.status = "NOT_STARTED";
          progress.positionSeconds = 0;
          progress.completedAt = null;
        }
      }
      const updated = this.#recalculate(enrollmentId);
      this.#commit();
      return updated;
    },
  };

  /* ---- progress -------------------------------------------------------- */

  readonly progress: ApiClient["progress"] = {
    unit: async (courseSlug, unitId) => {
      await this.#settle();
      const user = this.#currentUser();
      const course = this.#store.courses.find((c) => c.slug === courseSlug);
      if (!course) throw notFound("That course");

      const sections = this.#sectionsFor(course.id);
      const units = sections.flatMap((s) => s.units);
      const index = units.findIndex((u) => u.id === unitId);
      const unit = units[index];
      if (!unit) throw notFound("That lesson");

      const section = sections.find((s) => s.units.some((u) => u.id === unitId))!;
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === course.id,
      );
      if (!enrollment) throw notFound("Your enrolment on that course");

      const progress = this.#store.unitProgress.find(
        (p) => p.enrollmentId === enrollment.id && p.unitId === unitId,
      ) ?? {
        enrollmentId: enrollment.id,
        unitId,
        status: "NOT_STARTED" as const,
        positionSeconds: 0,
        completedAt: null,
      };

      return this.#respond(PlayerUnitSchema, {
        unit,
        courseId: course.id,
        courseTitle: course.title,
        courseSlug: course.slug,
        sectionTitle: section.title,
        enrollment,
        progress,
        previousUnitId: units[index - 1]?.id ?? null,
        nextUnitId: units[index + 1]?.id ?? null,
        index,
        totalUnits: units.length,
      });
    },

    record: async (input) => {
      await this.#settle();
      const progress = this.#store.unitProgress.find(
        (p) => p.enrollmentId === input.enrollmentId && p.unitId === input.unitId,
      );
      if (!progress) throw notFound("That lesson's progress");

      if (input.positionSeconds !== undefined) {
        progress.positionSeconds = input.positionSeconds;
        if (progress.status === "NOT_STARTED") progress.status = "IN_PROGRESS";
      }
      if (input.completed) {
        progress.status = "COMPLETED";
        progress.completedAt = new Date().toISOString();
      }

      const enrollment = this.#recalculate(input.enrollmentId);
      this.#commit();
      return enrollment;
    },

    completeUnit: async (input) => {
      const enrollment = await this.progress.record({ ...input, completed: true });

      if (enrollment.status !== "COMPLETED") return { enrollment, completion: null };

      const course = this.#courseById(enrollment.courseId);
      const user = this.#currentUser();
      const units = this.#unitsFor(course.id);

      let certificateId: string | null = null;
      if (course.certificateTemplateId) {
        const certificate = CertificateSchema.parse({
          id: `cer_${String(Date.now())}`,
          tenantId: this.#store.tenant.id,
          userId: user.id,
          courseId: course.id,
          pathId: null,
          templateId: course.certificateTemplateId,
          title: course.title,
          learnerName: `${user.firstName} ${user.lastName}`,
          verificationCode: `NW-${String(Date.now()).slice(-4)}-${String(Math.floor(Math.random() * 9000) + 1000)}`,
          issuedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
        });
        this.#store.certificates.push(certificate);
        certificateId = certificate.id;
      }

      this.#store.pointsEvents.push(
        PointsEventSchema.parse({
          id: `pts_${String(Date.now())}`,
          userId: user.id,
          amount: 150,
          reason: "COURSE_COMPLETED",
          description: `Finished ${course.title}`,
          createdAt: new Date().toISOString(),
        }),
      );
      this.#commit();

      const nextCourse =
        this.#store.courses.find(
          (c) =>
            c.status === "PUBLISHED" &&
            c.visibility === "CATALOG" &&
            c.id !== course.id &&
            !this.#store.enrollments.some(
              (e) => e.userId === user.id && e.courseId === c.id,
            ),
        ) ?? null;

      return {
        enrollment,
        completion: this.#respond(CourseCompletionSchema, {
          courseTitle: course.title,
          minutesSpent: units.reduce((sum, u) => sum + u.estimatedMinutes, 0),
          pointsEarned: 150,
          badgeEarnedName: "Fast starter",
          certificateId,
          nextCourse: nextCourse ? CourseSummarySchema.parse(nextCourse) : null,
        }),
      };
    },
  };

  /* ---- quizzes --------------------------------------------------------- */

  readonly quizzes: ApiClient["quizzes"] = {
    forLearner: async (quizId) => {
      await this.#settle();
      const quiz = this.#store.quizzes.find((q) => q.id === quizId);
      if (!quiz) throw notFound("That quiz");

      return this.#respond(QuizForLearnerSchema, {
        ...quiz,
        questionCount: quiz.questions.length,
        totalPoints: quiz.questions.reduce((sum, q) => sum + q.points, 0),
        questions: quiz.questions.map((question) => stripAnswerKey(question)),
      });
    },

    attempts: async (quizId) => {
      await this.#settle();
      const user = this.#currentUser();
      return this.#store.quizAttempts
        .filter((a) => a.quizId === quizId && a.userId === user.id)
        .map((a) => QuizAttemptSchema.parse(a));
    },

    checkAnswer: async (quizId, answer) => {
      await this.#settle();
      const quiz = this.#store.quizzes.find((q) => q.id === quizId);
      if (!quiz) throw notFound("That quiz");

      const question = quiz.questions.find((q) => q.id === answer.questionId);
      if (!question) throw notFound("That question");

      const correct = gradeAnswer(question, answer);
      return this.#respond(QuestionResultSchema, {
        questionId: question.id,
        correct,
        pointsAwarded: correct ? question.points : 0,
        explanation: question.explanation,
      });
    },

    start: async (quizId) => {
      await this.#settle();
      const user = this.#currentUser();
      const previous = this.#store.quizAttempts.filter(
        (a) => a.quizId === quizId && a.userId === user.id,
      );
      const attempt = QuizAttemptSchema.parse({
        id: `att_${String(Date.now())}`,
        quizId,
        userId: user.id,
        attemptNumber: previous.length + 1,
        answers: [],
        results: [],
        score: 0,
        passed: false,
        startedAt: new Date().toISOString(),
        submittedAt: null,
      });
      this.#store.quizAttempts.push(attempt);
      this.#commit();
      return attempt;
    },

    submit: async (attemptId, answers) => {
      await this.#settle();
      const index = this.#store.quizAttempts.findIndex((a) => a.id === attemptId);
      const attempt = this.#store.quizAttempts[index];
      if (index === -1 || !attempt) throw notFound("That attempt");

      const quiz = this.#store.quizzes.find((q) => q.id === attempt.quizId);
      if (!quiz) throw notFound("That quiz");

      const results = quiz.questions.map((question) => {
        const answer = answers.find((a) => a.questionId === question.id);
        const correct = gradeAnswer(question, answer);
        return {
          questionId: question.id,
          correct,
          pointsAwarded: correct ? question.points : 0,
          explanation: question.explanation,
        };
      });

      // Manually-graded questions are left out of the denominator rather than
      // counted as zero. Counting them as wrong marks a learner down for work
      // nobody has looked at yet, and on a quiz whose pass mark is 80 with one
      // free-text question in five, it makes the quiz impossible to pass.
      const autoGraded = quiz.questions.filter((q) => q.type !== "FREE_TEXT");
      const totalPoints = autoGraded.reduce((sum, q) => sum + q.points, 0);
      const earned = results.reduce((sum, r) => sum + r.pointsAwarded, 0);
      const score = totalPoints === 0 ? 0 : Math.round((earned / totalPoints) * 100);

      const graded = QuizAttemptSchema.parse({
        ...attempt,
        answers,
        results,
        score,
        passed: score >= quiz.passMark,
        submittedAt: new Date().toISOString(),
      });

      this.#store.quizAttempts[index] = graded;
      this.#commit();
      return graded;
    },
  };

  /* ---- assignments ----------------------------------------------------- */

  readonly assignments: ApiClient["assignments"] = {
    get: async (assignmentId) => {
      await this.#settle();
      const assignment = this.#store.assignments.find((a) => a.id === assignmentId);
      if (!assignment) throw notFound("That assignment");
      return AssignmentSchema.parse(assignment);
    },

    mySubmission: async (assignmentId) => {
      await this.#settle();
      const user = this.#currentUser();
      const submission = this.#store.submissions.find(
        (s) => s.assignmentId === assignmentId && s.userId === user.id,
      );
      return submission ? SubmissionSchema.parse(submission) : null;
    },

    submit: async (input) => {
      await this.#settle();
      const user = this.#currentUser();
      const now = new Date().toISOString();

      // A resubmission replaces the work in place rather than adding a second
      // row: `mySubmission` finds one submission per learner per assignment,
      // so a pushed duplicate would never be the one anybody saw. The thread
      // is kept in `history`, which is the part the learner needs back.
      const index = this.#store.submissions.findIndex(
        (s) => s.assignmentId === input.assignmentId && s.userId === user.id,
      );
      const existing = index === -1 ? null : this.#store.submissions[index];

      const submission = SubmissionSchema.parse({
        id: existing?.id ?? `sub_${String(Date.now())}`,
        assignmentId: input.assignmentId,
        userId: user.id,
        files: input.fileNames.map((fileName, fileIndex) => ({
          id: `file_${String(Date.now())}_${String(fileIndex)}`,
          fileName,
          sizeBytes: 240_000,
          url: "/media/sample-guide.pdf",
        })),
        text: input.text,
        status: "SUBMITTED",
        grade: null,
        feedback: null,
        gradedById: null,
        submittedAt: now,
        gradedAt: null,
        history: [
          ...(existing?.history ?? []),
          {
            id: `sev_${String(Date.now())}`,
            kind: "SUBMITTED",
            at: now,
            actorName: `${user.firstName} ${user.lastName}`,
            grade: null,
            note: null,
          },
        ],
      });

      if (existing) this.#store.submissions[index] = submission;
      else this.#store.submissions.push(submission);
      this.#commit();
      return submission;
    },

    gradingQueue: async (params) => {
      await this.#settle();
      let list = this.#store.submissions.filter((s) => s.status === "SUBMITTED");
      if (params?.status)
        list = this.#store.submissions.filter((s) => s.status === params.status);
      const page = this.#page(list, params?.limit ?? 20);
      return { ...page, items: page.items.map((s) => SubmissionSchema.parse(s)) };
    },

    grade: async (input) => {
      await this.#settle();
      const index = this.#store.submissions.findIndex((s) => s.id === input.submissionId);
      const existing = this.#store.submissions[index];
      if (index === -1 || !existing) throw notFound("That submission");

      const grader = this.#currentUser();
      const now = new Date().toISOString();
      const updated = SubmissionSchema.parse({
        ...existing,
        status: input.requestRevision ? "NEEDS_REVISION" : "GRADED",
        grade: input.grade,
        feedback: input.feedback,
        gradedById: grader.id,
        gradedAt: now,
        history: [
          ...existing.history,
          {
            id: `sev_${String(Date.now())}`,
            kind: input.requestRevision ? "RETURNED" : "GRADED",
            at: now,
            actorName: `${grader.firstName} ${grader.lastName}`,
            grade: input.grade,
            note: input.feedback,
          },
        ],
      });
      this.#store.submissions[index] = updated;
      this.#commit();
      return updated;
    },
  };

  /* ---- paths ----------------------------------------------------------- */

  readonly paths: ApiClient["paths"] = {
    list: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return this.#store.paths.map((p) => LearningPathSchema.parse(p));
    },

    bySlug: async (slug) => {
      await this.#settle();
      const path = this.#store.paths.find((p) => p.slug === slug);
      if (!path) throw notFound("That learning path");
      const user = this.#currentUser();

      let previousComplete = true;
      const steps = path.courseIds.map((courseId) => {
        const course = this.#courseById(courseId);
        const enrollment = this.#store.enrollments.find(
          (e) => e.userId === user.id && e.courseId === courseId,
        );
        const completed = enrollment?.status === "COMPLETED";
        const locked = path.enforceOrder && !previousComplete;
        const status = completed
          ? "COMPLETED"
          : locked
            ? "LOCKED"
            : enrollment && enrollment.progressPercent > 0
              ? "CURRENT"
              : "AVAILABLE";
        previousComplete = completed;

        return {
          course: CourseSummarySchema.parse(course),
          status,
          progressPercent: enrollment?.progressPercent ?? 0,
          minutesRemaining: enrollment?.minutesRemaining ?? course.estimatedMinutes,
        };
      });

      return this.#respond(PathDetailSchema, {
        ...path,
        steps,
        completedCount: steps.filter((s) => s.status === "COMPLETED").length,
        totalMinutesRemaining: steps.reduce((sum, s) => sum + s.minutesRemaining, 0),
      });
    },
  };

  /* ---- certificates ---------------------------------------------------- */

  readonly certificates: ApiClient["certificates"] = {
    mine: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      const user = this.#currentUser();
      return this.#store.certificates
        .filter((c) => c.userId === user.id)
        .map((c) => CertificateSchema.parse(c));
    },

    get: async (certificateId) => {
      await this.#settle();
      const certificate = this.#store.certificates.find((c) => c.id === certificateId);
      if (!certificate) throw notFound("That certificate");
      return CertificateSchema.parse(certificate);
    },

    verify: async (code) => {
      await this.#settle();
      const certificate = this.#store.certificates.find(
        (c) => c.verificationCode.toUpperCase() === code.toUpperCase(),
      );
      if (!certificate) {
        return this.#respond(CertificateVerificationSchema, { result: "NOT_FOUND" });
      }

      const expired =
        certificate.expiresAt !== null && new Date(certificate.expiresAt) < new Date();

      return this.#respond(CertificateVerificationSchema, {
        result: expired ? "EXPIRED" : "VALID",
        learnerName: certificate.learnerName,
        title: certificate.title,
        organizationName: this.#store.tenant.name,
        issuedAt: certificate.issuedAt,
        expiresAt: certificate.expiresAt,
      });
    },
  };

  /* ---- gamification ---------------------------------------------------- */

  readonly gamification: ApiClient["gamification"] = {
    summary: async () => {
      await this.#settle();
      const user = this.#currentUser();
      const points = this.#pointsFor(user.id);

      const level =
        [...SEED_LEVELS].reverse().find((l) => points >= l.pointsRequired) ??
        SEED_LEVELS[0];
      const nextLevel = SEED_LEVELS.find((l) => l.pointsRequired > points) ?? null;
      return this.#respond(GamificationSummarySchema, {
        points,
        level,
        nextLevel,
        streak: this.#streakFor(user.id),
        badges: this.#store.badges.map((badge) => ({
          badge,
          earnedAt:
            this.#store.earnedBadges.find(
              (e) => e.userId === user.id && e.badgeId === badge.id,
            )?.earnedAt ?? null,
        })),
        recentEvents: this.#store.pointsEvents
          .filter((e) => e.userId === user.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 8),
      });
    },

    leaderboard: async (scope, period) => {
      await this.#settle();
      const user = this.#currentUser();

      // Both controls have to change something, or they are decoration. Scope
      // narrows to the groups the viewer is actually in; period narrows to the
      // points earned inside it.
      const myGroupIds = this.#store.groups
        .filter((group) => group.memberIds.includes(user.id))
        .map((group) => group.id);
      const inMyGroups = new Set(
        this.#store.groups
          .filter((group) => myGroupIds.includes(group.id))
          .flatMap((group) => group.memberIds),
      );

      const since =
        period === "ALL_TIME"
          ? null
          : period === "WEEK"
            ? new Date(Date.now() - 7 * 86_400_000)
            : new Date(Date.now() - 30 * 86_400_000);

      const candidates = this.#store.users.filter(
        (u) =>
          u.role === "LEARNER" &&
          u.status === "ACTIVE" &&
          u.preferences.leaderboardOptIn &&
          (scope === "ORGANIZATION" || inMyGroups.has(u.id)),
      );

      const entries = candidates
        .map((candidate) => ({
          user: candidate,
          points: this.#pointsFor(candidate.id, since),
        }))
        .filter((row) => row.points > 0)
        .sort((a, b) => b.points - a.points)
        .slice(0, 20)
        .map((row, index) => ({
          rank: index + 1,
          user: {
            id: row.user.id,
            firstName: row.user.firstName,
            lastName: row.user.lastName,
            avatarUrl: row.user.avatarUrl,
            email: row.user.email,
            role: row.user.role,
          },
          points: row.points,
          isViewer: row.user.id === user.id,
        }));

      return this.#respond(LeaderboardSchema, {
        scope,
        period,
        entries: this.#emptyMode ? [] : entries,
        viewerRank: entries.find((e) => e.isViewer)?.rank ?? null,
        viewerOptedIn: user.preferences.leaderboardOptIn,
      });
    },
  };

  /* ---- notes ----------------------------------------------------------- */

  readonly notes: ApiClient["notes"] = {
    list: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      const user = this.#currentUser();

      return this.#store.notes
        .filter((note) => note.userId === user.id)
        .map((note) => {
          const course = this.#courseById(note.courseId);
          const unit = this.#unitsFor(note.courseId).find((u) => u.id === note.unitId);
          return NoteWithContextSchema.parse({
            ...note,
            courseTitle: course.title,
            courseSlug: course.slug,
            unitTitle: unit?.title ?? "Removed lesson",
          });
        });
    },

    forUnit: async (unitId) => {
      await this.#settle();
      const user = this.#currentUser();
      return this.#store.notes
        .filter((note) => note.unitId === unitId && note.userId === user.id)
        .map((note) => NoteSchema.parse(note));
    },

    create: async (input) => {
      await this.#settle();
      const user = this.#currentUser();
      const section = this.#store.sections.find((s) =>
        s.units.some((u) => u.id === input.unitId),
      );
      if (!section) throw notFound("That lesson");

      const note = NoteSchema.parse({
        id: `not_${String(Date.now())}`,
        userId: user.id,
        courseId: section.courseId,
        unitId: input.unitId,
        positionSeconds: input.positionSeconds,
        body: input.body,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      this.#store.notes.push(note);
      this.#commit();
      return note;
    },

    update: async (noteId, body) => {
      await this.#settle();
      const index = this.#store.notes.findIndex((n) => n.id === noteId);
      const existing = this.#store.notes[index];
      if (index === -1 || !existing) throw notFound("That note");
      const updated = NoteSchema.parse({
        ...existing,
        body,
        updatedAt: new Date().toISOString(),
      });
      this.#store.notes[index] = updated;
      this.#commit();
      return updated;
    },

    remove: async (noteId) => {
      await this.#settle();
      this.#store.notes = this.#store.notes.filter((n) => n.id !== noteId);
      this.#commit();
    },
  };

  /* ---- notifications --------------------------------------------------- */

  readonly notifications: ApiClient["notifications"] = {
    list: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      const user = this.#currentUser();
      return this.#store.notifications
        .filter((n) => n.userId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((n) => NotificationSchema.parse(n));
    },

    unreadCount: async () => {
      await this.#settle();
      if (this.#emptyMode) return 0;
      const user = this.#currentUser();
      return this.#store.notifications.filter((n) => n.userId === user.id && !n.readAt)
        .length;
    },

    markRead: async (notificationId) => {
      await this.#settle();
      const index = this.#store.notifications.findIndex((n) => n.id === notificationId);
      const existing = this.#store.notifications[index];
      if (index === -1 || !existing) throw notFound("That notification");
      const updated = NotificationSchema.parse({
        ...existing,
        readAt: new Date().toISOString(),
      });
      this.#store.notifications[index] = updated;
      this.#commit();
      return updated;
    },

    markAllRead: async () => {
      await this.#settle();
      const user = this.#currentUser();
      const now = new Date().toISOString();
      for (const notification of this.#store.notifications) {
        if (notification.userId === user.id && !notification.readAt) {
          notification.readAt = now;
        }
      }
      this.#commit();
    },
  };

  /* ---- users and groups ------------------------------------------------ */

  readonly users: ApiClient["users"] = {
    list: async (params) => {
      await this.#settle();
      let list = [...this.#store.users];

      if (params?.search) {
        const needle = params.search.toLowerCase();
        list = list.filter(
          (u) =>
            `${u.firstName} ${u.lastName}`.toLowerCase().includes(needle) ||
            u.email.toLowerCase().includes(needle),
        );
      }
      if (params?.role) list = list.filter((u) => u.role === params.role);
      if (params?.status) list = list.filter((u) => u.status === params.status);
      if (params?.groupId) {
        const group = this.#store.groups.find((g) => g.id === params.groupId);
        const members = new Set(group?.memberIds ?? []);
        list = list.filter((u) => members.has(u.id));
      }

      const page = this.#page(list, params?.limit ?? 25);
      return { ...page, items: page.items.map((u) => UserSchema.parse(u)) };
    },

    get: async (userId) => {
      await this.#settle();
      const user = this.#store.users.find((u) => u.id === userId);
      if (!user) throw notFound("That person");

      return this.#respond(UserDetailSchema, {
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          avatarUrl: user.avatarUrl,
          email: user.email,
          role: user.role,
        },
        groupNames: this.#store.groups
          .filter((g) => g.memberIds.some((memberId) => memberId === userId))
          .map((g) => g.name),
        enrollments: this.#store.enrollments
          .filter((e) => e.userId === userId)
          .map((e) => this.#enrolledCourse(e)),
        certificateCount: this.#store.certificates.filter((c) => c.userId === userId)
          .length,
        pointsTotal: this.#pointsFor(userId),
        lastActiveAt: user.lastActiveAt,
      });
    },

    invite: async (input) => {
      await this.#settle();
      return { invited: input.emails.length };
    },

    deactivate: async (userId) => {
      await this.#settle();
      const index = this.#store.users.findIndex((u) => u.id === userId);
      const existing = this.#store.users[index];
      if (index === -1 || !existing) throw notFound("That person");
      const updated = UserSchema.parse({ ...existing, status: "DEACTIVATED" });
      this.#store.users[index] = updated;
      this.#commit();
      return updated;
    },

    reactivate: async (userId) => {
      await this.#settle();
      const index = this.#store.users.findIndex((u) => u.id === userId);
      const existing = this.#store.users[index];
      if (index === -1 || !existing) throw notFound("That person");
      const updated = UserSchema.parse({ ...existing, status: "ACTIVE" });
      this.#store.users[index] = updated;
      this.#commit();
      return updated;
    },
  };

  readonly groups: ApiClient["groups"] = {
    list: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return this.#store.groups.map((g) => GroupSchema.parse(g));
    },

    get: async (groupId) => {
      await this.#settle();
      const group = this.#store.groups.find((g) => g.id === groupId);
      if (!group) throw notFound("That group");
      return GroupSchema.parse(group);
    },
  };

  /* ---- reports --------------------------------------------------------- */

  readonly reports: ApiClient["reports"] = {
    dashboard: async () => {
      await this.#settle();

      const overdue = this.#store.enrollments.filter(
        (e) => e.status === "OVERDUE",
      ).length;
      const toGrade = this.#store.submissions.filter(
        (s) => s.status === "SUBMITTED",
      ).length;
      const drafts = this.#store.courses.filter((c) => c.status === "DRAFT").length;
      const invited = this.#store.users.filter((u) => u.status === "INVITED").length;
      const expiring = this.#store.certificates.filter(
        (c) =>
          c.expiresAt !== null &&
          new Date(c.expiresAt).getTime() - Date.now() < 30 * 86_400_000,
      ).length;

      const actions = [
        {
          kind: "OVERDUE_LEARNERS",
          count: overdue,
          label: "learners overdue across all courses",
          actionLabel: "Send reminders",
          href: "/admin/reports",
          tone: "urgent",
        },
        {
          kind: "SUBMISSIONS_TO_GRADE",
          count: toGrade,
          label: "submissions waiting to be graded",
          actionLabel: "Grade now",
          href: "/admin/grading",
          tone: "attention",
        },
        {
          kind: "DRAFT_COURSES",
          count: drafts,
          label: "draft courses not yet published",
          actionLabel: "Review drafts",
          href: "/admin/courses",
          tone: "neutral",
        },
        {
          kind: "EXPIRING_CERTIFICATES",
          count: expiring,
          label: "certificates expiring in the next 30 days",
          actionLabel: "See who",
          href: "/admin/certificates",
          tone: "attention",
        },
        {
          kind: "PENDING_INVITES",
          count: invited,
          label: "people invited but not signed up",
          actionLabel: "Resend invites",
          href: "/admin/users",
          tone: "neutral",
        },
      ].filter((action) => action.count > 0);

      const completions30Days = Array.from({ length: 30 }, (_, index) => {
        const date = new Date(Date.now() - (29 - index) * 86_400_000);
        return {
          date: date.toISOString(),
          // Deterministic shape with a weekly dip, so the chart looks like real usage.
          completions: Math.max(
            0,
            Math.round(4 + Math.sin(index / 3) * 3 - (index % 7 === 0 ? 3 : 0)),
          ),
        };
      });

      const topCourses = this.#store.courses
        .filter((c) => c.status === "PUBLISHED")
        .map((course) => {
          const rows = this.#store.enrollments.filter((e) => e.courseId === course.id);
          const completed = rows.filter((e) => e.status === "COMPLETED").length;
          return {
            courseId: course.id,
            title: course.title,
            enrolled: rows.length,
            completed,
            completionRate:
              rows.length === 0 ? 0 : Math.round((completed / rows.length) * 100),
          };
        })
        .sort((a, b) => b.enrolled - a.enrolled)
        .slice(0, 5);

      return this.#respond(AdminDashboardSchema, {
        actions: this.#emptyMode ? [] : actions,
        activeLearners30Days: this.#store.users.filter(
          (u) =>
            u.lastActiveAt !== null &&
            Date.now() - new Date(u.lastActiveAt).getTime() < 30 * 86_400_000,
        ).length,
        totalLearners: this.#store.users.filter((u) => u.role === "LEARNER").length,
        completions30Days,
        topCourses: this.#emptyMode ? [] : topCourses,
        recentActivity: this.#emptyMode ? [] : this.#store.activity,
        setupChecklist: null,
      });
    },

    courseCompletion: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];

      return this.#store.courses
        .filter((c) => c.status === "PUBLISHED")
        .map((course) => {
          const rows = this.#store.enrollments.filter((e) => e.courseId === course.id);
          const completed = rows.filter((e) => e.status === "COMPLETED").length;
          return {
            courseId: course.id,
            title: course.title,
            category: course.category,
            enrolled: rows.length,
            completed,
            inProgress: rows.filter((e) => e.status === "IN_PROGRESS").length,
            overdue: rows.filter((e) => e.status === "OVERDUE").length,
            completionRate:
              rows.length === 0 ? 0 : Math.round((completed / rows.length) * 100),
            averageMinutes: course.estimatedMinutes,
          };
        });
    },

    learnerProgress: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];

      return this.#store.users
        .filter((u) => u.role === "LEARNER" && u.status === "ACTIVE")
        .map((user) => {
          const rows = this.#store.enrollments.filter((e) => e.userId === user.id);
          return {
            user: {
              id: user.id,
              firstName: user.firstName,
              lastName: user.lastName,
              avatarUrl: user.avatarUrl,
              email: user.email,
              role: user.role,
            },
            groupNames: this.#store.groups
              .filter((g) => g.memberIds.includes(user.id))
              .map((g) => g.name),
            assigned: rows.length,
            completed: rows.filter((e) => e.status === "COMPLETED").length,
            overdue: rows.filter((e) => e.status === "OVERDUE").length,
            minutesLearned: this.#pointsFor(user.id),
            lastActiveAt: user.lastActiveAt,
          };
        });
    },
  };

  readonly settings: ApiClient["settings"] = {
    tenant: async () => {
      await this.#settle();
      return TenantSchema.parse(this.#store.tenant);
    },
  };

  /** Dev toolbar: throw away session mutations and start from the seed again. */
  reset(): void {
    this.#store = loadStore();
  }

  replaceStore(store: MockStore): void {
    this.#store = store;
    this.#commit();
  }
}

/** Removes the answer key so the browser never receives it. */
function stripAnswerKey(question: Quiz["questions"][number]) {
  switch (question.type) {
    case "SINGLE": {
      const { correctOptionId: _c, explanation: _e, ...rest } = question;
      return rest;
    }
    case "MULTIPLE": {
      const { correctOptionIds: _c, explanation: _e, ...rest } = question;
      return rest;
    }
    case "TRUE_FALSE": {
      const { correctAnswer: _c, explanation: _e, ...rest } = question;
      return rest;
    }
    case "FILL_BLANK": {
      const { acceptedAnswers: _c, explanation: _e, ...rest } = question;
      return rest;
    }
    case "MATCHING": {
      const { explanation: _e, ...rest } = question;
      return rest;
    }
    case "ORDERING": {
      const { explanation: _e, ...rest } = question;
      return { ...rest, items: shuffleBySeed(question.items, question.id) };
    }
    case "FREE_TEXT": {
      const { sampleAnswer: _s, explanation: _e, ...rest } = question;
      return rest;
    }
  }
}

/**
 * Deterministic shuffle, seeded from a string.
 *
 * Ordering questions are stored in the correct order, so handing them over
 * untouched would mean the answer is already filled in. A real API would
 * shuffle per attempt; seeding from the question id keeps the order stable
 * across refetches and identical on the server and the client, which matters
 * while the same mock renders both.
 */
function shuffleBySeed<T>(items: readonly T[], seed: string): T[] {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619) >>> 0;
  }

  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };

  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }

  // A shuffle is allowed to land on the original order, and for four items it
  // does one time in twenty-four. Nudging it keeps the question a question.
  const first = out[0];
  const second = out[1];
  if (out.length > 1 && first !== undefined && second !== undefined) {
    if (out.every((item, index) => item === items[index])) {
      out[0] = second;
      out[1] = first;
    }
  }

  return out;
}

/** Grades one answer against its question. Free text is always manual. */
function gradeAnswer(
  question: Quiz["questions"][number],
  answer: QuizAnswer | undefined,
): boolean {
  if (!answer) return false;

  switch (question.type) {
    case "SINGLE":
      return answer.type === "SINGLE" && answer.optionId === question.correctOptionId;
    case "MULTIPLE": {
      if (answer.type !== "MULTIPLE") return false;
      const expected = new Set(question.correctOptionIds);
      return (
        answer.optionIds.length === expected.size &&
        answer.optionIds.every((id) => expected.has(id))
      );
    }
    case "TRUE_FALSE":
      return answer.type === "TRUE_FALSE" && answer.value === question.correctAnswer;
    case "FILL_BLANK":
      return (
        answer.type === "FILL_BLANK" &&
        question.acceptedAnswers.some(
          (accepted) =>
            accepted.toLowerCase().trim() === answer.text.toLowerCase().trim(),
        )
      );
    case "MATCHING":
      return (
        answer.type === "MATCHING" &&
        question.pairs.every((pair) =>
          answer.matches.some(
            (match) => match.leftId === pair.id && match.rightId === pair.id,
          ),
        )
      );
    case "ORDERING":
      return (
        answer.type === "ORDERING" &&
        answer.itemIds.length === question.items.length &&
        answer.itemIds.every((id, index) => id === question.items[index]?.id)
      );
    case "FREE_TEXT":
      // Graded by a person; never auto-marked correct.
      return false;
  }
}
