import {
  ActivityEventSchema,
  AdminDashboardSchema,
  fullName,
  PERSON_ROLE_LABEL,
  ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER,
  AssignmentSchema,
  BadgeSchema,
  CertificateRowSchema,
  CertificateSchema,
  CertificateVerificationSchema,
  CourseCompletionSchema,
  CourseDeleteCheckSchema,
  CourseDetailSchema,
  CourseOutlineSchema,
  GradingQueueItemSchema,
  CourseSchema,
  UserSummarySchema,
  SurveyResultsSchema,
  CourseSummarySchema,
  EnrolPreviewSchema,
  EnrolledCourseSchema,
  EnrollmentSchema,
  FrontDoorSignInSchema,
  GamificationSummarySchema,
  GroupSchema,
  InvitePreviewSchema,
  LeaderboardSchema,
  LevelSchema,
  LearnerHomeSchema,
  LearningPathSchema,
  NoteSchema,
  NoteWithContextSchema,
  NotificationSchema,
  PointsEventSchema,
  PathDetailSchema,
  PendingAnswerSchema,
  PlayerUnitSchema,
  PublishCheckSchema,
  QuestionResultSchema,
  QuizAttemptSchema,
  QuizForLearnerSchema,
  QuizSchema,
  SectionSchema,
  SessionSchema,
  StoredFileSchema,
  SubmissionSchema,
  TenantSchema,
  UnitProgressSchema,
  UnitSchema,
  UserDetailSchema,
  UserSchema,
  CertificateTemplateSchema,
  COURSE_SUMMARY_PLACEHOLDER,
  DEFAULT_CERTIFICATE_DESIGN,
  DEFAULT_CERTIFICATE_FIELDS,
  isPageUnitType,
  leadTypeOf,
  lessonImportTypeProblem,
  newPageFor,
  newSurvey,
  surveyAnswersProblem,
  tallySurvey,
  creditableWatchSeconds,
  firstUnfinishedUnitId,
  lockedUnitIds,
  requiredWatchSeconds,
  timedBlocksOf,
  FILE_RULES,
  OrganisationSettingsSchema,
  emailDomainAllowed,
  describeExtensions,
  extensionOf,
  formatFileLimit,
  isRenewed,
  IMPORT_DEFAULT_CATEGORY,
  IMPORT_EXTENSIONS,
  IMPORT_MAX_BYTES,
  ImportedCourseSchema,
  ImportedLessonSchema,
  PageContentSchema,
  slugProblem,
  submissionRules,
  type ApiError,
  type FilePurpose,
  type StoredFile,
  type Certificate,
  type Course,
  type CourseDetail,
  type EnrolledCourse,
  type Enrollment,
  type Group,
  type Paginated,
  type PendingAnswer,
  type Permission,
  type Quiz,
  type QuestionResult,
  type QuizAnswer,
  type QuizAttempt,
  type Section,
  type TodoItem,
  type Unit,
  type UnitType,
  type User,
  type UserPreferences,
  COURSE_TEMPLATES,
  EnrolRequestSchema,
  SavePathRequestSchema,
  CreatedFromTemplateSchema,
  OUTLINE_REPEATED_MESSAGE,
  PublishResultSchema,
  checkOutlinePlan,
  findPageProblem,
  publishIssues,
  CORELEARN_SUPPORT_EMAIL,
  FEATURE_OFF,
  courseCompletionTable,
  learnerProgressTable,
  organisationFeatureLabel,
  reportCsv,
  reportFileName,
  type ExportableReport,
  type ReportRange,
  nextUnitOf,
  questionRowOf,
  rollUpEnrollment,
  toDoList,
  withheldContent,
  type ReadinessRow,
} from "@corelearn/contracts";
import type { z } from "zod";

import type { ApiClient, ClientView } from "../client";
import {
  ApiClientError,
  forbidden,
  notFound,
  unauthenticated,
  validationFailed,
} from "../errors";
import { LATENCY_RANGES, type MockConfigStore, type Persona } from "./config";
import { SEED_LEVELS } from "./seed";
import { loadStore, saveStore, type MockStore } from "./store";

/**
 * What authored-but-not-yet-written content looks like.
 *
 * Deliberately recognisable rather than blank: the publish check matches on
 * these exact values to tell an untouched unit from one an author meant to
 * leave short.
 */
const PLACEHOLDER_INSTRUCTIONS = ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER;

/** A handoff from the bare domain, in the mock: this, then who signed in. */
const MOCK_HANDOFF = "mock-handoff:";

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
    "path:manage",
    "enrollment:manage",
    "submission:grade",
    "report:view",
  ],
  LEARNER: [],
};

/**
 * The data a client works on, in a box so that `forView` can hand the same
 * box to a second client. Two clients each loading their own copy would each
 * save over the other's changes.
 */
type MockData = {
  store: MockStore;
  /**
   * What has been uploaded in this tab, by id.
   *
   * Kept out of the store, which lives in sessionStorage and would be filled
   * by one lesson PDF. A hand-in looks its files up here — so it can attach
   * only what was uploaded since the page loaded, much as the API forgets an
   * upload nothing used by the next day.
   */
  uploads: Map<string, StoredFile>;
};

export class MockApiClient implements ApiClient {
  #data: MockData;
  readonly #config: MockConfigStore;

  /** The instructor area's client says "teaching", as the API's does. */
  readonly #view: ClientView | null;

  constructor(config: MockConfigStore, options: { view?: ClientView } = {}) {
    this.#config = config;
    this.#view = options.view ?? null;
    this.#data = { store: loadStore(), uploads: new Map() };
  }

  /**
   * This client as another area sees it — the instructor area's, say — on
   * the same data and settings, so a change made in one is there in the other.
   */
  forView(view: ClientView): MockApiClient {
    const sibling = new MockApiClient(this.#config, { view });
    sibling.#adopt(this.#data);
    return sibling;
  }

  #adopt(data: MockData): void {
    this.#data = data;
  }

  get #store(): MockStore {
    return this.#data.store;
  }

  set #store(store: MockStore) {
    this.#data.store = store;
  }

  get #uploads(): Map<string, StoredFile> {
    return this.#data.uploads;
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

  /**
   * As the API's `RequestContext.teacherId()`: an instructor's administrative
   * requests see the courses they teach, and so do an administrator's from
   * the instructor area. Null sees everything. DECISIONS 216.
   */
  #teacherId(): string | null {
    const user = this.#currentUser();
    if (user.role === "INSTRUCTOR") return user.id;
    return this.#view === "teaching" ? user.id : null;
  }

  /** Every course, or — limited to a teacher — the ones they teach. */
  #inView(courseId: string | null): boolean {
    const teacher = this.#teacherId();
    if (teacher === null) return true;
    return this.#store.courses.some(
      (course) =>
        course.id === courseId && course.instructorIds.some((id) => id === teacher),
    );
  }

  #courseOfUnit(unitId: string): string | null {
    const section = this.#store.sections.find((candidate) =>
      candidate.units.some((unit) => unit.id === unitId),
    );
    return section?.courseId ?? null;
  }

  #courseOfSubmission(submission: { assignmentId: string }): string | null {
    const assignment = this.#store.assignments.find(
      (candidate) => candidate.id === submission.assignmentId,
    );
    return assignment ? this.#courseOfUnit(assignment.unitId) : null;
  }

  #courseOfAttempt(attempt: { quizId: string }): string | null {
    const quiz = this.#store.quizzes.find((candidate) => candidate.id === attempt.quizId);
    return quiz ? this.#courseOfUnit(quiz.unitId) : null;
  }

  /** An instructor enrols on their own courses and paths, as the API allows. */
  #assertEnrolsOnlyTheirs(input: {
    courseIds: readonly string[];
    pathIds: readonly string[];
  }): void {
    const teacher = this.#teacherId();
    if (teacher === null) return;
    const creators = this.#store.organisation.pathCreators;
    if (
      !input.courseIds.every((id) => this.#inView(id)) ||
      !input.pathIds.every((id) => creators[id] === teacher)
    ) {
      throw forbidden();
    }
  }

  /**
   * As the API's `canEditCourse`: an administrator edits any course, an
   * instructor the ones they teach, a learner none.
   */
  #canEditCourse(courseId: string | null): boolean {
    const user = this.#currentUser();
    if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") return true;
    if (user.role !== "INSTRUCTOR") return false;
    return this.#store.courses.some(
      (course) => course.id === courseId && course.instructorIds.includes(user.id),
    );
  }

  #assertCanEditCourse(courseId: string | null): void {
    if (!this.#canEditCourse(courseId)) throw forbidden();
  }

  /**
   * As the API's `assertMayOpenLesson`, for a lesson's quiz or assignment:
   * somebody on the course, once the lesson has opened, or somebody who may
   * edit it. DECISIONS 319.
   */
  #assertMayOpenLesson(unitId: string): void {
    const courseId = this.#courseOfUnit(unitId);
    if (courseId === null) throw notFound("That lesson");
    const user = this.#currentUser();
    const enrolled = this.#store.enrollments.some(
      (e) => e.userId === user.id && e.courseId === courseId,
    );
    if (!enrolled && !this.#canEditCourse(courseId)) {
      throw notAllowedError("Only people on the course can open this lesson.");
    }
    this.#assertOpen(unitId);
  }

  /**
   * As the API's `assertMayReadBrief`: whoever may edit the course reads an
   * assignment's brief even while it is locked for them as a learner.
   * DECISIONS 321.
   */
  #assertMayReadBrief(unitId: string): void {
    const courseId = this.#courseOfUnit(unitId);
    // An administrator edits any course, but a lesson on none is refused below.
    if (courseId !== null && this.#canEditCourse(courseId)) return;
    this.#assertMayOpenLesson(unitId);
  }

  /** An instructor manages the paths they made; an administrator, any. */
  #assertCanManagePath(pathId: string): void {
    const user = this.#currentUser();
    if (user.role !== "INSTRUCTOR") return;
    if (this.#store.organisation.pathCreators[pathId] !== user.id) throw forbidden();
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

  /** Every lesson in every course. */
  #allUnits(): Unit[] {
    return this.#store.sections.flatMap((section) => section.units);
  }

  #unitsFor(courseId: string): Unit[] {
    return this.#sectionsFor(courseId).flatMap((section) => section.units);
  }

  /** A unit as the shared readiness rules read it, with its quiz or brief. */
  #readinessOf(unit: Unit): ReadinessRow & { title: string } {
    const { content } = unit;
    const quiz =
      content.type === "QUIZ"
        ? this.#store.quizzes.find((candidate) => candidate.id === content.quizId)
        : undefined;
    const assignment =
      content.type === "ASSIGNMENT"
        ? this.#store.assignments.find(
            (candidate) => candidate.id === content.assignmentId,
          )
        : undefined;
    return {
      id: unit.id,
      title: unit.title,
      content,
      quiz: quiz ? { questions: quiz.questions.map(questionRowOf) } : null,
      assignment: assignment ? { instructions: assignment.instructions } : null,
    };
  }

  /**
   * When each lesson was opened, its watched time last credited and the last
   * write made to it, by `enrollmentId:unitId`. The API keeps them on the
   * progress row; the contract does not carry them, so the mock keeps them
   * here, for this tab.
   */
  #lessonClocks = new Map<
    string,
    { openedAt: number; creditedAt: number | null; writtenAt: number }
  >();

  /** The lessons of a course still locked for an enrolment, as the API works them out. */
  #locksFor(
    courseId: string,
    enrollmentId: string | undefined,
  ): { locked: Set<string>; finishFirst: Unit | null } {
    const course = this.#store.courses.find((candidate) => candidate.id === courseId);
    if (!enrollmentId || !course?.lessonsInOrder) {
      return { locked: new Set(), finishFirst: null };
    }
    const units = this.#unitsFor(courseId);
    const ids = units.map((unit) => unit.id);
    const done = new Set(
      this.#store.unitProgress
        .filter((p) => p.enrollmentId === enrollmentId && p.status === "COMPLETED")
        .map((p) => p.unitId),
    );
    const firstId = firstUnfinishedUnitId(ids, done);
    return {
      locked: lockedUnitIds(ids, done),
      finishFirst: units.find((unit) => unit.id === firstId) ?? null,
    };
  }

  /** Refuses anything done to a lesson that has not opened for the signed-in learner. */
  #assertOpen(unitId: string): void {
    const section = this.#store.sections.find((candidate) =>
      candidate.units.some((unit) => unit.id === unitId),
    );
    if (!section) return;
    const user = this.#currentUser();
    const enrollment = this.#store.enrollments.find(
      (e) => e.userId === user.id && e.courseId === section.courseId,
    );
    const locks = this.#locksFor(section.courseId, enrollment?.id);
    if (locks.locked.has(unitId))
      throw lessonLockedError(locks.finishFirst?.title ?? null);
  }

  /**
   * Written answers nobody has read yet, one per answer, oldest first.
   *
   * Shared by the marking queue and the dashboard card that links to it, so
   * the card's number is the number of rows the marker finds — as in the API,
   * where both read apps/api/src/quizzes/pending-answers.ts.
   */
  #pendingAnswers(): PendingAnswer[] {
    return (
      this.#store.quizAttempts
        .filter(
          (attempt) =>
            attempt.awaitingMarking && this.#inView(this.#courseOfAttempt(attempt)),
        )
        .flatMap((attempt) => {
          const quiz = this.#store.quizzes.find((q) => q.id === attempt.quizId);
          if (!quiz) return [];
          const section = this.#store.sections.find((candidate) =>
            candidate.units.some((unit) => unit.id === quiz.unitId),
          );
          const course = this.#store.courses.find((c) => c.id === section?.courseId);

          return attempt.results
            .filter((result) => result.needsMarking)
            .flatMap((result) => {
              const question = quiz.questions.find((q) => q.id === result.questionId);
              const answer = attempt.answers.find(
                (a) => a.questionId === result.questionId,
              );
              if (question?.type !== "FREE_TEXT") return [];
              if (answer?.type !== "FREE_TEXT") return [];

              return [
                PendingAnswerSchema.parse({
                  attemptId: attempt.id,
                  questionId: question.id,
                  userId: attempt.userId,
                  quizTitle: quiz.title,
                  courseTitle: course?.title ?? "A course that has been removed",
                  prompt: question.prompt,
                  sampleAnswer: question.sampleAnswer,
                  answerText: answer.text,
                  pointsAvailable: question.points,
                  submittedAt: attempt.submittedAt ?? attempt.startedAt,
                }),
              ];
            });
        })
        // Oldest first: somebody has been waiting since the top of the list.
        .sort(
          (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
        )
    );
  }

  /**
   * Recomputes what the course derives from its outline, then returns it.
   *
   * `unitCount` and `estimatedMinutes` are explicitly "never entered by hand"
   * in the contract, so every authoring mutation has to put them right. Doing
   * it in one place is what stops a delete from leaving a course claiming
   * forty minutes of content it no longer has.
   */
  #resyncCourse(courseId: string): CourseDetail {
    const index = this.#store.courses.findIndex((c) => c.id === courseId);
    const existing = this.#store.courses[index];
    if (index === -1 || !existing) throw notFound("That course");

    const sections = this.#sectionsFor(courseId);
    const units = sections.flatMap((section) => section.units);

    const updated = CourseSchema.parse({
      ...existing,
      unitCount: units.length,
      estimatedMinutes: units.reduce((sum, unit) => sum + unit.estimatedMinutes, 0),
      updatedAt: new Date().toISOString(),
    });
    this.#store.courses[index] = updated;

    // Every enrolment's progress percentage is over a unit count that just
    // changed, so they all have to be recalculated rather than left stale.
    for (const enrollment of this.#store.enrollments.filter(
      (e) => e.courseId === courseId,
    )) {
      this.#recalculate(enrollment.id);
    }

    this.#commit();
    return CourseDetailSchema.parse({
      ...updated,
      sections: this.#sectionsFor(courseId),
    });
  }

  #sectionById(sectionId: string): Section {
    const section = this.#store.sections.find((item) => item.id === sectionId);
    if (!section) throw notFound("That module");
    return section;
  }

  #sectionHolding(unitId: string): Section {
    const section = this.#store.sections.find((item) =>
      item.units.some((unit) => unit.id === unitId),
    );
    if (!section) throw notFound("That lesson");
    return section;
  }

  /** Writes a section back, re-parsed, wherever it currently sits. */
  #replaceSection(next: Section): void {
    const index = this.#store.sections.findIndex((item) => item.id === next.id);
    if (index === -1) return;
    this.#store.sections[index] = SectionSchema.parse(next);
  }

  /**
   * Everything that hangs off a unit, removed with it.
   *
   * A deleted unit leaves a quiz nobody can reach, attempts against it, an
   * assignment with submissions, notes and per-unit progress. Progress is the
   * one that actually breaks something: a completed unit that no longer exists
   * keeps counting towards a percentage whose denominator has shrunk.
   */
  /** As the API counts it, for the delete question and the delete itself. */
  #whatDeletingTakes(courseId: string) {
    if (!this.#store.courses.some((course) => course.id === courseId)) {
      throw notFound("That course");
    }
    const enrolments = this.#store.enrollments.filter(
      (e) => e.courseId === courseId,
    ).length;
    const certificates = this.#store.certificates.filter(
      (certificate) => certificate.courseId === courseId,
    ).length;
    const has = (ids: readonly string[]) => ids.includes(courseId);

    return {
      enrolments,
      certificates,
      paths: this.#store.paths.filter((path) => has(path.courseIds)).length,
      groups: this.#store.groups.filter((group) => has(group.autoEnrollCourseIds)).length,
      dependents: this.#store.courses.filter((course) =>
        has(course.prerequisiteCourseIds),
      ).length,
      canDelete: enrolments === 0 && certificates === 0,
    };
  }

  #detachUnit(unit: Unit): void {
    const quizIds = this.#store.quizzes
      .filter((quiz) => quiz.unitId === unit.id)
      .map((quiz) => quiz.id);
    const assignmentIds = this.#store.assignments
      .filter((assignment) => assignment.unitId === unit.id)
      .map((assignment) => assignment.id);

    this.#store.quizzes = this.#store.quizzes.filter((q) => !quizIds.includes(q.id));
    this.#store.quizAttempts = this.#store.quizAttempts.filter(
      (attempt) => !quizIds.includes(attempt.quizId),
    );
    this.#store.assignments = this.#store.assignments.filter(
      (a) => !assignmentIds.includes(a.id),
    );
    this.#store.submissions = this.#store.submissions.filter(
      (submission) => !assignmentIds.includes(submission.assignmentId),
    );
    this.#store.notes = this.#store.notes.filter((note) => note.unitId !== unit.id);
    this.#store.unitProgress = this.#store.unitProgress.filter(
      (progress) => progress.unitId !== unit.id,
    );
  }

  /**
   * What a brand-new unit starts as.
   *
   * The block union has no empty case on purpose — `page.ts` says a video
   * block cannot be constructed without a playback URL — so a new lesson is
   * seeded with real, obviously-placeholder content and the publish check
   * flags it until an author replaces it. The alternative is loosening the
   * schema, which would throw away the guarantee the union exists for.
   */
  #placeholderUnit(type: UnitType, unitId: string) {
    if (isPageUnitType(type)) {
      // A page that starts with one block of the kind asked for, as the API's
      // placeholderFor makes it (decision 213).
      return {
        estimatedMinutes: type === "TEXT" ? 3 : 5,
        content: newPageFor(type, `${unitId}_b1`),
        completionCriteria:
          type === "EMBED"
            ? { kind: "MANUAL" as const }
            : { kind: "REACHED_END" as const },
      };
    }

    switch (type) {
      case "QUIZ": {
        // A quiz unit is not a quiz — it points at one, so the quiz has to
        // exist before the unit can reference it.
        const quizId = `qz_${unitId}`;
        this.#store.quizzes.push(
          QuizSchema.parse({
            id: quizId,
            unitId,
            title: "New quiz",
            passMark: 80,
            timeLimitSeconds: null,
            attemptsAllowed: null,
            shuffleQuestions: false,
            feedbackMode: "AFTER_SUBMIT",
            questions: [],
          }),
        );
        return {
          estimatedMinutes: 5,
          content: { type: "QUIZ" as const, quizId },
          completionCriteria: { kind: "PASSED_QUIZ" as const },
        };
      }
      case "SURVEY":
        // Its questions are its content, as the API makes it. DECISIONS 217.
        return {
          estimatedMinutes: 3,
          content: newSurvey(`${unitId}_q1`),
          completionCriteria: { kind: "SUBMITTED" as const },
        };
      case "ASSIGNMENT": {
        const assignmentId = `asg_${unitId}`;
        this.#store.assignments.push(
          AssignmentSchema.parse({
            id: assignmentId,
            unitId,
            title: "New assignment",
            instructions: PLACEHOLDER_INSTRUCTIONS,
            dueAt: null,
            allowFiles: true,
            allowText: true,
            acceptedFileTypes: [".pdf", ".docx", ".txt"],
            maxFileSizeBytes: 10 * 1024 * 1024,
          }),
        );
        return {
          estimatedMinutes: 15,
          content: { type: "ASSIGNMENT" as const, assignmentId },
          completionCriteria: { kind: "SUBMITTED" as const },
        };
      }
    }
  }

  /**
   * Creates one enrolment and the per-unit progress rows behind it.
   *
   * Shared by self-enrolment, the admin enrolment wizard and a group's
   * auto-enrol list. Returns null when the person is already on the course,
   * so callers can count what they actually created rather than what they
   * asked for.
   */
  #enrol(
    userId: string,
    courseId: string,
    source: Enrollment["source"],
    dueAt: string | null,
  ): Enrollment | null {
    const already = this.#store.enrollments.some(
      (e) => e.userId === userId && e.courseId === courseId,
    );
    if (already) return null;

    const course = this.#store.courses.find((c) => c.id === courseId);
    if (!course) return null;

    const id = `enr_${String(Date.now())}_${String(this.#store.enrollments.length)}`;
    const units = this.#unitsFor(courseId);

    const enrollment = EnrollmentSchema.parse({
      id,
      tenantId: this.#store.tenant.id,
      userId,
      courseId,
      source,
      status: "NOT_STARTED",
      progressPercent: 0,
      minutesRemaining: units.reduce((sum, u) => sum + u.estimatedMinutes, 0),
      unitsRemaining: units.length,
      dueAt:
        dueAt ??
        (course.dueInDays === null
          ? null
          : new Date(Date.now() + course.dueInDays * 86_400_000).toISOString()),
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
          blockPositions: {},
          blockWatched: {},
          completedAt: null,
        }),
      );
    }
    return enrollment;
  }

  /** Puts the named people on everything the group enrols its members on. */
  #applyAutoEnrolment(group: Group, userIds: readonly string[]): void {
    const courseIds = new Set(group.autoEnrollCourseIds);
    for (const pathId of group.autoEnrollPathIds) {
      const path = this.#store.paths.find((p) => p.id === pathId);
      for (const courseId of path?.courseIds ?? []) courseIds.add(courseId);
    }

    for (const userId of userIds) {
      for (const courseId of courseIds) {
        this.#enrol(userId, courseId, "GROUP", null);
      }
    }
  }

  /** Whether an assignment names anybody, group members included. */
  #hasAnyone(assign: {
    userIds: readonly string[];
    groupIds: readonly string[];
  }): boolean {
    return (
      assign.userIds.length > 0 ||
      assign.groupIds.some(
        (groupId) =>
          (this.#store.groups.find((g) => g.id === groupId)?.memberIds.length ?? 0) > 0,
      )
    );
  }

  #courseById(courseId: string): Course {
    const course = this.#store.courses.find((c) => c.id === courseId);
    if (!course) throw notFound("That course");
    return course;
  }

  #enrolledCourse(enrollment: Enrollment) {
    const course = this.#courseById(enrollment.courseId);
    const units = this.#unitsFor(course.id);
    const next = nextUnitOf({
      units: units.map((unit) => ({
        id: unit.id,
        title: unit.title,
        quizId: unit.content.type === "QUIZ" ? (unit.content.quizId as string) : null,
      })),
      completedUnitIds: new Set(
        this.#store.unitProgress
          .filter((p) => p.enrollmentId === enrollment.id && p.status === "COMPLETED")
          .map((p) => p.unitId as string),
      ),
      passedQuizIds: this.#passedQuizIds(enrollment.userId),
      finished: enrollment.completedAt !== null,
    });

    return {
      enrollment,
      course: CourseSummarySchema.parse(course),
      nextUnitTitle: next?.title ?? null,
      nextUnitId: next?.id ?? null,
    };
  }

  /** The viewer's enrolments, leaving out drafts, as the API does (DECISIONS 204). */
  #myEnrollments(): Enrollment[] {
    const user = this.#currentUser();
    return this.#store.enrollments.filter(
      (e) =>
        e.userId === user.id &&
        this.#store.courses.find((c) => c.id === e.courseId)?.status !== "DRAFT",
    );
  }

  /** The To do list, from the rows the API reads for it. DECISIONS 320. */
  #todo(enrolled: EnrolledCourse[]): TodoItem[] {
    const user = this.#currentUser();
    const renewals = new Map<string, string>(
      this.#store.certificates.flatMap((certificate) => {
        const { userId, courseId, expiresAt } = certificate;
        if (userId !== user.id || courseId === null || expiresAt === null) return [];
        return this.#expiringSoon(certificate) ? [[courseId, expiresAt] as const] : [];
      }),
    );

    return toDoList(
      enrolled.map((item) => ({
        item,
        renewBy: renewals.get(item.course.id) ?? null,
        lastOpenedAt: this.#lastOpenedAt(item.enrollment),
      })),
      new Date(),
    );
  }

  /** When the learner was last in a course, or null if they have not opened it. */
  #lastOpenedAt(enrollment: Enrollment): string | null {
    const times = this.#store.unitProgress
      .filter((p) => p.enrollmentId === enrollment.id && p.status !== "NOT_STARTED")
      .map(
        (p) =>
          this.#lessonClocks.get(`${p.enrollmentId}:${p.unitId}`)?.writtenAt ??
          // From the seed, or before this tab was reloaded: the clock is not kept.
          Date.parse(p.completedAt ?? enrollment.enrolledAt),
      );
    return times.length === 0 ? null : new Date(Math.max(...times)).toISOString();
  }

  /** The quizzes this learner has a passing attempt at. */
  #passedQuizIds(userId: string): Set<string> {
    return new Set(
      this.#store.quizAttempts
        .filter((attempt) => attempt.userId === userId && attempt.passed)
        .map((attempt) => attempt.quizId as string),
    );
  }

  /** Recomputes everything derived from per-unit progress, in one place. */
  #recalculate(enrollmentId: string): Enrollment {
    const index = this.#store.enrollments.findIndex((e) => e.id === enrollmentId);
    const enrollment = this.#store.enrollments[index];
    if (index === -1 || !enrollment) throw notFound("That enrolment");

    // The same arithmetic as the API's rollup, completion rule and all.
    // DECISIONS 288.
    const course = this.#courseById(enrollment.courseId);
    const units = this.#unitsFor(enrollment.courseId).map((unit) => ({
      id: unit.id,
      estimatedMinutes: unit.estimatedMinutes,
      quizId: unit.content.type === "QUIZ" ? (unit.content.quizId as string) : null,
      countsTowardCompletion: unit.countsTowardCompletion,
    }));
    const progress = this.#store.unitProgress.filter(
      (p) => p.enrollmentId === enrollmentId,
    );
    const rollup = rollUpEnrollment({
      units,
      completedUnitIds: new Set(
        progress.filter((p) => p.status === "COMPLETED").map((p) => p.unitId as string),
      ),
      passedQuizIds: this.#passedQuizIds(enrollment.userId),
      completionRule: course.completionRule,
      finishedBefore: enrollment.completedAt !== null,
      // A reset puts the rows back to not started, where the API deletes them.
      started: progress.some((p) => p.status !== "NOT_STARTED"),
      dueAt: enrollment.dueAt === null ? null : new Date(enrollment.dueAt),
      now: new Date(),
    });

    const updated = EnrollmentSchema.parse({
      ...enrollment,
      status: rollup.status,
      progressPercent: rollup.progressPercent,
      minutesRemaining: rollup.minutesRemaining,
      unitsRemaining: rollup.unitsRemaining,
      completedAt: rollup.justCompleted
        ? new Date().toISOString()
        : enrollment.completedAt,
      lastUnitId: rollup.nextUnitId ?? enrollment.lastUnitId,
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
      this.#config.set({ persona: personaFor(user.role) });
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

    redeemHandoff: async (input) => {
      await this.#settle();
      const userId = input.token.startsWith(MOCK_HANDOFF)
        ? input.token.slice(MOCK_HANDOFF.length)
        : "";
      const user = this.#store.users.find((u) => u.id === userId);
      if (!user) {
        throw notAllowedError("That sign-in link has expired. Sign in again.");
      }
      this.#config.set({ persona: personaFor(user.role) });
      return this.auth.me();
    },
  };

  /*
   * The mock is one organisation, so the bare domain's answer is always to go
   * straight on — to this same app, with a token naming who signed in. Any
   * password works, as it does for signing in.
   */
  readonly frontDoor: ApiClient["frontDoor"] = {
    signIn: async (input) => {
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
      return this.#respond(FrontDoorSignInSchema, {
        kind: "continue",
        organisation: {
          slug: this.#store.tenant.slug,
          name: this.#store.tenant.name,
          url:
            typeof window === "undefined"
              ? "http://localhost:3001"
              : window.location.origin,
        },
        token: `${MOCK_HANDOFF}${user.id}`,
      });
    },

    forgotPassword: async () => {
      await this.#settle();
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
        todo: this.#todo(enrolled),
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
      if (params?.stage) list = list.filter((c) => c.stage === params.stage);
      if (params?.level) list = list.filter((c) => c.level === params.level);
      if (params?.instructorId) {
        list = list.filter((c) => c.instructorIds.includes(params.instructorId!));
      }
      list = list.filter((c) => this.#inView(c.id));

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
      if (params?.level) list = list.filter((c) => c.level === params.level);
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

    catalogLevels: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      const levels = this.#store.courses
        .filter((c) => c.status === "PUBLISHED" && c.visibility === "CATALOG")
        .flatMap((c) => (c.level === null ? [] : [c.level]));
      return [...new Set(levels)].sort();
    },

    categories: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return [...new Set(this.#store.courses.map((c) => c.category))].sort();
    },

    allCategories: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return [...new Set(this.#store.courses.map((c) => c.category))].sort();
    },

    stagesAndLevels: async () => {
      await this.#settle();
      const courses = this.#emptyMode ? [] : this.#store.courses;
      const inUse = (values: (string | null)[]) =>
        [...new Set(values.filter((value): value is string => value !== null))].sort();
      return {
        stages: inUse(courses.map((c) => c.stage)),
        levels: inUse(courses.map((c) => c.level)),
      };
    },

    bySlug: async (slug) => {
      await this.#settle();
      const user = this.#currentUser();
      const course = this.#store.courses.find((c) => c.slug === slug);
      // A draft is for whoever builds courses, as on the API.
      const buildsCourses = PERMISSIONS_BY_ROLE[user.role].some((p) =>
        p.startsWith("course:"),
      );
      if (!course || (course.status === "DRAFT" && !buildsCourses)) {
        throw notFound("That course");
      }
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === course.id,
      );
      // An author previewing a course they are not on sees all of it.
      if (buildsCourses && !enrollment) {
        return this.#respond(CourseDetailSchema, {
          ...course,
          sections: this.#sectionsFor(course.id),
        });
      }
      // What a learner may not read yet comes without its content, as on the
      // API: a lesson not open yet, or any lesson of an assigned-only course
      // they are not on. DECISIONS 315.
      const { locked } = this.#locksFor(course.id, enrollment?.id);
      const withholdAll = !enrollment && course.visibility === "ASSIGNED_ONLY";
      return this.#respond(CourseDetailSchema, {
        ...course,
        sections: this.#sectionsFor(course.id).map((section) => ({
          ...section,
          units: section.units.map((unit) => ({
            ...unit,
            isLocked: locked.has(unit.id),
            content:
              withholdAll || locked.has(unit.id)
                ? withheldContent(unit.content)
                : unit.content,
          })),
        })),
      });
    },

    byId: async (courseId) => {
      await this.#settle();
      // The builder's copy, drafts and all: for whoever may edit this course.
      const user = this.#currentUser();
      if (!PERMISSIONS_BY_ROLE[user.role].some((p) => p.startsWith("course:"))) {
        throw forbidden();
      }
      this.#courseById(courseId);
      this.#assertCanEditCourse(courseId);
      return this.#respond(CourseDetailSchema, {
        ...this.#courseById(courseId),
        sections: this.#sectionsFor(courseId),
      });
    },

    outline: async (courseId) => {
      await this.#settle();
      const user = this.#currentUser();
      // A draft's outline is the builders', as its course page is.
      const draft = this.#store.courses.find((c) => c.id === courseId);
      if (
        draft?.status === "DRAFT" &&
        !PERMISSIONS_BY_ROLE[user.role].some((p) => p.startsWith("course:"))
      ) {
        throw notFound("That course");
      }
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === courseId,
      );
      const { locked } = this.#locksFor(courseId, enrollment?.id);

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
              status: locked.has(unit.id)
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
        summary: COURSE_SUMMARY_PLACEHOLDER,
        description: "",
        coverImageUrl: null,
        category: input.category,
        stage: input.stage ?? null,
        level: input.level ?? null,
        status: "DRAFT",
        visibility: "ASSIGNED_ONLY",
        estimatedMinutes: 0,
        instructorIds: [this.#currentUser().id],
        prerequisiteCourseIds: [],
        completionRule: "ALL_UNITS",
        certificateTemplateId: this.#store.organisation.defaultCertificateTemplateId,
        dueInDays: null,
        lessonsInOrder: false,
        unitCount: 0,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      });
      this.#store.courses.push(course);
      this.#commit();
      return course;
    },

    /**
     * A PDF is imported as the API does it: a draft course of one lesson
     * showing the PDF. A Word document is refused, because reading one needs
     * the server's .docx reader, which the demo does not carry. DECISIONS 303.
     */
    importDocument: async (params, file, options) => {
      await this.#settle();
      this.#currentUser();

      const extension = extensionOf(file.name);
      if (!(IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
        throw fileRejected(
          `A course can be started from ${describeExtensions(IMPORT_EXTENSIONS)} files. Save the document as one of those and try again.`,
        );
      }
      if (extension === ".docx") {
        throw fileRejected(
          "The demo cannot read Word documents. Import a PDF here, or a Word document on a real organisation.",
        );
      }
      if (file.size === 0) throw fileRejected("That file is empty.");
      const limit = IMPORT_MAX_BYTES[".pdf"];
      if (file.size > limit) {
        throw fileRejected(
          `That file is over ${formatFileLimit(limit)}, which is the limit here.`,
        );
      }
      options?.onProgress?.(1);

      const dot = file.name.lastIndexOf(".");
      const stem = (dot >= 0 ? file.name.slice(0, dot) : file.name)
        .replace(/_+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const title =
        params.title ?? (stem.length > 0 ? stem.slice(0, 200) : "Imported course");

      const course = await this.courses.create({
        title,
        category: params.category ?? IMPORT_DEFAULT_CATEGORY,
        templateId: null,
      });
      const withModule = await this.sections.create({
        courseId: course.id,
        title: "Module 1",
      });
      const sectionId = withModule.sections[0]?.id;
      if (sectionId === undefined) throw notFound("That module");
      const withLesson = await this.units.create({ sectionId, title, type: "PDF" });
      const unitId = withLesson.sections[0]?.units[0]?.id;
      if (unitId === undefined) throw notFound("That lesson");

      const imported = await this.units.update(unitId, {
        content: PageContentSchema.parse({
          type: "PAGE",
          blocks: [
            {
              id: `blk_${String(Date.now())}`,
              kind: "PDF",
              fileUrl: await standIn("LESSON_PDF", file),
              // The mock does not read the file; the viewer counts the pages.
              pageCount: 1,
              downloadable: true,
            },
          ],
        }),
      });
      return ImportedCourseSchema.parse({
        course: imported,
        imagesLeftOut: 0,
        tablesAsText: 0,
      });
    },

    update: async (courseId, input) => {
      await this.#settle();
      const index = this.#store.courses.findIndex((c) => c.id === courseId);
      const existing = this.#store.courses[index];
      if (index === -1 || !existing) throw notFound("That course");

      // Who teaches it is an administrator's decision, and only somebody who
      // can teach may, as the API has it. DECISIONS 217.
      if (input.instructorIds !== undefined) {
        const role = this.#currentUser().role;
        if (role !== "ADMIN" && role !== "SUPER_ADMIN") throw forbidden();
        // Somebody already on it may stay, whatever their role is now, as the
        // API has it. DECISIONS 313.
        const canTeach = (id: string) =>
          existing.instructorIds.some((already) => already === id) ||
          this.#store.users.some(
            (user) =>
              user.id === id &&
              (user.role === "INSTRUCTOR" ||
                user.role === "ADMIN" ||
                user.role === "SUPER_ADMIN"),
          );
        if (!input.instructorIds.every(canTeach)) {
          throw validationFailed({
            instructorIds: ["Only instructors and administrators can teach a course."],
          });
        }
      }

      const updated = CourseSchema.parse({
        ...existing,
        ...input,
        ...(input.instructorIds === undefined
          ? {}
          : { instructorIds: [...new Set(input.instructorIds)] }),
        updatedAt: new Date().toISOString(),
      });
      this.#store.courses[index] = updated;
      // The rule can finish or unfinish people, so they are rolled up again,
      // as the API's update does. DECISIONS 302.
      if (input.completionRule !== undefined) {
        for (const enrollment of this.#store.enrollments.filter(
          (e) => e.courseId === courseId,
        )) {
          this.#recalculate(enrollment.id);
        }
      }
      this.#commit();
      return updated;
    },

    createFromTemplate: async (input) => {
      // The mock's own steps, in the order the API takes them in one
      // transaction. DECISIONS 302.
      const template = COURSE_TEMPLATES[input.template];
      const course = await this.courses.create({
        title: input.title,
        category: input.category ?? template.category,
        stage: input.stage ?? null,
        level: input.level ?? null,
        templateId: null,
      });
      await this.courses.update(course.id, template.settings);
      const detail = await this.sections.plan({
        courseId: course.id,
        modules: template.modules.map((module) => ({
          id: null,
          title: module.title,
          lessons: module.lessons.map((lesson) => ({
            id: null,
            title: lesson.title,
            type: lesson.type,
          })),
        })),
      });

      const mayMakePaths = this.#currentUser().role !== "LEARNER";
      const path =
        template.makesPath && mayMakePaths
          ? await this.paths.save(
              SavePathRequestSchema.parse({
                pathId: null,
                title: input.title,
                description: "",
                courseIds: [course.id],
                enforceOrder: true,
                certificateTemplateId:
                  this.#store.organisation.defaultCertificateTemplateId,
              }),
            )
          : null;

      return this.#respond(CreatedFromTemplateSchema, {
        course: detail,
        pathId: path?.id ?? null,
      });
    },

    publishCheck: async (courseId) => {
      await this.#settle();
      const course = this.#courseById(courseId);
      // The API's checklist, on the same rows. DECISIONS 288.
      const issues = publishIssues({
        summary: course.summary,
        coverImageUrl: course.coverImageUrl,
        sections: this.#sectionsFor(courseId).map((section) => ({
          id: section.id,
          title: section.title,
          units: section.units.map((unit) => this.#readinessOf(unit)),
        })),
      });

      return this.#respond(PublishCheckSchema, {
        issues,
        canPublish: !issues.some((issue) => issue.blocking),
      });
    },

    publish: async (courseId, input = {}) => {
      await this.#settle();
      const assign = input.assign ?? null;

      const index = this.#store.courses.findIndex((c) => c.id === courseId);
      const existing = this.#store.courses[index];
      if (index === -1 || !existing) throw notFound("That course");

      // Refused before anything changes, so a failed enrolment publishes
      // nothing, as the API's single transaction does.
      if (assign && !this.#hasAnyone(assign)) {
        throw notAllowedError("Choose at least one course and one person.");
      }

      // Given to people when already live, it only enrols, as the API has it.
      // DECISIONS 302.
      if (assign === null || existing.status !== "PUBLISHED") {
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
        this.#store.courses[index] = CourseSchema.parse({
          ...existing,
          status: "PUBLISHED",
          updatedAt: new Date().toISOString(),
        });
        this.#commit();
      }

      const before = new Set(
        this.#store.enrollments.filter((e) => e.courseId === courseId).map((e) => e.id),
      );
      const created = assign
        ? (
            await this.enrollments.create(
              EnrolRequestSchema.parse({
                courseIds: [courseId],
                pathIds: [],
                userIds: assign.userIds,
                groupIds: assign.groupIds,
                dueAt: assign.dueAt,
              }),
            )
          ).created
        : 0;
      // Emailed: active, and not switched off, as the API's notifier decides.
      const emailCount = this.#store.enrollments
        .filter((e) => e.courseId === courseId && !before.has(e.id))
        .filter((e) => {
          const user = this.#store.users.find((u) => u.id === e.userId);
          return (
            user?.status === "ACTIVE" && user.preferences.notifications.courseAssigned
          );
        }).length;

      return this.#respond(PublishResultSchema, {
        course: CourseDetailSchema.parse({
          ...this.#courseById(courseId),
          sections: this.#sectionsFor(courseId),
        }),
        enrolledCount: created,
        emailCount,
      });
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

    deleteCheck: async (courseId) => {
      await this.#settle();
      return this.#respond(CourseDeleteCheckSchema, this.#whatDeletingTakes(courseId));
    },

    remove: async (courseId) => {
      await this.#settle();
      // Refused as the API refuses it: somebody's progress refers to it.
      if (!this.#whatDeletingTakes(courseId).canDelete) {
        throw new ApiClientError(
          {
            code: "CONFLICT",
            message:
              "People have been enrolled on this course, so it cannot be deleted. Archive it instead.",
          },
          409,
        );
      }

      for (const section of this.#sectionsFor(courseId)) {
        for (const unit of section.units) this.#detachUnit(unit);
      }
      this.#store.sections = this.#store.sections.filter((s) => s.courseId !== courseId);

      // What the database's cascades do: out of every path, group and
      // prerequisite list it was in.
      const has = (ids: readonly string[]) => ids.includes(courseId);
      const without = (ids: readonly string[]) => ids.filter((id) => id !== courseId);
      this.#store.courses = this.#store.courses
        .filter((course) => course.id !== courseId)
        .map((course) =>
          has(course.prerequisiteCourseIds)
            ? CourseSchema.parse({
                ...course,
                prerequisiteCourseIds: without(course.prerequisiteCourseIds),
              })
            : course,
        );
      this.#store.paths = this.#store.paths.map((path) =>
        has(path.courseIds)
          ? LearningPathSchema.parse({ ...path, courseIds: without(path.courseIds) })
          : path,
      );
      this.#store.groups = this.#store.groups.map((group) =>
        has(group.autoEnrollCourseIds)
          ? GroupSchema.parse({
              ...group,
              autoEnrollCourseIds: without(group.autoEnrollCourseIds),
            })
          : group,
      );
      this.#commit();
    },
  };

  /* ---- sections -------------------------------------------------------- */

  readonly sections: ApiClient["sections"] = {
    create: async (input) => {
      await this.#settle();
      const existing = this.#sectionsFor(input.courseId);
      this.#store.sections.push(
        SectionSchema.parse({
          id: `sec_${String(Date.now())}`,
          courseId: input.courseId,
          title: input.title,
          order: existing.length,
          units: [],
        }),
      );
      return this.#resyncCourse(input.courseId);
    },

    rename: async (sectionId, title) => {
      await this.#settle();
      const section = this.#sectionById(sectionId);
      this.#replaceSection({ ...section, title });
      return this.#resyncCourse(section.courseId);
    },

    remove: async (sectionId) => {
      await this.#settle();
      const section = this.#sectionById(sectionId);
      const { courseId } = section;

      // A section takes its units with it, and its units take their quizzes,
      // assignments and everyone's progress on them. Leaving those behind
      // would keep counting completed units that no longer exist.
      for (const unit of section.units) this.#detachUnit(unit);

      this.#store.sections = this.#store.sections.filter((s) => s.id !== sectionId);
      this.#sectionsFor(courseId).forEach((remaining, order) => {
        this.#replaceSection({ ...remaining, order });
      });
      return this.#resyncCourse(courseId);
    },

    reorder: async (input) => {
      await this.#settle();
      input.sectionIds.forEach((sectionId, order) => {
        const section = this.#store.sections.find((item) => item.id === sectionId);
        if (section) this.#replaceSection({ ...section, order });
      });
      return this.#resyncCourse(input.courseId);
    },

    // As the API's planOutline. DECISIONS 276.
    plan: async (input) => {
      await this.#settle();
      const { courseId } = input;
      this.#courseById(courseId);

      const existing = this.#sectionsFor(courseId);
      const sectionById = new Map(
        existing.map((section) => [section.id as string, section]),
      );
      const unitById = new Map(
        existing
          .flatMap((section) => section.units)
          .map((unit) => [unit.id as string, unit]),
      );
      const plan = checkOutlinePlan(input, {
        sectionIds: new Set(sectionById.keys()),
        unitIds: new Set(unitById.keys()),
      });
      if (plan.problem === "UNKNOWN_MODULE") throw notFound("One of those modules");
      if (plan.problem === "UNKNOWN_LESSON") throw notFound("One of those lessons");
      if (plan.problem === "REPEATED") {
        throw new ApiClientError(
          { code: "NOT_ALLOWED", message: OUTLINE_REPEATED_MESSAGE },
          422,
        );
      }
      const keptUnits = plan.keptUnitIds;

      const kept = new Set(keptUnits);
      for (const unit of unitById.values()) {
        if (!kept.has(unit.id)) this.#detachUnit(unit);
      }

      const stamp = String(Date.now());
      let made = 0;
      const planned: Section[] = input.modules.map((module, order) => {
        const sectionId = module.id ?? `sec_${stamp}_${String((made += 1))}`;
        const units = module.lessons.map((lesson, unitOrder) => {
          const before = lesson.id === null ? undefined : unitById.get(lesson.id);
          if (before) {
            return UnitSchema.parse({
              ...before,
              sectionId,
              order: unitOrder,
              title: lesson.title,
            });
          }
          const unitId = `unt_${stamp}_${String((made += 1))}`;
          const seeded = this.#placeholderUnit(lesson.type, unitId);
          return UnitSchema.parse({
            id: unitId,
            sectionId,
            title: lesson.title,
            order: unitOrder,
            type: lesson.type,
            estimatedMinutes: seeded.estimatedMinutes,
            content: seeded.content,
            completionCriteria: seeded.completionCriteria,
            countsTowardCompletion: true,
            isLocked: false,
          });
        });
        const section = module.id === null ? undefined : sectionById.get(module.id);
        return SectionSchema.parse({
          ...(section ?? {}),
          id: sectionId,
          courseId,
          title: module.title,
          order,
          units,
        });
      });

      this.#store.sections = [
        ...this.#store.sections.filter((section) => section.courseId !== courseId),
        ...planned,
      ];

      // A quiz's and an assignment's title is its lesson's. DECISIONS 235, 237.
      const titles = new Map(
        planned.flatMap((section) => section.units).map((unit) => [unit.id, unit.title]),
      );
      this.#store.quizzes = this.#store.quizzes.map((quiz) => {
        const title = titles.get(quiz.unitId);
        return title === undefined ? quiz : { ...quiz, title };
      });
      this.#store.assignments = this.#store.assignments.map((assignment) => {
        const title = titles.get(assignment.unitId);
        return title === undefined ? assignment : { ...assignment, title };
      });

      return this.#resyncCourse(courseId);
    },
  };

  /* ---- units ----------------------------------------------------------- */

  readonly units: ApiClient["units"] = {
    create: async (input) => {
      await this.#settle();
      const section = this.#sectionById(input.sectionId);
      const unitId = `unt_${String(Date.now())}`;
      const seeded = this.#placeholderUnit(input.type, unitId);

      const unit = UnitSchema.parse({
        id: unitId,
        sectionId: section.id,
        title: input.title,
        order: section.units.length,
        type: input.type,
        estimatedMinutes: seeded.estimatedMinutes,
        content: seeded.content,
        completionCriteria: seeded.completionCriteria,
        countsTowardCompletion: true,
        isLocked: false,
      });

      this.#replaceSection({ ...section, units: [...section.units, unit] });
      return this.#resyncCourse(section.courseId);
    },

    update: async (unitId, input) => {
      await this.#settle();
      const section = this.#sectionHolding(unitId);
      const existing = section.units.find((unit) => unit.id === unitId);
      if (!existing) throw notFound("That lesson");

      const expected = isPageUnitType(existing.type) ? "PAGE" : existing.type;
      if (input.content && input.content.type !== expected) {
        throw new ApiClientError(
          {
            code: "CONTENT_TYPE_MISMATCH",
            message: `That is ${input.content.type} content on a ${expected} lesson.`,
          },
          422,
        );
      }

      // What the API refuses on a page, refused here too. The mock's files
      // are not checked against an organisation. DECISIONS 288.
      if (input.content?.type === "PAGE") {
        const problem = await findPageProblem(input.content);
        if (problem) throw validationFailed({ [problem.field]: [problem.message] });
      }

      const updated = UnitSchema.parse({
        ...existing,
        // A page reads as its first video, audio, PDF or embed.
        ...(input.content?.type === "PAGE" ? { type: leadTypeOf(input.content) } : {}),
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.estimatedMinutes === undefined
          ? {}
          : { estimatedMinutes: input.estimatedMinutes }),
        ...(input.content === undefined ? {} : { content: input.content }),
        ...(input.completionCriteria === undefined
          ? {}
          : { completionCriteria: input.completionCriteria }),
        ...(input.countsTowardCompletion === undefined
          ? {}
          : { countsTowardCompletion: input.countsTowardCompletion }),
      });

      this.#replaceSection({
        ...section,
        units: section.units.map((unit) => (unit.id === unitId ? updated : unit)),
      });

      // A quiz's title is its lesson's, as in the API. DECISIONS 237.
      if (input.title !== undefined && existing.content.type === "QUIZ") {
        const quizId = existing.content.quizId;
        const title = input.title;
        this.#store.quizzes = this.#store.quizzes.map((quiz) =>
          quiz.id === quizId ? { ...quiz, title } : quiz,
        );
      }

      // An assignment's title is its lesson's, as in the API. DECISIONS 235.
      if (input.title !== undefined && existing.content.type === "ASSIGNMENT") {
        const assignmentId = existing.content.assignmentId;
        const title = input.title;
        this.#store.assignments = this.#store.assignments.map((assignment) =>
          assignment.id === assignmentId ? { ...assignment, title } : assignment,
        );
      }
      return this.#resyncCourse(section.courseId);
    },

    updateAssignmentBrief: async (unitId, input) => {
      await this.#settle();
      const section = this.#sectionHolding(unitId);
      const unit = section.units.find((item) => item.id === unitId);
      if (!unit) throw notFound("That lesson");
      if (unit.content.type !== "ASSIGNMENT") {
        throw new ApiClientError(
          { code: "CONFLICT", message: "This lesson is not an assignment." },
          409,
        );
      }

      const assignmentId = unit.content.assignmentId;
      this.#store.assignments = this.#store.assignments.map((assignment) =>
        assignment.id === assignmentId
          ? AssignmentSchema.parse({
              ...assignment,
              instructions: input.instructions.trim(),
              allowText: input.allowText,
              allowFiles: input.allowFiles,
              acceptedFileTypes: [...new Set(input.acceptedFileTypes)],
              maxFileSizeBytes: input.maxFileSizeBytes,
            })
          : assignment,
      );
      return this.#resyncCourse(section.courseId);
    },

    remove: async (unitId) => {
      await this.#settle();
      const section = this.#sectionHolding(unitId);
      const unit = section.units.find((item) => item.id === unitId);
      if (unit) this.#detachUnit(unit);

      this.#replaceSection({
        ...section,
        units: section.units
          .filter((item) => item.id !== unitId)
          .map((item, order) => UnitSchema.parse({ ...item, order })),
      });
      return this.#resyncCourse(section.courseId);
    },

    reorder: async (input) => {
      await this.#settle();
      const target = this.#sectionById(input.sectionId);
      const all = this.#unitsFor(target.courseId);

      // The listed units belong to this section afterwards, wherever they were
      // before — which is what makes a cross-section drag the same call.
      const moving = input.unitIds
        .map((unitId) => all.find((unit) => unit.id === unitId))
        .filter((unit): unit is Unit => unit !== undefined)
        .map((unit, order) => UnitSchema.parse({ ...unit, sectionId: target.id, order }));
      const movedIds = new Set(moving.map((unit) => unit.id));

      for (const section of this.#sectionsFor(target.courseId)) {
        const kept =
          section.id === target.id
            ? moving
            : section.units
                .filter((unit) => !movedIds.has(unit.id))
                .map((unit, order) => UnitSchema.parse({ ...unit, order }));
        this.#replaceSection({ ...section, units: kept });
      }

      return this.#resyncCourse(target.courseId);
    },

    // As the API's, for a PDF. A Word document is refused with a sentence:
    // the browser has no .docx reader (DECISIONS 303, 305).
    importDocument: async (file, options) => {
      await this.#settle();
      this.#currentUser();

      const extension = extensionOf(file.name);
      if (!(IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
        throw fileRejected(lessonImportTypeProblem());
      }
      if (extension === ".docx") {
        throw fileRejected(
          "The demo cannot read Word documents. Import a PDF here, or a Word document on a real organisation.",
        );
      }
      if (file.size === 0) throw fileRejected("That file is empty.");
      const limit = IMPORT_MAX_BYTES[".pdf"];
      if (file.size > limit) {
        throw fileRejected(
          `That file is over ${formatFileLimit(limit)}, which is the limit here.`,
        );
      }
      options?.onProgress?.(1);

      const dot = file.name.lastIndexOf(".");
      const stem = (dot >= 0 ? file.name.slice(0, dot) : file.name)
        .replace(/_+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      return ImportedLessonSchema.parse({
        title: stem.length > 0 ? stem.slice(0, 200) : "Imported lesson",
        // The mock does not read the file; the viewer counts the pages.
        estimatedMinutes: 2,
        content: {
          type: "PAGE",
          blocks: [
            {
              id: `blk_${String(Date.now())}`,
              kind: "PDF",
              fileUrl: await standIn("LESSON_PDF", file),
              pageCount: 1,
              downloadable: true,
            },
          ],
        },
        imagesLeftOut: 0,
        tablesAsText: 0,
      });
    },
  };

  /* ---- enrolments ------------------------------------------------------ */

  readonly enrollments: ApiClient["enrollments"] = {
    list: async (params) => {
      await this.#settle();
      let list = this.#store.enrollments.filter((e) => this.#inView(e.courseId));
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

      // The API's three checks, in the API's order: the organisation lets
      // people join directly, the course is published and in the catalog, and
      // only then whether they are already on it.
      if (!this.#store.tenant.settings.selfEnrolmentEnabled) {
        throw notAllowedError(
          "Your organisation enrols people on courses rather than letting them join directly.",
        );
      }
      const course = this.#store.courses.find((c) => c.id === courseId);
      if (course?.status !== "PUBLISHED" || course.visibility !== "CATALOG") {
        throw notFound("That course");
      }

      const existing = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === courseId,
      );
      if (existing) {
        return this.#respond(EnrolledCourseSchema, this.#enrolledCourse(existing));
      }

      const enrollment = this.#enrol(user.id, course.id, "SELF", null);
      if (!enrollment) throw notFound("That course");

      this.#commit();
      return this.#respond(EnrolledCourseSchema, this.#enrolledCourse(enrollment));
    },

    preview: async (input) => {
      await this.#settle();
      this.#assertEnrolsOnlyTheirs(input);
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
      this.#assertEnrolsOnlyTheirs(input);

      // This used to return the preview's count without creating anything, so
      // the wizard reported "42 enrolled" and nobody was.
      const userIds = new Set(input.userIds);
      for (const groupId of input.groupIds) {
        const group = this.#store.groups.find((g) => g.id === groupId);
        for (const memberId of group?.memberIds ?? []) userIds.add(memberId);
      }

      const chosen = new Set(input.courseIds);
      for (const pathId of input.pathIds) {
        const path = this.#store.paths.find((p) => p.id === pathId);
        for (const courseId of path?.courseIds ?? []) chosen.add(courseId);
      }
      // Published courses only, as the API enrols.
      const courseIds = [...chosen].filter(
        (id) => this.#store.courses.find((c) => c.id === id)?.status === "PUBLISHED",
      );
      if (courseIds.length === 0 && chosen.size > 0) {
        throw notAllowedError(
          "Nobody can be enrolled on a course until it is published. Publish it first.",
        );
      }

      let created = 0;
      for (const userId of userIds) {
        for (const courseId of courseIds) {
          // As the API decides it: GROUP for somebody not picked by name,
          // PATH for a course not picked on its own, MANUAL otherwise.
          const source = !input.userIds.includes(userId)
            ? "GROUP"
            : !input.courseIds.includes(courseId)
              ? "PATH"
              : "MANUAL";
          if (this.#enrol(userId, courseId, source, input.dueAt)) created += 1;
        }
      }

      this.#commit();
      return { created };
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
      // A reset starts the course again, as in the API: finished stays
      // finished otherwise. DECISIONS 233, 288.
      const index = this.#store.enrollments.findIndex((e) => e.id === enrollmentId);
      const enrollment = this.#store.enrollments[index];
      if (enrollment)
        this.#store.enrollments[index] = { ...enrollment, completedAt: null };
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
      // A preview for whoever builds courses, as the API does.
      const previewing =
        !enrollment &&
        PERMISSIONS_BY_ROLE[user.role].some((p) => p.startsWith("course:"));
      if (!enrollment && !previewing) throw notFound("Your enrolment on that course");

      const progress = enrollment
        ? (this.#store.unitProgress.find(
            (p) => p.enrollmentId === enrollment.id && p.unitId === unitId,
          ) ?? {
            enrollmentId: enrollment.id,
            unitId,
            status: "NOT_STARTED" as const,
            positionSeconds: 0,
            blockPositions: {},
            blockWatched: {},
            completedAt: null,
          })
        : null;

      const locks = this.#locksFor(course.id, enrollment?.id);
      const isLocked = locks.locked.has(unit.id);
      const next = units[index + 1];

      return this.#respond(PlayerUnitSchema, {
        unit: { ...unit, isLocked, content: isLocked ? null : unit.content },
        unlockAfter:
          isLocked && locks.finishFirst
            ? { unitId: locks.finishFirst.id, title: locks.finishFirst.title }
            : null,
        nextUnitLocked: next !== undefined && locks.locked.has(next.id),
        courseId: course.id,
        courseTitle: course.title,
        courseSlug: course.slug,
        sectionTitle: section.title,
        enrollment: enrollment ?? null,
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

      const owner = this.#store.enrollments.find((e) => e.id === input.enrollmentId);
      const unit = this.#allUnits().find((candidate) => candidate.id === input.unitId);
      if (owner) {
        const locks = this.#locksFor(owner.courseId, owner.id);
        if (locks.locked.has(input.unitId)) {
          throw lessonLockedError(locks.finishFirst?.title ?? null);
        }
      }

      // As the API: the first write is the opening, and watched time is
      // credited no faster than the clock allows. DECISIONS 268.
      const key = `${input.enrollmentId}:${input.unitId}`;
      const now = Date.now();
      const clock = this.#lessonClocks.get(key) ?? {
        openedAt: now,
        creditedAt: null,
        writtenAt: now,
      };
      clock.writtenAt = now;
      this.#lessonClocks.set(key, clock);

      const page = unit?.content.type === "PAGE" ? unit.content : null;
      const media =
        page?.blocks.filter(
          (block) => block.kind === "VIDEO" || block.kind === "AUDIO",
        ) ?? [];
      const blockId = input.blockId ?? (media.length === 1 ? media[0]?.id : undefined);
      const block = media.find((candidate) => candidate.id === blockId);

      if (input.positionSeconds !== undefined) {
        progress.positionSeconds = input.positionSeconds;
        // A video or audio block on a page keeps its own place.
        if (block) {
          progress.blockPositions = {
            ...progress.blockPositions,
            [block.id]: input.positionSeconds,
          };
        }
      }
      if (block && input.watchedSeconds !== undefined) {
        progress.blockWatched = {
          ...progress.blockWatched,
          [block.id]: creditableWatchSeconds({
            credited: progress.blockWatched[block.id] ?? 0,
            claimed: input.watchedSeconds,
            durationSeconds: block.durationSeconds,
            elapsedSeconds: (now - (clock.creditedAt ?? clock.openedAt)) / 1000,
          }),
        };
        clock.creditedAt = now;
      }
      if (progress.status === "NOT_STARTED") progress.status = "IN_PROGRESS";

      if (input.completed && progress.status !== "COMPLETED") {
        // Only what has to be watched; a page has no minimum time any more.
        // DECISIONS 273.
        if (page) {
          for (const timed of timedBlocksOf(page)) {
            if ((progress.blockWatched[timed.id] ?? 0) < requiredWatchSeconds(timed)) {
              throw notAllowedError(
                `${timed.kind === "VIDEO" ? "Watch" : "Listen to"} a little more to finish this lesson — ${String(
                  timed.requiredPercent,
                )}% of the ${timed.kind === "VIDEO" ? "video" : "recording"} counts as done.`,
              );
            }
          }
        }
        progress.status = "COMPLETED";
        progress.completedAt = new Date().toISOString();
      }

      const enrollment = this.#recalculate(input.enrollmentId);
      this.#commit();
      return enrollment;
    },

    completeUnit: async (input) => {
      // A survey is finished by sending its answers, as on the API; this is
      // the player's follow-up once they are in.
      const unit = this.#allUnits().find((candidate) => candidate.id === input.unitId);
      const answered = this.#store.unitProgress.some(
        (p) =>
          p.enrollmentId === input.enrollmentId &&
          p.unitId === input.unitId &&
          p.status === "COMPLETED",
      );
      if (unit?.content.type === "SURVEY" && !answered) {
        throw notAllowedError("Send in your answers to finish this survey.");
      }
      const enrollment = await this.progress.record({ ...input, completed: true });

      if (enrollment.status !== "COMPLETED") return { enrollment, completion: null };

      const course = this.#courseById(enrollment.courseId);
      const user = this.#currentUser();
      const units = this.#unitsFor(course.id);

      // As on the API: one with longer left than the reminder window stops
      // another, and so does the one this finish has already earned, so that
      // opening a finished course's lessons again earns nothing. DECISIONS 325.
      const finishedAt = Date.parse(enrollment.completedAt ?? enrollment.enrolledAt);
      const holding = this.#store.certificates.findLast(
        (c) =>
          c.userId === user.id &&
          c.courseId === course.id &&
          (c.expiresAt === null ||
            daysLeft(c.expiresAt) > this.#reminderDays() ||
            Date.parse(c.issuedAt) >= finishedAt),
      );

      let certificateId: string | null = holding?.id ?? null;
      if (course.certificateTemplateId && !holding) {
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
      this.#assertMayOpenLesson(quiz.unitId);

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

    checkAnswer: async (quizId, attemptId, answer) => {
      await this.#settle();
      const quiz = this.#store.quizzes.find((q) => q.id === quizId);
      if (!quiz) throw notFound("That quiz");

      // Within the learner's own open attempt, as on the API.
      const index = this.#store.quizAttempts.findIndex((a) => a.id === attemptId);
      const attempt = this.#store.quizAttempts[index];
      if (attempt?.quizId !== quizId) {
        throw notFound("That attempt");
      }
      if (attempt.userId !== this.#currentUser().id) throw forbidden();
      if (attempt.submittedAt !== null) {
        throw notAllowedError("You have already submitted this attempt.");
      }
      this.#assertMayOpenLesson(quiz.unitId);
      if (quiz.feedbackMode !== "INSTANT") {
        throw notAllowedError("This quiz shows its feedback after you submit.");
      }

      const question = quiz.questions.find((q) => q.id === answer.questionId);
      if (!question) throw notFound("That question");

      // The first answer checked stands; asking again is about that one.
      const earlier = attempt.answers.find((a) => a.questionId === question.id);
      if (earlier) {
        answer = earlier;
      } else {
        this.#store.quizAttempts[index] = QuizAttemptSchema.parse({
          ...attempt,
          answers: [...attempt.answers, answer],
        });
        this.#commit();
      }

      const needsMarking = awaitsMarker(question, answer);
      const correct = needsMarking ? false : gradeAnswer(question, answer);
      return this.#respond(QuestionResultSchema, {
        questionId: question.id,
        correct,
        pointsAwarded: correct ? question.points : 0,
        explanation: question.explanation,
        needsMarking,
        markerComment: null,
      });
    },

    start: async (quizId) => {
      await this.#settle();
      const user = this.#currentUser();
      const lockedQuiz = this.#store.quizzes.find((q) => q.id === quizId);
      if (lockedQuiz) this.#assertMayOpenLesson(lockedQuiz.unitId);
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
        awaitingMarking: false,
        startedAt: new Date().toISOString(),
        submittedAt: null,
      });
      this.#store.quizAttempts.push(attempt);
      this.#commit();
      return attempt;
    },

    forAuthor: async (quizId) => {
      await this.#settle();
      const quiz = this.#store.quizzes.find((q) => q.id === quizId);
      if (!quiz) throw notFound("That quiz");
      this.#assertCanEditCourse(this.#courseOfUnit(quiz.unitId));
      // Answer key included: this one is for whoever is writing the quiz.
      return this.#respond(QuizSchema, quiz);
    },

    save: async (input) => {
      await this.#settle();
      const index = this.#store.quizzes.findIndex((q) => q.id === input.quizId);
      const existing = this.#store.quizzes[index];
      if (index === -1 || !existing) throw notFound("That quiz");
      this.#assertCanEditCourse(this.#courseOfUnit(existing.unitId));

      const saved = QuizSchema.parse({ ...existing, ...input, id: existing.id });
      this.#store.quizzes[index] = saved;

      // A quiz's title is its lesson's, as in the API. DECISIONS 237.
      const holding = this.#sectionHolding(existing.unitId);
      this.#replaceSection({
        ...holding,
        units: holding.units.map((unit) =>
          unit.id === existing.unitId
            ? UnitSchema.parse({ ...unit, title: input.title })
            : unit,
        ),
      });

      // Editing the questions invalidates the marks they produced. Keeping
      // old attempts would show learners a score against a quiz that no
      // longer exists.
      this.#store.quizAttempts = this.#store.quizAttempts.filter(
        (attempt) => attempt.quizId !== input.quizId,
      );

      this.#commit();
      return saved;
    },

    submit: async (attemptId, answers) => {
      await this.#settle();
      const index = this.#store.quizAttempts.findIndex((a) => a.id === attemptId);
      const attempt = this.#store.quizAttempts[index];
      if (index === -1 || !attempt) throw notFound("That attempt");

      const quiz = this.#store.quizzes.find((q) => q.id === attempt.quizId);
      if (!quiz) throw notFound("That quiz");
      if (attempt.userId !== this.#currentUser().id) throw forbidden();
      if (attempt.submittedAt !== null) {
        throw notAllowedError("You have already submitted this attempt.");
      }
      this.#assertMayOpenLesson(quiz.unitId);

      // Answers already checked stand, as on the API.
      const checked = attempt.answers;
      const final = [
        ...checked,
        ...answers.filter((a) => !checked.some((c) => c.questionId === a.questionId)),
      ];

      const results = quiz.questions.map((question) => {
        const answer = final.find((a) => a.questionId === question.id);
        const needsMarking = awaitsMarker(question, answer);
        const correct = needsMarking ? false : gradeAnswer(question, answer);
        return {
          questionId: question.id,
          correct,
          pointsAwarded: correct ? question.points : 0,
          explanation: question.explanation,
          needsMarking,
          markerComment: null,
        };
      });

      const graded = QuizAttemptSchema.parse({
        ...attempt,
        answers: final,
        results,
        ...scoreAttempt(quiz, results),
        submittedAt: new Date().toISOString(),
      });

      this.#store.quizAttempts[index] = graded;
      this.#commit();
      return graded;
    },

    markingQueue: async (params) => {
      await this.#settle();
      if (this.#emptyMode) return { items: [], nextCursor: null, total: 0 };

      return this.#page(this.#pendingAnswers(), params?.limit ?? 20);
    },

    markAnswer: async (input) => {
      await this.#settle();
      const index = this.#store.quizAttempts.findIndex((a) => a.id === input.attemptId);
      const attempt = this.#store.quizAttempts[index];
      if (index === -1 || !attempt) throw notFound("That attempt");
      if (!this.#inView(this.#courseOfAttempt(attempt))) throw forbidden();

      const quiz = this.#store.quizzes.find((q) => q.id === attempt.quizId);
      if (!quiz) throw notFound("That quiz");

      const question = quiz.questions.find((q) => q.id === input.questionId);
      if (!question) throw notFound("That question");
      if (input.pointsAwarded > question.points) {
        throw validationFailed({
          pointsAwarded: [
            "That question is worth " + String(question.points) + " points at most.",
          ],
        });
      }

      const results = attempt.results.map((result) =>
        result.questionId === input.questionId
          ? {
              ...result,
              // Anything above zero counts as having got somewhere, which is
              // what the learner's results screen shows against the question.
              correct: input.pointsAwarded > 0,
              pointsAwarded: input.pointsAwarded,
              needsMarking: false,
              markerComment: input.comment,
            }
          : result,
      );

      const marked = QuizAttemptSchema.parse({
        ...attempt,
        results,
        ...scoreAttempt(quiz, results),
      });

      this.#store.quizAttempts[index] = marked;

      // Passing only once somebody has read the answer still finishes the
      // lesson. Without this the learner would be told they passed and left
      // looking at a lesson that never ticked over.
      if (marked.passed && !attempt.passed) this.#completeQuizUnit(marked);

      this.#commit();
      return marked;
    },
  };

  /**
   * Marks the lesson a quiz lives on complete, for its own learner.
   *
   * Used when a pass arrives late, so it goes through the enrolment rather
   * than the signed-in user — the person marking is not the person who sat it.
   */
  #completeQuizUnit(attempt: QuizAttempt): void {
    const quiz = this.#store.quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) return;

    const section = this.#store.sections.find((candidate) =>
      candidate.units.some((unit) => unit.id === quiz.unitId),
    );
    if (!section) return;

    const enrollment = this.#store.enrollments.find(
      (candidate) =>
        candidate.courseId === section.courseId && candidate.userId === attempt.userId,
    );
    if (!enrollment) return;

    const progress = this.#store.unitProgress.find(
      (candidate) =>
        candidate.enrollmentId === enrollment.id && candidate.unitId === quiz.unitId,
    );
    if (!progress || progress.status === "COMPLETED") return;

    progress.status = "COMPLETED";
    progress.completedAt = new Date().toISOString();
    this.#recalculate(enrollment.id);
  }

  /* ---- assignments ----------------------------------------------------- */

  readonly surveys: ApiClient["surveys"] = {
    submit: async (input) => {
      await this.#settle();
      const user = this.#currentUser();
      const unit = this.#allUnits().find((candidate) => candidate.id === input.unitId);
      if (unit?.content.type !== "SURVEY") throw notFound("That survey");
      const survey = unit.content;

      const section = this.#store.sections.find((s) => s.id === unit.sectionId);
      const enrollment = this.#store.enrollments.find(
        (e) => e.userId === user.id && e.courseId === section?.courseId,
      );
      if (!enrollment)
        throw notAllowedError("Only people on the course can answer its survey.");
      this.#assertOpen(unit.id);

      const progress = this.#store.unitProgress.find(
        (p) => p.enrollmentId === enrollment.id && p.unitId === unit.id,
      );
      if (progress?.status === "COMPLETED") {
        throw new ApiClientError(
          { code: "CONFLICT", message: "You have already answered this survey." },
          409,
        );
      }

      const problem = surveyAnswersProblem(survey, input.answers);
      if (problem) throw notAllowedError(problem);

      this.#store.surveyResponses.push({
        id: `srv_${String(Date.now())}`,
        unitId: unit.id,
        userId: survey.anonymous ? null : user.id,
        answers: input.answers,
        submittedAt: new Date().toISOString(),
      });
      // A lesson added after they enrolled has no progress yet; the API
      // makes it as it completes it, and so does this.
      if (!progress) {
        this.#store.unitProgress.push(
          UnitProgressSchema.parse({
            enrollmentId: enrollment.id,
            unitId: unit.id,
            status: "NOT_STARTED",
            positionSeconds: 0,
            blockPositions: {},
            blockWatched: {},
            completedAt: null,
          }),
        );
      }
      await this.progress.record({
        enrollmentId: enrollment.id,
        unitId: unit.id,
        completed: true,
      });
    },

    results: async (unitId) => {
      await this.#settle();
      const unit = this.#allUnits().find((candidate) => candidate.id === unitId);
      if (unit?.content.type !== "SURVEY") throw notFound("That survey");
      const survey = unit.content;
      if (!this.#inView(this.#courseOfUnit(unitId))) throw forbidden();

      const responses = this.#store.surveyResponses
        .filter((response) => response.unitId === unitId)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .map((response) => {
          const user = this.#store.users.find((u) => u.id === response.userId);
          return {
            answers: response.answers,
            who: survey.anonymous || !user ? null : UserSummarySchema.parse(user),
            submittedAt: response.submittedAt,
          };
        });

      return this.#respond(SurveyResultsSchema, {
        unitId,
        anonymous: survey.anonymous,
        responseCount: responses.length,
        questions: tallySurvey(survey, responses),
        respondents: survey.anonymous
          ? null
          : responses.flatMap((response) =>
              response.who
                ? [{ user: response.who, submittedAt: response.submittedAt }]
                : [],
            ),
      });
    },
  };

  readonly assignments: ApiClient["assignments"] = {
    get: async (assignmentId) => {
      await this.#settle();
      const assignment = this.#store.assignments.find((a) => a.id === assignmentId);
      if (!assignment) throw notFound("That assignment");
      this.#assertMayReadBrief(assignment.unitId);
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
      const handIn = this.#store.assignments.find((a) => a.id === input.assignmentId);
      if (handIn) this.#assertMayOpenLesson(handIn.unitId);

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
        files: input.fileIds.map((fileId, fileIndex) => {
          const upload = this.#uploads.get(fileId);
          if (!upload) {
            throw fileRejected(
              "One of those files is no longer available. Attach it again.",
              "fileIds",
            );
          }
          return {
            id: `file_${String(Date.now())}_${String(fileIndex)}`,
            fileName: upload.fileName,
            sizeBytes: upload.sizeBytes,
            url: upload.url,
          };
        }),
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
      list = list.filter((s) => this.#inView(this.#courseOfSubmission(s)));
      const page = this.#page(list, params?.limit ?? 20);
      return {
        ...page,
        items: page.items.map((s) => {
          const courseId = this.#courseOfSubmission(s);
          const assignment = this.#store.assignments.find((a) => a.id === s.assignmentId);
          const course = this.#store.courses.find((c) => c.id === courseId);
          return GradingQueueItemSchema.parse({
            ...s,
            assignmentTitle: assignment?.title ?? "Assignment",
            courseId: course?.id ?? courseId,
            courseTitle: course?.title ?? "A course",
          });
        }),
      };
    },

    grade: async (input) => {
      await this.#settle();
      const index = this.#store.submissions.findIndex((s) => s.id === input.submissionId);
      const existing = this.#store.submissions[index];
      if (index === -1 || !existing) throw notFound("That submission");
      if (!this.#inView(this.#courseOfSubmission(existing))) throw forbidden();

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
      // Narrowed only from the instructor area: learners browse this too.
      const mine = this.#view === "teaching" ? this.#currentUser().id : null;
      const creators = this.#store.organisation.pathCreators;
      return this.#store.paths
        .filter((p) => mine === null || creators[p.id] === mine)
        .map((p) => LearningPathSchema.parse(p));
    },

    byId: async (pathId) => {
      await this.#settle();
      const path = this.#store.paths.find((p) => p.id === pathId);
      if (!path) throw notFound("That learning path");
      return this.paths.bySlug(path.slug);
    },

    save: async (input) => {
      await this.#settle();
      if (input.pathId !== null) this.#assertCanManagePath(input.pathId);
      if (!input.courseIds.every((id) => this.#inView(id))) throw forbidden();

      if (input.pathId === null) {
        const created = LearningPathSchema.parse({
          id: `pth_${String(Date.now())}`,
          tenantId: this.#store.tenant.id,
          title: input.title,
          slug: slugify(input.title),
          description: input.description,
          coverImageUrl: null,
          courseIds: input.courseIds,
          enforceOrder: input.enforceOrder,
          certificateTemplateId: input.certificateTemplateId,
          createdAt: new Date().toISOString(),
        });
        this.#store.paths.push(created);
        this.#store.organisation.pathCreators[created.id] = this.#currentUser().id;
        this.#commit();
        return created;
      }

      const index = this.#store.paths.findIndex((p) => p.id === input.pathId);
      const existing = this.#store.paths[index];
      if (index === -1 || !existing) throw notFound("That learning path");

      // The slug is deliberately not recomputed on rename: it is in links
      // people have already sent each other.
      const updated = LearningPathSchema.parse({
        ...existing,
        title: input.title,
        description: input.description,
        courseIds: input.courseIds,
        enforceOrder: input.enforceOrder,
        certificateTemplateId: input.certificateTemplateId,
      });
      this.#store.paths[index] = updated;
      this.#commit();
      return updated;
    },

    remove: async (pathId) => {
      await this.#settle();
      this.#assertCanManagePath(pathId);
      this.#store.paths = this.#store.paths.filter((p) => p.id !== pathId);
      delete this.#store.organisation.pathCreators[pathId];
      // Enrolments made through the path are on courses, and stay: somebody
      // part-way through a course does not lose it because the route to it
      // was retired.
      this.#commit();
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

  #reminderDays(): number {
    return this.#store.tenant.settings.certificateExpiryRemindersDays;
  }

  /** Runs out inside the reminder window, and has not been renewed. DECISIONS 325. */
  #expiringSoon(certificate: Certificate): boolean {
    if (certificate.expiresAt === null) return false;
    const left = daysLeft(certificate.expiresAt);
    return (
      left > 0 &&
      left <= this.#reminderDays() &&
      !isRenewed(certificate, this.#store.certificates)
    );
  }

  /** A certificate as the API returns it: with its template's design as it is now. */
  #withDesign(certificate: Certificate): Certificate {
    const template = this.#store.certificateTemplates.find(
      (t) => t.id === certificate.templateId,
    );
    return { ...certificate, design: template?.design ?? DEFAULT_CERTIFICATE_DESIGN };
  }

  readonly certificates: ApiClient["certificates"] = {
    mine: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      const user = this.#currentUser();
      return this.#store.certificates
        .filter((c) => c.userId === user.id)
        .map((c) => CertificateSchema.parse(this.#withDesign(c)));
    },

    get: async (certificateId) => {
      await this.#settle();
      const certificate = this.#store.certificates.find((c) => c.id === certificateId);
      if (!certificate) throw notFound("That certificate");
      return CertificateSchema.parse(this.#withDesign(certificate));
    },

    list: async (params) => {
      await this.#settle();
      if (this.#emptyMode) return { items: [], nextCursor: null, total: 0 };

      let rows = this.#store.certificates.map((certificate) => {
        const user = this.#store.users.find((u) => u.id === certificate.userId);
        return { certificate, user };
      });

      if (params?.courseId) {
        rows = rows.filter((row) => row.certificate.courseId === params.courseId);
      }
      if (params?.search) {
        const needle = params.search.toLowerCase();
        rows = rows.filter(
          (row) =>
            row.certificate.learnerName.toLowerCase().includes(needle) ||
            row.certificate.title.toLowerCase().includes(needle) ||
            row.certificate.verificationCode.toLowerCase().includes(needle),
        );
      }
      if (params?.state) {
        rows = rows.filter((row) => {
          const expiresAt = row.certificate.expiresAt;
          if (expiresAt === null) return params.state === "valid";
          const expired = daysLeft(expiresAt) <= 0;
          if (params.state === "expired") return expired;
          const expiring = this.#expiringSoon(row.certificate);
          return params.state === "expiring" ? expiring : !expired && !expiring;
        });
      }

      const page = this.#page(rows, params?.limit ?? 50);
      return {
        ...page,
        items: page.items.map((row) =>
          CertificateRowSchema.parse({
            certificate: row.certificate,
            user: row.user,
            courseTitle: row.certificate.title,
          }),
        ),
      };
    },

    revoke: async (certificateId) => {
      await this.#settle();
      this.#store.certificates = this.#store.certificates.filter(
        (c) => c.id !== certificateId,
      );
      this.#commit();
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

    templates: async () => {
      await this.#settle();
      return [...this.#store.certificateTemplates]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ id, name, expiresAfterDays, design }) => ({
          id,
          name,
          expiresAfterDays,
          design,
        }));
    },

    createTemplate: async (input) => {
      await this.#settle();
      const template = CertificateTemplateSchema.parse({
        id: `tpl_${String(Date.now())}`,
        tenantId: this.#store.tenant.id,
        name: input.name,
        backgroundUrl: null,
        fields: DEFAULT_CERTIFICATE_FIELDS,
        design: input.design ?? DEFAULT_CERTIFICATE_DESIGN,
        expiresAfterDays: input.expiresAfterDays,
      });
      this.#store.certificateTemplates.push(template);
      this.#commit();
      return {
        id: template.id,
        name: template.name,
        expiresAfterDays: template.expiresAfterDays,
        design: template.design,
      };
    },

    updateTemplate: async (templateId, input) => {
      await this.#settle();
      const template = this.#store.certificateTemplates.find((t) => t.id === templateId);
      if (!template) throw notFound("That certificate template");
      template.name = input.name;
      template.expiresAfterDays = input.expiresAfterDays;
      if (input.design) template.design = input.design;
      this.#commit();
      return {
        id: template.id,
        name: template.name,
        expiresAfterDays: template.expiresAfterDays,
        design: template.design,
      };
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

    badges: async () => {
      await this.#settle();
      return this.#store.badges.map((badge) => BadgeSchema.parse(badge));
    },

    saveBadge: async (input) => {
      await this.#settle();

      if (input.badgeId === null) {
        const created = BadgeSchema.parse({
          id: `bdg_${String(Date.now())}`,
          tenantId: this.#store.tenant.id,
          name: input.name,
          description: input.description,
          iconKey: input.iconKey,
          criteria: input.criteria,
        });
        this.#store.badges.push(created);
        this.#commit();
        return created;
      }

      const index = this.#store.badges.findIndex((b) => b.id === input.badgeId);
      const existing = this.#store.badges[index];
      if (index === -1 || !existing) throw notFound("That badge");

      const updated = BadgeSchema.parse({ ...existing, ...input, id: existing.id });
      this.#store.badges[index] = updated;
      this.#commit();
      return updated;
    },

    removeBadge: async (badgeId) => {
      await this.#settle();
      this.#store.badges = this.#store.badges.filter((b) => b.id !== badgeId);
      // Somebody's earned copy of a badge that no longer exists would render
      // as a blank medal, so those go too.
      this.#store.earnedBadges = this.#store.earnedBadges.filter(
        (earned) => earned.badgeId !== badgeId,
      );
      this.#commit();
    },

    levels: async () => {
      await this.#settle();
      return SEED_LEVELS.map((level) => LevelSchema.parse(level));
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
      // An instructor gets a directory, without anybody's records, as on the
      // API. DECISIONS 283.
      const manages = PERMISSIONS_BY_ROLE[this.#currentUser().role].some(
        (p) => p === "user:edit" || p === "user:invite",
      );
      return {
        ...page,
        items: page.items.map((u) => UserSchema.parse(manages ? u : directoryEntry(u))),
      };
    },

    get: async (userId) => {
      await this.#settle();
      if (!PERMISSIONS_BY_ROLE[this.#currentUser().role].includes("user:edit")) {
        throw forbidden();
      }
      const user = this.#store.users.find((u) => u.id === userId);
      if (!user) throw notFound("That person");

      return this.#respond(UserDetailSchema, {
        status: user.status,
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
      const domains = this.#store.organisation.allowedEmailDomains;
      const outside = input.emails.filter((email) => !emailDomainAllowed(email, domains));
      if (outside.length > 0) {
        throw notAllowedError(
          `Invitations here only go to ${domains.map((d) => `@${d}`).join(", ")} addresses. Take out ${outside.join(", ")}, or change the allowed domains in Settings.`,
        );
      }
      return { invited: input.emails.length };
    },

    // The mock's organisation has no limit: limits are set from the console,
    // and the console has no mock.
    seats: async () => {
      await this.#settle();
      return {
        limit: null,
        used: this.#store.users.filter((user) => user.status !== "DEACTIVATED").length,
      };
    },

    // The refusals, their order and their words are the API's. DECISIONS 313.
    changeRole: async (userId, input) => {
      await this.#settle();
      const me = this.#currentUser();
      if (!PERMISSIONS_BY_ROLE[me.role].includes("user:edit")) throw forbidden();
      if (userId === me.id) {
        throw notAllowedError(
          "You cannot change your own role. Ask another administrator to do it.",
        );
      }
      const index = this.#store.users.findIndex((u) => u.id === userId);
      const existing = this.#store.users[index];
      if (index === -1 || !existing) throw notFound("That person");
      if (existing.role === input.role) return UserSchema.parse(existing);

      const ownerId = this.#store.organisation.ownerId;
      if (userId === ownerId) {
        throw notAllowedError(
          "This is the organisation's owner. They have to hand ownership to another administrator first.",
        );
      }
      if (existing.role === "ADMIN" && me.id !== ownerId) {
        throw notAllowedError("Only the owner can change another administrator's role.");
      }

      const updated = UserSchema.parse({ ...existing, role: input.role });
      this.#store.users[index] = updated;
      const who = existing.status === "INVITED" ? existing.email : fullName(existing);
      this.#store.activity.unshift(
        ActivityEventSchema.parse({
          id: `act_role_${String(Date.now())}`,
          tenantId: this.#store.tenant.id,
          actor: UserSummarySchema.parse(me),
          action: "ROLE_CHANGED",
          targetType: "USER",
          targetId: userId,
          summary: `changed ${who} from ${PERSON_ROLE_LABEL[existing.role].toLowerCase()} to ${PERSON_ROLE_LABEL[input.role].toLowerCase()}`,
          createdAt: new Date().toISOString(),
        }),
      );
      this.#commit();
      return updated;
    },

    deactivate: async (userId) => {
      await this.#settle();
      const index = this.#store.users.findIndex((u) => u.id === userId);
      const existing = this.#store.users[index];
      if (index === -1 || !existing) throw notFound("That person");
      const ownerId = this.#store.organisation.ownerId;
      if (userId === ownerId) {
        throw notAllowedError(
          "This is the organisation's owner. They have to hand ownership to another administrator first.",
        );
      }
      if (existing.role === "ADMIN" && this.#currentUser().id !== ownerId) {
        throw notAllowedError("Only the owner can deactivate another administrator.");
      }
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
      // As the API: somebody who never set a password goes back to INVITED,
      // not ACTIVE. The mock keeps no passwords, so never having signed in
      // stands in for it. Seats are not checked because the mock's
      // organisation has no limit (see `seats` above).
      const status = existing.lastActiveAt === null ? "INVITED" : "ACTIVE";
      const updated = UserSchema.parse({ ...existing, status });
      this.#store.users[index] = updated;
      this.#commit();
      return updated;
    },

    // Nothing to send in the mock; the refusals are the API's.
    resendInvitation: async (userId) => {
      await this.#settle();
      const existing = this.#store.users.find((u) => u.id === userId);
      if (!existing) throw notFound("That person");
      if (existing.status === "ACTIVE") {
        throw notAllowedError(
          "They have already accepted their invitation. If they cannot get in, they can reset their password from the sign-in page.",
        );
      }
      if (existing.status === "DEACTIVATED") {
        throw notAllowedError(
          "They are deactivated, so there is no invitation to send. Reactivate them first.",
        );
      }
      return UserSchema.parse(existing);
    },
  };

  readonly groups: ApiClient["groups"] = {
    list: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];
      return this.#store.groups.map((g) => GroupSchema.parse(g));
    },

    save: async (input) => {
      await this.#settle();

      if (input.groupId === null) {
        const created = GroupSchema.parse({
          id: `grp_${String(Date.now())}`,
          tenantId: this.#store.tenant.id,
          name: input.name,
          description: input.description,
          memberIds: [],
          autoEnrollCourseIds: input.autoEnrollCourseIds,
          autoEnrollPathIds: input.autoEnrollPathIds,
          createdAt: new Date().toISOString(),
        });
        this.#store.groups.push(created);
        this.#commit();
        return created;
      }

      const index = this.#store.groups.findIndex((g) => g.id === input.groupId);
      const existing = this.#store.groups[index];
      if (index === -1 || !existing) throw notFound("That group");

      const updated = GroupSchema.parse({
        ...existing,
        name: input.name,
        description: input.description,
        autoEnrollCourseIds: input.autoEnrollCourseIds,
        autoEnrollPathIds: input.autoEnrollPathIds,
      });
      this.#store.groups[index] = updated;

      // Changing what a group auto-enrols on applies to the people already in
      // it. Otherwise "everyone in Field Engineers takes Safety" would only be
      // true for whoever joined after the setting was saved.
      this.#applyAutoEnrolment(updated, updated.memberIds);
      this.#commit();
      return updated;
    },

    setMembers: async (input) => {
      await this.#settle();
      const index = this.#store.groups.findIndex((g) => g.id === input.groupId);
      const existing = this.#store.groups[index];
      if (index === -1 || !existing) throw notFound("That group");

      const joining = input.userIds.filter((id) => !existing.memberIds.includes(id));
      const updated = GroupSchema.parse({ ...existing, memberIds: input.userIds });
      this.#store.groups[index] = updated;

      // Leaving a group does not unenrol anyone: people keep the courses they
      // were given, and their progress with them.
      this.#applyAutoEnrolment(updated, joining);
      this.#commit();
      return updated;
    },

    remove: async (groupId) => {
      await this.#settle();
      this.#store.groups = this.#store.groups.filter((g) => g.id !== groupId);
      this.#commit();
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

      /*
       * Card for card what the API returns (apps/api/src/reports): the same
       * five, with the same words, links and counts. These had drifted since
       * M7 — the grading card left out written answers, so it said 3 above a
       * queue of 5, and "Send reminders" opened the reports page and sent
       * nothing.
       */
      // An instructor's dashboard is their courses, as the API's is.
      const teacher = this.#teacherId();
      const area = teacher === null ? "/admin" : "/teach";
      const courses = this.#store.courses.filter((c) => this.#inView(c.id));
      const enrollments = this.#store.enrollments.filter((e) => this.#inView(e.courseId));

      const overdue = enrollments.filter((e) => e.status === "OVERDUE").length;
      const toGrade =
        this.#store.submissions.filter(
          (s) => s.status === "SUBMITTED" && this.#inView(this.#courseOfSubmission(s)),
        ).length + this.#pendingAnswers().length;
      const drafts = courses.filter((c) => c.status === "DRAFT").length;
      const invited = this.#store.users.filter((u) => u.status === "INVITED").length;
      // The certificate list's own "expiring" filter, which the card links to.
      const expiring = this.#store.certificates.filter((c) =>
        this.#expiringSoon(c),
      ).length;

      const actions = [
        {
          kind: "OVERDUE_LEARNERS",
          count: overdue,
          label: overdue === 1 ? "enrolment overdue" : "enrolments overdue",
          actionLabel: "See who",
          href: `${area}/enrollments?status=OVERDUE`,
          tone: overdue > 0 ? "urgent" : "neutral",
        },
        {
          kind: "SUBMISSIONS_TO_GRADE",
          count: toGrade,
          label: toGrade === 1 ? "piece of work to mark" : "pieces of work to mark",
          actionLabel: "Start marking",
          href: `${area}/grading`,
          tone: toGrade > 0 ? "attention" : "neutral",
        },
        {
          kind: "DRAFT_COURSES",
          count: drafts,
          label: drafts === 1 ? "course still a draft" : "courses still drafts",
          actionLabel: "Open the builder",
          href: `${area}/courses?status=DRAFT`,
          tone: "neutral",
        },
        {
          kind: "EXPIRING_CERTIFICATES",
          count: expiring,
          label:
            expiring === 1 ? "certificate expiring soon" : "certificates expiring soon",
          actionLabel: "Review them",
          href: "/admin/certificates?state=expiring",
          tone: expiring > 0 ? "attention" : "neutral",
        },
        {
          kind: "PENDING_INVITES",
          count: invited,
          label: invited === 1 ? "invitation unanswered" : "invitations unanswered",
          actionLabel: "See who",
          href: "/admin/users?status=INVITED",
          tone: "neutral",
        },
      ];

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

      const topCourses = courses
        .filter((c) => c.status === "PUBLISHED")
        .map((course) => {
          const rows = enrollments.filter((e) => e.courseId === course.id);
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

      const learners = this.#store.users.filter(
        (u) =>
          u.role === "LEARNER" &&
          (teacher === null || enrollments.some((e) => e.userId === u.id)),
      );
      // The organisation's cards are not an instructor's to act on.
      const shown = teacher === null ? actions : actions.slice(0, 3);
      const activity =
        teacher === null
          ? this.#store.activity
          : this.#store.activity.filter(
              (event) => event.targetType === "COURSE" && this.#inView(event.targetId),
            );

      return this.#respond(AdminDashboardSchema, {
        actions: this.#emptyMode ? [] : shown,
        // Both counts are over the same population. Counting activity across
        // every user while dividing by the learners produced "38 of 35
        // learned something this month", which is a number the screen cannot
        // draw and nobody can believe.
        activeLearners30Days: learners.filter(
          (u) =>
            u.lastActiveAt !== null &&
            Date.now() - new Date(u.lastActiveAt).getTime() < 30 * 86_400_000,
        ).length,
        totalLearners: learners.length,
        completions30Days,
        topCourses: this.#emptyMode ? [] : topCourses,
        recentActivity: this.#emptyMode ? [] : activity,
        setupChecklist: null,
      });
    },

    courseCompletion: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];

      return this.#store.courses
        .filter((c) => c.status === "PUBLISHED" && this.#inView(c.id))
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
            lengthMinutes: course.estimatedMinutes,
            medianDaysToFinish: medianDays(
              rows.flatMap((e) =>
                e.completedAt === null
                  ? []
                  : [
                      Math.max(Date.parse(e.completedAt) - Date.parse(e.enrolledAt), 0) /
                        86_400_000,
                    ],
              ),
            ),
          };
        });
    },

    learnerProgress: async () => {
      await this.#settle();
      if (this.#emptyMode) return [];

      // An instructor's learners are the people on their courses.
      const teacher = this.#teacherId();
      const onTheirs = this.#store.enrollments.filter((e) => this.#inView(e.courseId));
      return this.#store.users
        .filter(
          (u) =>
            u.role === "LEARNER" &&
            u.status === "ACTIVE" &&
            (teacher === null || onTheirs.some((e) => e.userId === u.id)),
        )
        .map((user) => {
          const rows = onTheirs.filter((e) => e.userId === user.id);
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

    // The same two refusals as the API, then the same file. DECISIONS 316.
    exportCsv: async (report: ExportableReport, range: ReportRange) => {
      if (!PERMISSIONS_BY_ROLE[this.#currentUser().role].includes("report:export")) {
        await this.#settle();
        throw forbidden();
      }
      if (!this.#store.tenant.features.reportsExport) {
        await this.#settle();
        throw featureOffError("reportsExport");
      }
      const table =
        report === "course-completion"
          ? courseCompletionTable(await this.reports.courseCompletion(range))
          : learnerProgressTable(await this.reports.learnerProgress(range));
      return {
        fileName: reportFileName(report, range),
        data: new Blob([reportCsv(table)], { type: "text/csv;charset=utf-8" }),
      };
    },
  };

  readonly settings: ApiClient["settings"] = {
    updateTenant: async (input) => {
      await this.#settle();
      const updated = TenantSchema.parse({
        ...this.#store.tenant,
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.brandColor === undefined ? {} : { brandColor: input.brandColor }),
        ...(input.logoUrl === undefined ? {} : { logoUrl: input.logoUrl }),
        ...(input.markUrl === undefined ? {} : { markUrl: input.markUrl }),
        ...(input.productName === undefined ? {} : { productName: input.productName }),
        ...(input.supportEmail === undefined
          ? {}
          : { supportEmail: input.supportEmail?.toLowerCase() ?? null }),
        ...(input.timeZone === undefined ? {} : { timeZone: input.timeZone }),
        ...(input.settings === undefined ? {} : { settings: input.settings }),
      });
      this.#store.tenant = updated;
      this.#commit();
      return updated;
    },

    tenant: async () => {
      await this.#settle();
      return TenantSchema.parse(this.#store.tenant);
    },

    organisation: async () => {
      await this.#settle();
      return this.#organisationSettings();
    },

    updateOrganisation: async (input) => {
      await this.#settle();
      const templateId = input.defaultCertificateTemplateId;
      if (
        templateId &&
        !this.#store.certificateTemplates.some((t) => t.id === templateId)
      ) {
        throw validationFailed({
          defaultCertificateTemplateId: ["That certificate template no longer exists."],
        });
      }
      this.#store.organisation = {
        ...this.#store.organisation,
        ...(input.allowedEmailDomains === undefined
          ? {}
          : { allowedEmailDomains: [...new Set(input.allowedEmailDomains)].sort() }),
        ...(input.replyToEmail === undefined
          ? {}
          : { replyToEmail: input.replyToEmail?.toLowerCase() ?? null }),
        ...(templateId === undefined ? {} : { defaultCertificateTemplateId: templateId }),
      };
      this.#commit();
      return this.#organisationSettings();
    },

    transferOwnership: async (input) => {
      await this.#settle();
      if (this.#currentUser().id !== this.#store.organisation.ownerId) throw forbidden();
      const target = this.#store.users.find((u) => u.id === input.userId);
      if (!target) throw notFound("That person");
      if (target.role !== "ADMIN" || target.status !== "ACTIVE") {
        throw notAllowedError(
          "Ownership can only go to an active administrator. Make them an administrator first.",
        );
      }
      this.#store.organisation = { ...this.#store.organisation, ownerId: target.id };
      this.#commit();
      return this.#organisationSettings();
    },

    exportData: async () => {
      await this.#settle();
      if (this.#currentUser().id !== this.#store.organisation.ownerId) throw forbidden();
      const { personaUserIds: _personas, ...data } = this.#store;
      const day = new Date().toISOString().slice(0, 10);
      const body = JSON.stringify(
        { exportedAt: new Date().toISOString(), ...data },
        null,
        2,
      );
      return {
        fileName: `${this.#store.tenant.slug}-export-${day}.json`,
        data: new Blob([body], { type: "application/json" }),
      };
    },

    deleteOrganisation: async () => {
      await this.#settle();
      throw notAllowedError(
        "The demo cannot delete its organisation. Run the app against the API to try it.",
      );
    },
  };

  #organisationSettings() {
    const organisation = this.#store.organisation;
    const owner = this.#store.users.find((u) => u.id === organisation.ownerId) ?? null;
    return OrganisationSettingsSchema.parse({
      allowedEmailDomains: organisation.allowedEmailDomains,
      replyToEmail: organisation.replyToEmail,
      defaultCertificateTemplateId: organisation.defaultCertificateTemplateId,
      owner: owner
        ? {
            id: owner.id,
            firstName: owner.firstName,
            lastName: owner.lastName,
            email: owner.email,
          }
        : null,
      viewerIsOwner: this.#currentUser().id === organisation.ownerId,
    });
  }

  /* ---- files ---------------------------------------------------------- */

  readonly files: ApiClient["files"] = {
    upload: async (params, file, options) => {
      await this.#settle();
      this.#currentUser();

      const rules =
        params.purpose === "SUBMISSION"
          ? this.#submissionRules(params.assignmentId)
          : FILE_RULES[params.purpose];

      // The same refusals, in the same words, as the API — which also reads
      // the file's first bytes, which the mock does not.
      if (!rules.extensions.includes(extensionOf(file.name))) {
        throw fileRejected(`This takes ${describeExtensions(rules.extensions)} files.`);
      }
      if (file.size === 0) throw fileRejected("That file is empty.");
      if (file.size > rules.maxBytes) {
        throw fileRejected(
          `That file is over ${formatFileLimit(rules.maxBytes)}, which is the limit here.`,
        );
      }

      // Nothing is sent, so the progress is the whole file at once.
      options?.onProgress?.(1);

      const id = `upl_${String(Date.now())}_${String(this.#uploads.size)}`;
      const stored = StoredFileSchema.parse({
        id,
        url: await standIn(params.purpose, file),
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        sizeBytes: file.size,
      });
      this.#uploads.set(id, stored);
      return stored;
    },

    details: async (fileId) => {
      await this.#settle();
      this.#currentUser();
      const stored = this.#uploads.get(fileId);
      if (!stored) throw notFound("That file");
      return stored;
    },
  };

  /* ---- signup --------------------------------------------------------- */

  /**
   * The mock is one organisation and has nowhere to make another. It checks
   * addresses and accepts the form, so the form can be reviewed; confirming
   * says plainly that the demo stops there.
   */
  readonly signup: ApiClient["signup"] = {
    availability: async (slug) => {
      await this.#settle();
      const problem = slugProblem(slug) ?? this.#slugTaken(slug);
      return { slug, available: problem === null, reason: problem };
    },

    request: async (input) => {
      await this.#settle();
      const problem = slugProblem(input.slug) ?? this.#slugTaken(input.slug);
      if (problem !== null) throw validationFailed({ slug: [problem] });
      return { email: input.email.toLowerCase() };
    },

    confirm: async () => {
      await this.#settle();
      throw new ApiClientError(
        {
          code: "NOT_ALLOWED",
          message:
            "The demo cannot create organisations. Run the app against the API to sign up for real.",
        },
        422,
      );
    },
  };

  #slugTaken(slug: string): string | null {
    return slug === this.#store.tenant.slug
      ? "That address is taken. Try another."
      : null;
  }

  #submissionRules(assignmentId: string | undefined) {
    if (!assignmentId) {
      throw fileRejected("Say which assignment this file is for.", "assignmentId");
    }
    const assignment = this.#store.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw notFound("That assignment");
    this.#assertMayOpenLesson(assignment.unitId);
    if (!assignment.allowFiles) {
      throw new ApiClientError(
        {
          code: "NOT_ALLOWED",
          message: "This assignment is written work — it does not take files.",
        },
        422,
      );
    }
    return submissionRules(assignment);
  }

  /** Dev toolbar: throw away session mutations and start from the seed again. */
  reset(): void {
    this.#store = loadStore();
  }

  replaceStore(store: MockStore): void {
    this.#store = store;
    this.#commit();
  }
}

/**
 * Where the mock says an uploaded file is.
 *
 * It has nowhere to keep one. A logo or mark is small, and is the picture an
 * administrator wants to see in the header, so it travels as itself — a data
 * URL, which the logo fields accept. Anything else is too big for the
 * sessionStorage the mock lives in, and stands in as a bundled sample of the
 * same kind: the screens behave the same, with somebody else's file.
 */
async function standIn(purpose: FilePurpose, file: File): Promise<string> {
  switch (purpose) {
    case "LOGO":
    case "MARK": {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const type = file.type.startsWith("image/") ? file.type : "image/png";
      return `data:${type};base64,${btoa(binary)}`;
    }
    case "COURSE_COVER":
      return "/media/sample-cover.svg";
    case "LESSON_AUDIO":
      return "/media/sample-lesson.mp3";
    case "LESSON_VIDEO":
      // A public test stream, as the seed's video lessons use.
      return "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
    case "LESSON_CAPTIONS":
      return "/media/sample-captions.vtt";
    case "LESSON_IMAGE":
      return "/media/sample-cover.svg";
    case "LESSON_PDF":
    case "SUBMISSION":
      return "/media/sample-guide.pdf";
  }
}

/** Who an account signs in as, in the mock. Any password works; the role decides. */
function personaFor(role: User["role"]): Persona {
  return role === "ADMIN" ? "ADMIN" : role === "INSTRUCTOR" ? "INSTRUCTOR" : "LEARNER";
}

/** A request that is fine on its face but cannot be done, as the API words it. */
/** As the API's `directoryEntry`: who somebody is, their records held back. */
function directoryEntry(user: User): User {
  return {
    ...user,
    customFields: { department: null, location: null, hireDate: null },
    lastActiveAt: null,
    preferences: {
      reduceMotion: false,
      theme: "system",
      leaderboardOptIn: true,
      notifications: {
        courseAssigned: true,
        dueSoon: true,
        overdue: true,
        submissionGraded: true,
        certificateEarned: true,
        weeklySummary: true,
      },
    },
  };
}

/** The API's FEATURE_OFF, word for word (`tenancy/limits.ts`). */
function featureOffError(feature: "reportsExport"): ApiClientError {
  return new ApiClientError(
    {
      code: FEATURE_OFF,
      message: `${organisationFeatureLabel(feature)} is not part of your plan. To add it, write to ${CORELEARN_SUPPORT_EMAIL}.`,
    },
    403,
  );
}

function notAllowedError(message: string): ApiClientError {
  return new ApiClientError({ code: "NOT_ALLOWED", message }, 422);
}

/** The API's LESSON_LOCKED, word for word. DECISIONS 267. */
function lessonLockedError(finishFirst: string | null): ApiClientError {
  return new ApiClientError(
    {
      code: "LESSON_LOCKED",
      message:
        finishFirst === null
          ? "This lesson has not opened yet. Lessons in this course open in order."
          : `Finish "${finishFirst}" first. Lessons in this course open in order.`,
    },
    422,
  );
}

/** A refusal about a file, worded for a toast and placed for a form. */
function fileRejected(message: string, field = "file"): ApiClientError {
  return new ApiClientError(
    { code: "VALIDATION_FAILED", message, fieldErrors: { [field]: [message] } },
    422,
  );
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

/**
 * A URL-safe slug.
 *
 * Only used for paths created in the builder. Existing slugs are never
 * recomputed on rename — they are in links people have already shared.
 */
function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length > 0 ? base : `path-${String(Date.now())}`;
}

/**
 * Whether this answer has to wait for a person.
 *
 * Only a written answer, and only one that says something: a blank is a miss
 * like any other, and putting it in the marking queue would ask somebody to
 * read an empty box.
 */
function awaitsMarker(
  question: Quiz["questions"][number],
  answer: QuizAnswer | undefined,
): boolean {
  if (question.type !== "FREE_TEXT") return false;
  return answer?.type === "FREE_TEXT" && answer.text.trim().length > 0;
}

/**
 * The percentage, and whether anything is still waiting.
 *
 * A written answer stays out of the denominator until somebody has read it.
 * Counting it as zero marks a learner down for work nobody has looked at yet,
 * and on a quiz whose pass mark is 80 with one written question in five it
 * makes the quiz impossible to pass. Once every one has been marked the score
 * is worked out over the whole quiz, so the mark a person gave it counts.
 *
 * `passed` uses the other denominator on purpose. While something is still
 * waiting it is true only when the pass mark is already cleared whatever the
 * marker decides — because the alternative is telling somebody they passed on
 * Monday and taking it back on Thursday, and a pass that can be withdrawn is
 * not a pass.
 */
function scoreAttempt(
  quiz: Quiz,
  results: readonly QuestionResult[],
): { score: number; passed: boolean; awaitingMarking: boolean } {
  const isWaiting = (questionId: string) =>
    results.find((result) => result.questionId === questionId)?.needsMarking === true;

  const marked = quiz.questions
    .filter((question) => !isWaiting(question.id))
    .reduce((sum, question) => sum + question.points, 0);
  const everything = quiz.questions.reduce((sum, question) => sum + question.points, 0);
  const earned = results
    .filter((result) => !result.needsMarking)
    .reduce((sum, result) => sum + result.pointsAwarded, 0);

  const score = marked === 0 ? 0 : Math.round((earned / marked) * 100);
  const guaranteed = everything === 0 ? 0 : Math.round((earned / everything) * 100);

  return {
    score,
    passed: guaranteed >= quiz.passMark,
    awaitingMarking: results.some((result) => result.needsMarking),
  };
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

/** Below nothing once the date has passed. */
function daysLeft(expiresAt: string): number {
  return (Date.parse(expiresAt) - Date.now()) / 86_400_000;
}

/** As the API reports it: one decimal place, or null when nobody has finished. */
function medianDays(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1
      ? sorted[middle]!
      : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return Math.round(value * 10) / 10;
}
