import { faker } from "@faker-js/faker";
import { z } from "zod";
import {
  ActivityEventSchema,
  AssignmentSchema,
  SurveyAnswerSchema,
  type SurveyAnswer,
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
  type ActivityEvent,
  type Assignment,
  type Badge,
  type Certificate,
  type CertificateTemplate,
  type Course,
  type Enrollment,
  type Group,
  type LearningPath,
  type Note,
  type Notification,
  type PointsEvent,
  type Quiz,
  type QuizAnswer,
  type QuizAttempt,
  type Section,
  type Submission,
  type Tenant,
  type UnitProgress,
  type User,
  type UserSummary,
} from "@corelearn/contracts";

import {
  SEED_BADGES,
  SEED_COURSES,
  SEED_GROUPS,
  SEED_LEVELS,
  SEED_PATHS,
  type SeedQuestion,
  type SeedUnit,
} from "./seed-courses";

/**
 * Builds the whole mock dataset.
 *
 * People come from faker with a fixed seed, so the same forty names appear on
 * every reload and screenshots stay comparable. Courses are hand-written (see
 * seed-courses.ts). Everything is assembled as plain data and then parsed
 * through the contract schemas — which is what makes "the mock data cannot
 * drift from the contracts" true rather than aspirational.
 */

const FAKER_SEED = 20260311;

/**
 * The dataset is built relative to whenever it is built, not to a pinned date.
 *
 * An earlier version fixed this to a calendar date so screenshots would match
 * exactly. That was wrong: the product frames everything as "Due Friday" and
 * "12 min left", and a fixed seed date means every due date drifts further
 * into the past every day until the whole app reads as overdue. Determinism
 * that matters — which people and courses exist — comes from the faker seed,
 * which is still fixed.
 */
function buildNow(): Date {
  const now = new Date();
  // Anchored to 09:00 so "due today" is not affected by the time of day the
  // page happens to be opened.
  now.setHours(9, 0, 0, 0);
  return now;
}

const HLS_TEST_STREAM = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
const SAMPLE_PDF = "/media/sample-guide.pdf";
const SAMPLE_AUDIO = "/media/sample-lesson.mp3";
const SAMPLE_EMBED = "https://example.org/privacy-one-pager";

const iso = (date: Date) => date.toISOString();
const daysFrom = (base: Date, days: number) =>
  new Date(base.getTime() + days * 86_400_000);

export type MockStore = {
  tenant: Tenant;
  users: User[];
  groups: Group[];
  courses: Course[];
  sections: Section[];
  quizzes: Quiz[];
  assignments: Assignment[];
  enrollments: Enrollment[];
  unitProgress: UnitProgress[];
  quizAttempts: QuizAttempt[];
  submissions: Submission[];
  /** Survey answers; `userId` is null on an anonymous survey. DECISIONS 217. */
  surveyResponses: {
    id: string;
    unitId: string;
    userId: string | null;
    answers: SurveyAnswer[];
    submittedAt: string;
  }[];
  paths: LearningPath[];
  certificateTemplates: CertificateTemplate[];
  certificates: Certificate[];
  badges: Badge[];
  earnedBadges: { userId: string; badgeId: string; earnedAt: string }[];
  pointsEvents: PointsEvent[];
  notes: Note[];
  notifications: Notification[];
  activity: ActivityEvent[];
  /** Which seeded user each persona signs in as. */
  personaUserIds: {
    LEARNER: string;
    NEW_LEARNER: string;
    INSTRUCTOR: string;
    ADMIN: string;
  };
  /** The administrators' settings and the owner — see OrganisationSettings. */
  organisation: MockOrganisation;
};

export type MockOrganisation = {
  allowedEmailDomains: string[];
  replyToEmail: string | null;
  defaultCertificateTemplateId: string | null;
  ownerId: string;
  /** Who made each path, by path id — the API's `created_by_id`. DECISIONS 216. */
  pathCreators: Record<string, string>;
};

/**
 * The store as it is persisted, for validating one that comes back.
 *
 * A snapshot in sessionStorage outlives the code that wrote it. Add a field to
 * a contract and every tab that is already open is holding data the new
 * schemas reject — it survives `JSON.parse`, so nothing notices until a client
 * method validates on the way out and the whole app renders as "could not
 * load". Checking the snapshot on the way in costs one lost session of mock
 * edits instead, which is the cheaper of the two.
 *
 * Typed as `ZodType<MockStore>` so the schema and the type above cannot drift:
 * adding a key to one without the other is a compile error.
 */
export const MockStoreSchema: z.ZodType<MockStore> = z.object({
  tenant: TenantSchema,
  users: z.array(UserSchema),
  groups: z.array(GroupSchema),
  courses: z.array(CourseSchema),
  sections: z.array(SectionSchema),
  quizzes: z.array(QuizSchema),
  assignments: z.array(AssignmentSchema),
  enrollments: z.array(EnrollmentSchema),
  unitProgress: z.array(UnitProgressSchema),
  quizAttempts: z.array(QuizAttemptSchema),
  submissions: z.array(SubmissionSchema),
  surveyResponses: z.array(
    z.object({
      id: z.string(),
      unitId: z.string(),
      userId: z.string().nullable(),
      answers: z.array(SurveyAnswerSchema),
      submittedAt: z.string(),
    }),
  ),
  paths: z.array(LearningPathSchema),
  certificateTemplates: z.array(CertificateTemplateSchema),
  certificates: z.array(CertificateSchema),
  badges: z.array(BadgeSchema),
  // Not EarnedBadgeSchema: that is the view the API returns, which embeds the
  // whole badge. The store keeps the join row.
  earnedBadges: z.array(
    z.object({ userId: z.string(), badgeId: z.string(), earnedAt: z.string() }),
  ),
  pointsEvents: z.array(PointsEventSchema),
  notes: z.array(NoteSchema),
  notifications: z.array(NotificationSchema),
  activity: z.array(ActivityEventSchema),
  personaUserIds: z.object({
    LEARNER: z.string(),
    NEW_LEARNER: z.string(),
    INSTRUCTOR: z.string(),
    ADMIN: z.string(),
  }),
  organisation: z.object({
    allowedEmailDomains: z.array(z.string()),
    replyToEmail: z.string().nullable(),
    defaultCertificateTemplateId: z.string().nullable(),
    ownerId: z.string(),
    pathCreators: z.record(z.string(), z.string()),
  }),
});

/**
 * Expands one authored unit into its content and completion rule.
 *
 * Every lesson but a quiz or an assignment is a page (decision 213). A seeded
 * one is the one block it used to be, with the id the database migration
 * gives a converted lesson's block — `<unit id>_b1` — so seeded and migrated
 * courses look the same.
 */
function buildUnitContent(
  unit: SeedUnit,
  unitId: string,
  quizId: string,
  assignmentId: string,
) {
  const page = <TBlock extends object>(block: TBlock) => ({
    type: "PAGE" as const,
    blocks: [{ id: `${unitId}_b1`, ...block }],
  });

  switch (unit.kind) {
    case "video":
      return {
        content: page({
          kind: "VIDEO" as const,
          playbackUrl: HLS_TEST_STREAM,
          durationSeconds: unit.seconds,
          captionsUrl: null,
          transcript: unit.transcript.map(([startSeconds, text]) => ({
            startSeconds,
            text,
          })),
          requiredPercent: 90,
        }),
        completionCriteria: { kind: "REACHED_END" as const },
        type: "VIDEO" as const,
      };
    case "text":
      return {
        content: page({
          kind: "TEXT" as const,
          style: "PLAIN" as const,
          html: unit.html,
        }),
        completionCriteria: { kind: "REACHED_END" as const },
        type: "TEXT" as const,
      };
    case "pdf":
      return {
        content: page({
          kind: "PDF" as const,
          fileUrl: SAMPLE_PDF,
          pageCount: unit.pages,
          downloadable: unit.downloadable,
        }),
        completionCriteria: { kind: "REACHED_END" as const },
        type: "PDF" as const,
      };
    case "embed":
      return {
        content: page({
          kind: "EMBED" as const,
          embedUrl: SAMPLE_EMBED,
          aspectRatio: "16/9" as const,
        }),
        completionCriteria: { kind: "MANUAL" as const },
        type: "EMBED" as const,
      };
    case "audio":
      return {
        content: page({
          kind: "AUDIO" as const,
          fileUrl: SAMPLE_AUDIO,
          durationSeconds: unit.seconds,
          transcript: null,
          requiredPercent: 90,
        }),
        completionCriteria: { kind: "REACHED_END" as const },
        type: "AUDIO" as const,
      };
    case "quiz":
      return {
        content: { type: "QUIZ" as const, quizId },
        completionCriteria: { kind: "PASSED_QUIZ" as const },
        type: "QUIZ" as const,
      };
    case "assignment":
      return {
        content: { type: "ASSIGNMENT" as const, assignmentId },
        completionCriteria: { kind: "SUBMITTED" as const },
        type: "ASSIGNMENT" as const,
      };
  }
}

/** Expands an authored question into its contract shape. */
function buildQuestion(question: SeedQuestion, questionId: string) {
  const base = { id: questionId, prompt: question.prompt, points: 10 };

  switch (question.t) {
    case "single":
      return {
        ...base,
        type: "SINGLE" as const,
        explanation: question.explain,
        options: question.options.map((text, index) => ({
          id: `${questionId}_o${String(index)}`,
          text,
        })),
        correctOptionId: `${questionId}_o${String(question.correct)}`,
      };
    case "multiple":
      return {
        ...base,
        type: "MULTIPLE" as const,
        explanation: question.explain,
        options: question.options.map((text, index) => ({
          id: `${questionId}_o${String(index)}`,
          text,
        })),
        correctOptionIds: question.correct.map(
          (index) => `${questionId}_o${String(index)}`,
        ),
      };
    case "tf":
      return {
        ...base,
        type: "TRUE_FALSE" as const,
        explanation: question.explain,
        correctAnswer: question.correct,
      };
    case "fill":
      return {
        ...base,
        type: "FILL_BLANK" as const,
        explanation: question.explain,
        acceptedAnswers: [...question.accepted],
      };
    case "match":
      return {
        ...base,
        type: "MATCHING" as const,
        explanation: question.explain,
        pairs: question.pairs.map(([left, right], index) => ({
          id: `${questionId}_p${String(index)}`,
          left,
          right,
        })),
      };
    case "order":
      return {
        ...base,
        type: "ORDERING" as const,
        explanation: question.explain,
        items: question.items.map((text, index) => ({
          id: `${questionId}_i${String(index)}`,
          text,
        })),
      };
    case "free":
      return {
        ...base,
        type: "FREE_TEXT" as const,
        explanation: null,
        sampleAnswer: question.sample,
      };
  }
}

/**
 * The right answer to one question, in the shape a learner would have sent.
 *
 * Only used by the seed, to make a completed attempt look like somebody sat
 * it rather than like a row in a table.
 */
function correctAnswerFor(question: Quiz["questions"][number]): QuizAnswer[] {
  switch (question.type) {
    case "SINGLE":
      return [
        { type: "SINGLE", questionId: question.id, optionId: question.correctOptionId },
      ];
    case "MULTIPLE":
      return [
        {
          type: "MULTIPLE",
          questionId: question.id,
          optionIds: [...question.correctOptionIds],
        },
      ];
    case "TRUE_FALSE":
      return [
        {
          type: "TRUE_FALSE",
          questionId: question.id,
          value: question.correctAnswer,
        },
      ];
    case "FILL_BLANK":
      return [
        {
          type: "FILL_BLANK",
          questionId: question.id,
          text: question.acceptedAnswers[0] ?? "",
        },
      ];
    case "MATCHING":
      return [
        {
          type: "MATCHING",
          questionId: question.id,
          matches: question.pairs.map((pair) => ({ leftId: pair.id, rightId: pair.id })),
        },
      ];
    case "ORDERING":
      return [
        {
          type: "ORDERING",
          questionId: question.id,
          itemIds: question.items.map((item) => item.id),
        },
      ];
    case "FREE_TEXT":
      // Written answers are supplied by the caller; there is no right one.
      return [];
  }
}

export function buildSeed(): MockStore {
  faker.seed(FAKER_SEED);
  const SEED_NOW = buildNow();

  const tenantId = "tnt_northwind";
  const tenant = TenantSchema.parse({
    id: tenantId,
    name: "Northwind Group",
    slug: "northwind",
    productName: "Northwind Academy",
    logoUrl: "/media/northwind-logo.svg",
    markUrl: "/media/northwind-mark.svg",
    brandColor: "#7bc043",
    supportEmail: null,
    timeZone: "UTC",
    settings: {
      weeklyGoalMinutes: 90,
      gamificationEnabled: true,
      leaderboardsEnabled: true,
      selfEnrolmentEnabled: true,
      certificateExpiryRemindersDays: 30,
      dueSoonDays: 3,
      weeklySummaryEnabled: true,
    },
  });

  /* ---- People --------------------------------------------------------- */

  const departments = ["Operations", "Customer Service", "Sales", "Leadership", "Field"];
  const locations = ["Leeds", "Manchester", "Bristol", "Glasgow", "Remote"];

  const makeUser = (
    index: number,
    role: User["role"],
    status: User["status"] = "ACTIVE",
  ) => {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const id = `usr_${String(index).padStart(3, "0")}`;
    return UserSchema.parse({
      id,
      tenantId,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@northwind.example`,
      firstName,
      lastName,
      avatarUrl: null,
      role,
      status,
      customFields: {
        department: faker.helpers.arrayElement(departments),
        location: faker.helpers.arrayElement(locations),
        hireDate: iso(faker.date.between({ from: "2019-01-01", to: "2026-02-01" })),
      },
      lastActiveAt:
        status === "INVITED"
          ? null
          : iso(faker.date.between({ from: daysFrom(SEED_NOW, -21), to: SEED_NOW })),
      preferences: {
        reduceMotion: false,
        theme: "system",
        leaderboardOptIn: faker.datatype.boolean({ probability: 0.7 }),
        notifications: {
          courseAssigned: true,
          dueSoon: true,
          overdue: true,
          submissionGraded: true,
          certificateEarned: true,
          weeklySummary: faker.datatype.boolean({ probability: 0.6 }),
        },
      },
      createdAt: iso(faker.date.between({ from: "2019-01-01", to: "2026-02-01" })),
    });
  };

  const users: User[] = [];
  let userIndex = 1;

  // Two admins, three instructors, then learners.
  for (let i = 0; i < 2; i += 1) users.push(makeUser(userIndex++, "ADMIN"));
  for (let i = 0; i < 3; i += 1) users.push(makeUser(userIndex++, "INSTRUCTOR"));
  for (let i = 0; i < 33; i += 1) users.push(makeUser(userIndex++, "LEARNER"));
  // Two invited people, so the pending-invites card has something to show.
  for (let i = 0; i < 2; i += 1) users.push(makeUser(userIndex++, "LEARNER", "INVITED"));

  const admins = users.filter((u) => u.role === "ADMIN");
  const instructors = users.filter((u) => u.role === "INSTRUCTOR");
  const learners = users.filter((u) => u.role === "LEARNER" && u.status === "ACTIVE");

  const primaryLearner = learners[0]!;
  const newLearner = learners[1]!;

  const summary = (user: User): UserSummary => ({
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    email: user.email,
    role: user.role,
  });

  /* ---- Groups --------------------------------------------------------- */

  const groups: Group[] = SEED_GROUPS.map((group, index) => {
    // Deal learners round-robin so every group has members and nobody is in none.
    const memberIds = learners
      .filter((_, i) => i % SEED_GROUPS.length === index)
      .map((u) => u.id);
    return GroupSchema.parse({
      id: `grp_${String(index + 1)}`,
      tenantId,
      name: group.name,
      description: group.description,
      memberIds,
      autoEnrollCourseIds: [],
      autoEnrollPathIds: [],
      createdAt: iso(daysFrom(SEED_NOW, -400)),
    });
  });

  /* ---- Certificate templates ------------------------------------------ */

  const certificateTemplates: CertificateTemplate[] = [
    CertificateTemplateSchema.parse({
      id: "tpl_standard",
      tenantId,
      name: "Northwind standard",
      backgroundUrl: null,
      fields: [
        { id: "f1", text: "{learnerName}", x: 50, y: 42, fontSize: 36, align: "center" },
        { id: "f2", text: "{courseTitle}", x: 50, y: 56, fontSize: 20, align: "center" },
        {
          id: "f3",
          text: "Issued {issuedDate}",
          x: 50,
          y: 74,
          fontSize: 12,
          align: "center",
        },
        {
          id: "f4",
          text: "{verificationCode}",
          x: 50,
          y: 82,
          fontSize: 10,
          align: "center",
        },
      ],
      expiresAfterDays: 365,
    }),
  ];

  /* ---- Courses -------------------------------------------------------- */

  const courses: Course[] = [];
  const sections: Section[] = [];
  const quizzes: Quiz[] = [];
  const assignments: Assignment[] = [];

  SEED_COURSES.forEach((seedCourse, courseIndex) => {
    const courseId = `crs_${seedCourse.slug}`;
    let unitCount = 0;
    let estimatedMinutes = 0;

    seedCourse.sections.forEach((seedSection, sectionIndex) => {
      const sectionId = `sec_${seedCourse.slug}_${String(sectionIndex + 1)}`;

      const units = seedSection.units.map((seedUnit, unitIdx) => {
        const unitId = `unt_${seedCourse.slug}_${String(sectionIndex + 1)}_${String(unitIdx + 1)}`;
        const quizId = `qz_${unitId}`;
        const assignmentId = `asg_${unitId}`;
        const { content, completionCriteria, type } = buildUnitContent(
          seedUnit,
          unitId,
          quizId,
          assignmentId,
        );

        if (seedUnit.kind === "quiz") {
          quizzes.push(
            QuizSchema.parse({
              id: quizId,
              unitId,
              title: seedUnit.title,
              passMark: seedUnit.passMark,
              timeLimitSeconds: seedUnit.timeLimitSeconds,
              attemptsAllowed: seedUnit.attempts,
              shuffleQuestions: false,
              // One quiz teaches as you go and one holds feedback to the end,
              // so both paths are reviewable. Instant suits a short knowledge
              // check; a timed assessment reads as a test and should not
              // interrupt.
              feedbackMode:
                seedUnit.timeLimitSeconds === null ? "INSTANT" : "AFTER_SUBMIT",
              questions: seedUnit.questions.map((question, qIdx) =>
                buildQuestion(question, `${quizId}_q${String(qIdx + 1)}`),
              ),
            }),
          );
        }

        if (seedUnit.kind === "assignment") {
          assignments.push(
            AssignmentSchema.parse({
              id: assignmentId,
              unitId,
              title: seedUnit.title,
              instructions: seedUnit.instructions,
              dueAt:
                seedUnit.dueInDays === undefined
                  ? null
                  : iso(daysFrom(SEED_NOW, seedUnit.dueInDays)),
              allowFiles: true,
              allowText: true,
              acceptedFileTypes: [".pdf", ".docx", ".txt"],
              maxFileSizeBytes: 10 * 1024 * 1024,
            }),
          );
        }

        unitCount += 1;
        estimatedMinutes += seedUnit.minutes;

        return {
          id: unitId,
          sectionId,
          title: seedUnit.title,
          order: unitIdx,
          type,
          estimatedMinutes: seedUnit.minutes,
          content,
          completionCriteria,
          countsTowardCompletion: true,
          isLocked: false,
        };
      });

      sections.push(
        SectionSchema.parse({
          id: sectionId,
          courseId,
          title: seedSection.title,
          order: sectionIndex,
          units,
        }),
      );
    });

    courses.push(
      CourseSchema.parse({
        id: courseId,
        tenantId,
        title: seedCourse.title,
        slug: seedCourse.slug,
        summary: seedCourse.summary,
        description: seedCourse.description,
        coverImageUrl: null,
        category: seedCourse.category,
        stage: seedCourse.stage ?? null,
        level: seedCourse.level ?? null,
        status: seedCourse.status,
        visibility: seedCourse.visibility,
        estimatedMinutes,
        instructorIds: [instructors[courseIndex % instructors.length]!.id],
        prerequisiteCourseIds: [],
        completionRule: seedCourse.requiresPassingQuizzes
          ? "ALL_UNITS_AND_PASS_QUIZZES"
          : "ALL_UNITS",
        certificateTemplateId: seedCourse.hasCertificate ? "tpl_standard" : null,
        dueInDays: seedCourse.dueInDays,
        lessonsInOrder: seedCourse.lessonsInOrder ?? false,
        unitCount,
        updatedAt: iso(daysFrom(SEED_NOW, -(courseIndex * 3 + 2))),
        createdAt: iso(daysFrom(SEED_NOW, -(200 - courseIndex * 5))),
      }),
    );
  });

  const publishedCourses = courses.filter((c) => c.status === "PUBLISHED");
  const courseUnits = (courseId: string) =>
    sections.filter((s) => s.courseId === courseId).flatMap((s) => s.units);

  /* ---- Paths ---------------------------------------------------------- */

  const paths: LearningPath[] = SEED_PATHS.map((path, index) =>
    LearningPathSchema.parse({
      id: `pth_${path.slug}`,
      tenantId,
      title: path.title,
      slug: path.slug,
      description: path.description,
      coverImageUrl: null,
      courseIds: path.courseSlugs.map((slug) => `crs_${slug}`),
      enforceOrder: path.enforceOrder,
      certificateTemplateId: path.hasCertificate ? "tpl_standard" : null,
      createdAt: iso(daysFrom(SEED_NOW, -300 + index * 10)),
    }),
  );

  /* ---- Enrolments ----------------------------------------------------- */

  const enrollments: Enrollment[] = [];
  const unitProgress: UnitProgress[] = [];
  let enrollmentSeq = 1;

  /**
   * Creates an enrolment and the matching per-unit progress.
   * `completedUnits` drives every derived number, so progress percent,
   * minutes remaining and the resume point can never contradict each other.
   */
  function enrol(
    user: User,
    course: Course,
    options: {
      completedUnits: number;
      dueOffsetDays: number | null;
      source?: Enrollment["source"];
      enrolledDaysAgo?: number;
      positionSeconds?: number;
    },
  ): Enrollment {
    const units = courseUnits(course.id);
    const completed = Math.min(options.completedUnits, units.length);
    const enrollmentId = `enr_${String(enrollmentSeq++).padStart(4, "0")}`;
    const enrolledAt = daysFrom(SEED_NOW, -(options.enrolledDaysAgo ?? 14));

    const remainingUnits = units.slice(completed);
    const minutesRemaining = remainingUnits.reduce(
      (sum, u) => sum + u.estimatedMinutes,
      0,
    );
    const progressPercent =
      units.length === 0 ? 0 : Math.round((completed / units.length) * 100);
    const dueAt =
      options.dueOffsetDays === null
        ? null
        : iso(daysFrom(SEED_NOW, options.dueOffsetDays));

    const isComplete = completed === units.length && units.length > 0;
    const overdue =
      !isComplete && options.dueOffsetDays !== null && options.dueOffsetDays < 0;

    const status: Enrollment["status"] = isComplete
      ? "COMPLETED"
      : overdue
        ? "OVERDUE"
        : completed === 0
          ? "NOT_STARTED"
          : "IN_PROGRESS";

    const resumeUnit = remainingUnits[0] ?? null;

    units.forEach((unit, index) => {
      unitProgress.push(
        UnitProgressSchema.parse({
          enrollmentId,
          unitId: unit.id,
          status:
            index < completed
              ? "COMPLETED"
              : index === completed && options.positionSeconds
                ? "IN_PROGRESS"
                : "NOT_STARTED",
          positionSeconds: index === completed ? (options.positionSeconds ?? 0) : 0,
          // A resume point on a video or audio page is its one block's.
          blockPositions:
            index === completed &&
            options.positionSeconds &&
            (unit.type === "VIDEO" || unit.type === "AUDIO")
              ? { [`${unit.id}_b1`]: options.positionSeconds }
              : {},
          // Watched as far as it got: in this story nobody skipped ahead.
          blockWatched:
            index === completed &&
            options.positionSeconds &&
            (unit.type === "VIDEO" || unit.type === "AUDIO")
              ? { [`${unit.id}_b1`]: options.positionSeconds }
              : {},
          completedAt: index < completed ? iso(daysFrom(enrolledAt, index + 1)) : null,
        }),
      );
    });

    const enrollment = EnrollmentSchema.parse({
      id: enrollmentId,
      tenantId,
      userId: user.id,
      courseId: course.id,
      source: options.source ?? "GROUP",
      status,
      progressPercent,
      minutesRemaining,
      unitsRemaining: remainingUnits.length,
      dueAt,
      enrolledAt: iso(enrolledAt),
      completedAt: isComplete ? iso(daysFrom(SEED_NOW, -3)) : null,
      lastUnitId:
        completed > 0 || options.positionSeconds ? (resumeUnit?.id ?? null) : null,
      lastPositionSeconds: options.positionSeconds ?? 0,
    });

    enrollments.push(enrollment);
    return enrollment;
  }

  const bySlug = (slug: string) => courses.find((c) => c.slug === slug)!;

  // The primary learner is hand-dealt so every learner state is on screen at
  // once: something to continue, something overdue, something due soon,
  // something finished, and something not started.
  enrol(primaryLearner, bySlug("workplace-safety-essentials"), {
    completedUnits: 3,
    dueOffsetDays: 2,
    positionSeconds: 143,
    enrolledDaysAgo: 9,
  });
  enrol(primaryLearner, bySlug("data-privacy-basics"), {
    completedUnits: 1,
    dueOffsetDays: -3,
    enrolledDaysAgo: 24,
  });
  enrol(primaryLearner, bySlug("new-hire-onboarding"), {
    completedUnits: 6,
    dueOffsetDays: -20,
    enrolledDaysAgo: 40,
  });
  enrol(primaryLearner, bySlug("handling-difficult-conversations"), {
    completedUnits: 0,
    dueOffsetDays: null,
    source: "SELF",
    enrolledDaysAgo: 2,
  });
  enrol(primaryLearner, bySlug("fire-safety-and-evacuation"), {
    completedUnits: 0,
    dueOffsetDays: 6,
    enrolledDaysAgo: 8,
  });

  // Everyone else gets a spread, so reports and the admin tables have shape.
  learners.slice(2).forEach((user, index) => {
    const picks = [
      publishedCourses[index % publishedCourses.length]!,
      publishedCourses[(index + 3) % publishedCourses.length]!,
      publishedCourses[(index + 7) % publishedCourses.length]!,
    ];
    const unique = [...new Map(picks.map((c) => [c.id, c])).values()];

    unique.forEach((course, pick) => {
      const total = courseUnits(course.id).length;
      const shape = (index + pick) % 5;
      const completedUnits =
        shape === 0
          ? total
          : shape === 1
            ? 0
            : Math.max(1, Math.floor(total * (shape / 5)));
      const dueOffsetDays =
        shape === 3 ? -(2 + (index % 9)) : shape === 4 ? 1 + (index % 6) : 20 + index;

      enrol(user, course, {
        completedUnits,
        dueOffsetDays: course.dueInDays === null ? null : dueOffsetDays,
        enrolledDaysAgo: 10 + (index % 30),
      });
    });
  });

  /* ---- Quiz attempts -------------------------------------------------- */

  const quizAttempts: QuizAttempt[] = [];
  const safetyQuiz = quizzes.find((q) => q.id.includes("workplace-safety"))!;
  const privacyQuiz = quizzes.find((q) => q.id.includes("data-privacy"))!;

  const attemptFor = (
    quiz: Quiz,
    user: User,
    attemptNumber: number,
    score: number,
    daysAgo: number,
  ) =>
    QuizAttemptSchema.parse({
      id: `att_${quiz.id}_${user.id}_${String(attemptNumber)}`,
      quizId: quiz.id,
      userId: user.id,
      attemptNumber,
      answers: [],
      results: quiz.questions.map((question, index) => ({
        questionId: question.id,
        // Deterministically mark the tail wrong to match the score.
        correct: index < Math.round((score / 100) * quiz.questions.length),
        pointsAwarded:
          index < Math.round((score / 100) * quiz.questions.length) ? question.points : 0,
        explanation: question.explanation,
        needsMarking: false,
        markerComment: null,
      })),
      score,
      passed: score >= quiz.passMark,
      awaitingMarking: false,
      startedAt: iso(daysFrom(SEED_NOW, -daysAgo)),
      submittedAt: iso(daysFrom(SEED_NOW, -daysAgo)),
    });

  /**
   * An attempt with a written answer nobody has read yet.
   *
   * The score is the automatically marked part only, the written question is
   * out of its denominator, and the pass is deliberately left undecided —
   * which is the whole state the marking queue exists to resolve.
   */
  const awaitingAttemptFor = (
    quiz: Quiz,
    user: User,
    daysAgo: number,
    written: string,
  ) => {
    // Everything automatic is right, so the score is the auto part in full.
    const results = quiz.questions.map((question) => {
      const needsMarking = question.type === "FREE_TEXT";
      return {
        questionId: question.id,
        correct: !needsMarking,
        pointsAwarded: needsMarking ? 0 : question.points,
        explanation: question.explanation,
        needsMarking,
        markerComment: null,
      };
    });
    const auto = results.reduce((sum, result) => sum + result.pointsAwarded, 0);
    const everything = quiz.questions.reduce((sum, question) => sum + question.points, 0);

    return QuizAttemptSchema.parse({
      id: `att_${quiz.id}_${user.id}_1`,
      quizId: quiz.id,
      userId: user.id,
      attemptNumber: 1,
      // Every question answered, not only the written one: a results screen
      // that says "you skipped this" beside a tick is seeded data showing
      // through, and it is the screen the marking queue links back to.
      answers: quiz.questions.flatMap((question) =>
        question.type === "FREE_TEXT"
          ? [{ type: "FREE_TEXT" as const, questionId: question.id, text: written }]
          : correctAnswerFor(question),
      ),
      results,
      // The marked part is all correct, so the score is 100 of what has been
      // marked. The pass waits: a zero on the written answer could still sink
      // it, and scoreAttempt applies the same rule to a live submission.
      score: auto === 0 ? 0 : 100,
      passed: everything > 0 && Math.round((auto / everything) * 100) >= quiz.passMark,
      awaitingMarking: true,
      startedAt: iso(daysFrom(SEED_NOW, -daysAgo)),
      submittedAt: iso(daysFrom(SEED_NOW, -daysAgo)),
    });
  };

  // A failed attempt followed by a pass — the "retry the ones I missed" path.
  quizAttempts.push(attemptFor(privacyQuiz, primaryLearner, 1, 50, 12));
  quizAttempts.push(attemptFor(safetyQuiz, learners[4]!, 1, 60, 18));
  quizAttempts.push(attemptFor(safetyQuiz, learners[4]!, 2, 100, 17));
  learners.slice(5, 14).forEach((user, index) => {
    quizAttempts.push(
      attemptFor(safetyQuiz, user, 1, 70 + ((index * 7) % 31), 5 + index),
    );
  });

  /*
   * Written answers waiting for somebody to read them.
   *
   * Taken from the people actually enrolled on the course, so following one
   * from the marking queue to the learner's own results screen works — an
   * attempt by somebody who was never enrolled is a row nobody can open.
   */
  const leadingQuiz = quizzes.find((q) => q.id.includes("leading-your-first-team"));
  const leadingLearners = enrollments
    .filter((enrollment) => enrollment.courseId === bySlug("leading-your-first-team").id)
    .flatMap((enrollment) => {
      const user = learners.find((candidate) => candidate.id === enrollment.userId);
      return user ? [user] : [];
    });

  if (leadingQuiz && leadingLearners.length >= 2) {
    quizAttempts.push(
      awaitingAttemptFor(
        leadingQuiz,
        leadingLearners[0]!,
        4,
        "I sign off every purchase order under a thousand pounds. I could hand that to the team leads if we agreed a written limit and I looked at a sample each month instead of every one. The thing stopping me is that I have never written the limit down, so nobody knows what good looks like.",
      ),
    );
    quizAttempts.push(
      awaitingAttemptFor(
        leadingQuiz,
        leadingLearners[1]!,
        2,
        "Probably the weekly report. I would need someone to actually want to do it.",
      ),
    );
  }

  /* ---- Submissions ---------------------------------------------------- */

  const submissions: Submission[] = [];
  const conversationAssignment = assignments.find((a) =>
    a.id.includes("handling-difficult-conversations"),
  )!;

  const instructorName = `${instructors[0]!.firstName} ${instructors[0]!.lastName}`;

  learners.slice(6, 11).forEach((user, index) => {
    const graded = index < 2;
    const submittedAt = iso(daysFrom(SEED_NOW, -(index + 2)));
    const gradedAt = iso(daysFrom(SEED_NOW, -1));
    const feedback =
      "Clear outcome sentence, and you named the behaviour rather than the person. Try opening with the deadline next time.";

    submissions.push(
      SubmissionSchema.parse({
        id: `sub_${String(index + 1).padStart(3, "0")}`,
        assignmentId: conversationAssignment.id,
        userId: user.id,
        files: [],
        text: "I have been putting off telling a supplier their delivery slots no longer work for us. A good outcome is that we agree new slots this week, not that they accept it was their fault.",
        status: graded ? "GRADED" : "SUBMITTED",
        grade: graded ? 80 + index * 5 : null,
        feedback: graded ? feedback : null,
        gradedById: graded ? instructors[0]!.id : null,
        submittedAt,
        gradedAt: graded ? gradedAt : null,
        history: [
          {
            id: `sev_${String(index + 1)}_1`,
            kind: "SUBMITTED",
            at: submittedAt,
            actorName: `${user.firstName} ${user.lastName}`,
            grade: null,
            note: null,
          },
          ...(graded
            ? [
                {
                  id: `sev_${String(index + 1)}_2`,
                  kind: "GRADED" as const,
                  at: gradedAt,
                  actorName: instructorName,
                  grade: 80 + index * 5,
                  note: feedback,
                },
              ]
            : []),
        ],
      }),
    );
  });

  // The primary learner's own submission, so the states after submitting —
  // waiting, marked, sent back — are reachable without switching accounts.
  const NEAR_MISS_FEEDBACK =
    "Good spot, and the timing detail is exactly right. The prevention step is missing though — say who should have moved it and when, and send it back to me.";
  const nearMissAssignment = assignments.find((a) =>
    a.id.includes("workplace-safety-essentials"),
  )!;
  submissions.push(
    SubmissionSchema.parse({
      id: "sub_near_miss_primary",
      assignmentId: nearMissAssignment.id,
      userId: primaryLearner.id,
      files: [
        {
          id: "sfl_near_miss_1",
          fileName: "near-miss-loading-bay.pdf",
          sizeBytes: 148_320,
          url: "/media/sample-guide.pdf",
        },
      ],
      text: "A pallet truck was left across the fire door at the Leeds depot overnight. Nobody was hurt. If the alarm had gone at 6am the door would not have opened.",
      status: "NEEDS_REVISION",
      grade: null,
      feedback: NEAR_MISS_FEEDBACK,
      gradedById: instructors[0]!.id,
      submittedAt: iso(daysFrom(SEED_NOW, -3)),
      gradedAt: iso(daysFrom(SEED_NOW, -2)),
      history: [
        {
          id: "sev_near_miss_1",
          kind: "SUBMITTED",
          at: iso(daysFrom(SEED_NOW, -3)),
          actorName: `${primaryLearner.firstName} ${primaryLearner.lastName}`,
          grade: null,
          note: null,
        },
        {
          id: "sev_near_miss_2",
          kind: "RETURNED",
          at: iso(daysFrom(SEED_NOW, -2)),
          actorName: instructorName,
          grade: null,
          note: NEAR_MISS_FEEDBACK,
        },
      ],
    }),
  );

  /* ---- Gamification --------------------------------------------------- */

  const badges: Badge[] = SEED_BADGES.map((badge, index) =>
    BadgeSchema.parse({
      id: `bdg_${String(index + 1)}`,
      tenantId,
      name: badge.name,
      description: badge.description,
      iconKey: badge.iconKey,
      criteria: badge.criteria,
    }),
  );

  const earnedBadges = [
    {
      userId: primaryLearner.id,
      badgeId: "bdg_1",
      earnedAt: iso(daysFrom(SEED_NOW, -34)),
    },
    {
      userId: primaryLearner.id,
      badgeId: "bdg_5",
      earnedAt: iso(daysFrom(SEED_NOW, -12)),
    },
    ...learners.slice(2, 12).map((user, index) => ({
      userId: user.id,
      badgeId: `bdg_${String((index % 4) + 1)}`,
      earnedAt: iso(daysFrom(SEED_NOW, -(index + 4))),
    })),
  ];

  const pointsEvents: PointsEvent[] = [];
  let pointsSeq = 1;
  const addPoints = (
    user: User,
    amount: number,
    reason: PointsEvent["reason"],
    description: string,
    daysAgo: number,
  ) => {
    pointsEvents.push(
      PointsEventSchema.parse({
        id: `pts_${String(pointsSeq++).padStart(4, "0")}`,
        userId: user.id,
        amount,
        reason,
        description,
        createdAt: iso(daysFrom(SEED_NOW, -daysAgo)),
      }),
    );
  };

  addPoints(primaryLearner, 150, "COURSE_COMPLETED", "Finished New Hire Onboarding", 33);
  addPoints(primaryLearner, 50, "BADGE_EARNED", "Earned the Fast starter badge", 33);
  addPoints(primaryLearner, 40, "QUIZ_PASSED", "Passed Check what you remember", 33);
  addPoints(primaryLearner, 30, "STREAK_EXTENDED", "Extended your streak to 5 weeks", 5);
  addPoints(
    primaryLearner,
    60,
    "UNIT_COMPLETED",
    "Completed 3 lessons in Workplace Safety",
    4,
  );

  learners.slice(2).forEach((user, index) => {
    addPoints(
      user,
      120 + ((index * 37) % 600),
      "COURSE_COMPLETED",
      "Finished a course",
      3 + (index % 25),
    );
    if (index % 3 === 0) {
      addPoints(user, 40, "QUIZ_PASSED", "Passed a quiz", 2 + (index % 10));
    }
  });

  /* ---- Certificates --------------------------------------------------- */

  const certificates: Certificate[] = [
    CertificateSchema.parse({
      id: "cer_0001",
      tenantId,
      userId: primaryLearner.id,
      courseId: bySlug("new-hire-onboarding").id,
      pathId: null,
      templateId: "tpl_standard",
      title: "New Hire Onboarding",
      learnerName: `${primaryLearner.firstName} ${primaryLearner.lastName}`,
      verificationCode: "NW-7QF4-2K9B",
      issuedAt: iso(daysFrom(SEED_NOW, -33)),
      expiresAt: iso(daysFrom(SEED_NOW, 332)),
    }),
    // Expiring soon, so the expiry warning has something to warn about.
    CertificateSchema.parse({
      id: "cer_0002",
      tenantId,
      userId: primaryLearner.id,
      courseId: bySlug("fire-safety-and-evacuation").id,
      pathId: null,
      templateId: "tpl_standard",
      title: "Fire Safety and Evacuation",
      learnerName: `${primaryLearner.firstName} ${primaryLearner.lastName}`,
      verificationCode: "NW-3XP8-7M2D",
      issuedAt: iso(daysFrom(SEED_NOW, -344)),
      expiresAt: iso(daysFrom(SEED_NOW, 21)),
    }),
    // Already lapsed, so /verify has an expired code to show and the
    // certificates list has a renewal to nag about.
    CertificateSchema.parse({
      id: "cer_0003",
      tenantId,
      userId: primaryLearner.id,
      courseId: bySlug("data-privacy-basics").id,
      pathId: null,
      templateId: "tpl_standard",
      title: "Data Privacy Basics",
      learnerName: `${primaryLearner.firstName} ${primaryLearner.lastName}`,
      verificationCode: "NW-5HD1-9R6T",
      issuedAt: iso(daysFrom(SEED_NOW, -400)),
      expiresAt: iso(daysFrom(SEED_NOW, -35)),
    }),
    ...learners.slice(2, 16).map((user, index) =>
      CertificateSchema.parse({
        id: `cer_${String(index + 4).padStart(4, "0")}`,
        tenantId,
        userId: user.id,
        courseId: publishedCourses[index % publishedCourses.length]!.id,
        pathId: null,
        templateId: "tpl_standard",
        title: publishedCourses[index % publishedCourses.length]!.title,
        learnerName: `${user.firstName} ${user.lastName}`,
        verificationCode: `NW-${String(1000 + index * 7)}-${String(4000 + index * 13)}`,
        issuedAt: iso(daysFrom(SEED_NOW, -(20 + index * 9))),
        expiresAt: iso(daysFrom(SEED_NOW, 345 - index * 9)),
      }),
    ),
  ];

  /* ---- Notes, notifications, activity ---------------------------------- */

  const safetyUnits = courseUnits(bySlug("workplace-safety-essentials").id);
  const notes: Note[] = [
    NoteSchema.parse({
      id: "not_0001",
      userId: primaryLearner.id,
      courseId: bySlug("workplace-safety-essentials").id,
      unitId: safetyUnits[1]!.id,
      positionSeconds: 95,
      body: "Three hazards: wet floors near chillers, trailing cables, working at height without a spotter.",
      createdAt: iso(daysFrom(SEED_NOW, -6)),
      updatedAt: iso(daysFrom(SEED_NOW, -6)),
    }),
    NoteSchema.parse({
      id: "not_0002",
      userId: primaryLearner.id,
      courseId: bySlug("workplace-safety-essentials").id,
      unitId: safetyUnits[2]!.id,
      positionSeconds: null,
      body: "Eye protection for every braze, even one joint. No exceptions to the three PPE rules.",
      createdAt: iso(daysFrom(SEED_NOW, -5)),
      updatedAt: iso(daysFrom(SEED_NOW, -5)),
    }),
    NoteSchema.parse({
      id: "not_0003",
      userId: primaryLearner.id,
      courseId: bySlug("new-hire-onboarding").id,
      unitId: courseUnits(bySlug("new-hire-onboarding").id)[0]!.id,
      positionSeconds: 58,
      body: "Service contracts, not hardware, are where the revenue is. Worth remembering for the scheduling conversation.",
      createdAt: iso(daysFrom(SEED_NOW, -35)),
      updatedAt: iso(daysFrom(SEED_NOW, -35)),
    }),
  ];

  const notifications: Notification[] = [
    NotificationSchema.parse({
      id: "ntf_0001",
      userId: primaryLearner.id,
      type: "DUE_SOON",
      title: "Workplace Safety Essentials is due Friday",
      body: "You have 12 minutes left. Two lessons to your certificate.",
      href: "/courses/workplace-safety-essentials",
      readAt: null,
      createdAt: iso(daysFrom(SEED_NOW, -1)),
    }),
    NotificationSchema.parse({
      id: "ntf_0002",
      userId: primaryLearner.id,
      type: "OVERDUE",
      title: "Data Privacy Basics is 3 days overdue",
      body: "Pick it up where you left off — about 24 minutes left.",
      href: "/courses/data-privacy-basics",
      readAt: null,
      createdAt: iso(daysFrom(SEED_NOW, -3)),
    }),
    NotificationSchema.parse({
      id: "ntf_0003",
      userId: primaryLearner.id,
      type: "CERTIFICATE_EARNED",
      title: "Your New Hire Onboarding certificate is ready",
      body: "Download it or share the verification link.",
      href: "/certificates/cer_0001",
      readAt: iso(daysFrom(SEED_NOW, -30)),
      createdAt: iso(daysFrom(SEED_NOW, -33)),
    }),
    NotificationSchema.parse({
      id: "ntf_0004",
      userId: primaryLearner.id,
      type: "BADGE_EARNED",
      title: "You earned On target",
      body: "Four weeks of hitting your goal. Keep going.",
      href: "/achievements",
      readAt: iso(daysFrom(SEED_NOW, -11)),
      createdAt: iso(daysFrom(SEED_NOW, -12)),
    }),
  ];

  const activity: ActivityEvent[] = [
    {
      action: "COURSE_PUBLISHED" as const,
      actor: instructors[0]!,
      targetType: "COURSE" as const,
      targetId: bySlug("giving-feedback-that-lands").id,
      summary: "published Giving Feedback That Lands",
      daysAgo: 2,
    },
    {
      action: "SUBMISSION_RECEIVED" as const,
      actor: learners[6]!,
      targetType: "SUBMISSION" as const,
      targetId: "sub_001",
      summary: "submitted Write your opening",
      daysAgo: 2,
    },
    {
      action: "COURSE_COMPLETED" as const,
      actor: learners[4]!,
      targetType: "COURSE" as const,
      targetId: bySlug("workplace-safety-essentials").id,
      summary: "completed Workplace Safety Essentials",
      daysAgo: 3,
    },
    {
      action: "CERTIFICATE_ISSUED" as const,
      actor: learners[4]!,
      targetType: "CERTIFICATE" as const,
      targetId: "cer_0003",
      summary: "earned a Workplace Safety Essentials certificate",
      daysAgo: 3,
    },
    {
      action: "USER_INVITED" as const,
      actor: admins[0]!,
      targetType: "USER" as const,
      targetId: users[users.length - 1]!.id,
      summary: "invited 2 people to Northwind Group",
      daysAgo: 4,
    },
    {
      action: "QUIZ_FAILED" as const,
      actor: primaryLearner,
      targetType: "COURSE" as const,
      targetId: bySlug("data-privacy-basics").id,
      summary: "did not pass Privacy assessment",
      daysAgo: 12,
    },
  ].map((event, index) =>
    ActivityEventSchema.parse({
      id: `act_${String(index + 1).padStart(4, "0")}`,
      tenantId,
      actor: summary(event.actor),
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      summary: event.summary,
      createdAt: iso(daysFrom(SEED_NOW, -event.daysAgo)),
    }),
  );

  return {
    tenant,
    users,
    groups,
    courses,
    sections,
    quizzes,
    assignments,
    enrollments,
    unitProgress,
    quizAttempts,
    submissions,
    surveyResponses: [],
    paths,
    certificateTemplates,
    certificates,
    badges,
    earnedBadges,
    pointsEvents,
    notes,
    notifications,
    activity,
    personaUserIds: {
      LEARNER: primaryLearner.id,
      NEW_LEARNER: newLearner.id,
      INSTRUCTOR: instructors[0]!.id,
      ADMIN: admins[0]!.id,
    },
    // The persona administrator owns Northwind, as in the database seed.
    organisation: {
      allowedEmailDomains: [],
      replyToEmail: null,
      defaultCertificateTemplateId: certificateTemplates[0]?.id ?? null,
      ownerId: admins[0]!.id,
      // The seeded paths predate keeping track, as on a migrated database.
      pathCreators: {},
    },
  };
}

export { SEED_LEVELS };
