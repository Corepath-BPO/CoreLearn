import { config } from "dotenv";
import * as argon2 from "argon2";
import { buildSeed, SEED_LEVELS, type MockStore } from "@corelearn/api-client";
import type { Question, Submission } from "@corelearn/contracts";

import type { Prisma } from "../src/generated/prisma/client";

import { createOwnerClient } from "../src/client";
import { ARGON2_OPTIONS } from "../src/password";

config({ path: "../../.env" });

/**
 * Seeds Postgres from the phase 1 mock.
 *
 * This does not reimplement the seed data — it imports `buildSeed()`, the same
 * function the mock API served from, and writes what it returns. That is the
 * whole design: the database comes up holding exactly the dataset every screen
 * was built and reviewed against, so a screen that looked right against the
 * mock looks right against the API, and the two cannot drift because there is
 * only one of them.
 *
 * Everything buildSeed() returns has already been parsed through the contract
 * schemas, so nothing here re-validates. What this file does is the part the
 * mock never had to: turn a document graph into rows.
 */

/**
 * The password every seeded account has.
 *
 * A fixed, published, obviously-fake credential is the honest thing for a demo
 * dataset — the alternative is forty random passwords nobody can use, or a
 * pretence of security around accounts that are public sample data anyway.
 * The guard below is what keeps it from ever reaching an environment where
 * that would be a lie.
 */
const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "CoreLearn!Demo2026";

function assertSafeToSeed(): void {
  const environment = process.env.NODE_ENV ?? "development";
  const forced = process.env.SEED_ALLOW_NON_DEV === "true";

  if (environment !== "development" && environment !== "test" && !forced) {
    throw new Error(
      `Refusing to seed with NODE_ENV="${environment}". This seeder deletes ` +
        "the Northwind organisation and then creates forty accounts that share one published " +
        "password. If that is genuinely what you want somewhere other than a " +
        "development or test database, set SEED_ALLOW_NON_DEV=true.",
    );
  }
}

const toDate = (value: string) => new Date(value);
const toDateOrNull = (value: string | null) => (value === null ? null : new Date(value));

/**
 * Splits a question into the columns it shares with every other question and
 * the jsonb body that is particular to its type.
 *
 * The base fields are named rather than the variant ones, because the variants
 * are what differ and listing them would mean seven branches that have to be
 * kept in step with the contract. Removing five known keys is one branch that
 * cannot fall behind.
 */
function questionBody(question: Question): Prisma.InputJsonObject {
  const {
    id: _id,
    prompt: _prompt,
    explanation: _e,
    points: _p,
    type: _t,
    ...body
  } = question;
  // No assertion needed: everything left came out of a zod-parsed contract, so
  // it is already a plain JSON value and structurally satisfies Prisma's input
  // type. The annotation is what proves that rather than assuming it.
  return body;
}

/** Oldest first, which is the order the submission timeline renders. */
function sortedHistory(submission: Submission) {
  return [...submission.history].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
}

async function main(): Promise<void> {
  assertSafeToSeed();

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env at the repo root.",
    );
  }

  const prisma = createOwnerClient({ connectionString: url });
  const store: MockStore = buildSeed();
  const tenantId = store.tenant.id;

  console.log(`Seeding tenant "${store.tenant.name}" (${tenantId})`);

  /*
   * Only the seed's own organisation is put back; any other is left alone.
   *
   * This used to truncate every table, which was fine while Northwind was the
   * only organisation a development database ever held. It is not any more:
   * an organisation made with `org:create` lives beside it, and every API
   * end-to-end test re-seeds. So the seed now deletes Northwind and lets the
   * foreign keys take everything of its with it — every tenant table reaches
   * `tenants` through a cascading chain, which is what the delete relies on
   * instead of a hand-kept list. Certificates go first because their link to
   * a certificate template is RESTRICT, and a cascade that reached a template
   * before its certificates would stop there. See docs/DECISIONS.md 192.
   *
   * By id and by slug: a database seeded by an older version has Northwind
   * under the same slug, and the slug is what has to be free.
   */
  const previous = await prisma.tenant.findMany({
    where: { OR: [{ id: tenantId }, { slug: store.tenant.slug }] },
    select: { id: true },
  });
  const previousIds = previous.map((tenant) => tenant.id);

  await prisma.$transaction([
    prisma.certificate.deleteMany({ where: { tenantId: { in: previousIds } } }),
    prisma.tenant.deleteMany({ where: { id: { in: previousIds } } }),
  ]);

  const others = await prisma.tenant.findMany({ select: { slug: true } });
  if (others.length > 0) {
    console.log(`Leaving ${others.map((tenant) => tenant.slug).join(", ")} alone`);
  }

  // One hash, computed once and shared. argon2id is deliberately slow — that
  // is its job — and hashing the same string forty times would make the seeder
  // take about forty times longer than it needs to for no benefit, since every
  // account has the same password anyway.
  const passwordHash = await argon2.hash(DEMO_PASSWORD, ARGON2_OPTIONS);

  // -------------------------------------------------------------------------
  // Tenant
  // -------------------------------------------------------------------------

  const { settings } = store.tenant;

  await prisma.tenant.create({
    data: {
      id: tenantId,
      name: store.tenant.name,
      slug: store.tenant.slug,
      productName: store.tenant.productName,
      logoUrl: store.tenant.logoUrl,
      markUrl: store.tenant.markUrl,
      brandColor: store.tenant.brandColor,
      weeklyGoalMinutes: settings.weeklyGoalMinutes,
      gamificationEnabled: settings.gamificationEnabled,
      leaderboardsEnabled: settings.leaderboardsEnabled,
      selfEnrolmentEnabled: settings.selfEnrolmentEnabled,
      certificateExpiryRemindersDays: settings.certificateExpiryRemindersDays,
    },
  });

  // -------------------------------------------------------------------------
  // The level ladder — global, not tenant-scoped
  // -------------------------------------------------------------------------

  // Upserted, not deleted and recreated: every organisation shares them, and
  // another one should never see the ladder missing while this runs.
  for (const level of SEED_LEVELS) {
    const values = { name: level.name, pointsRequired: level.pointsRequired };
    await prisma.level.upsert({
      where: { number: level.number },
      create: { number: level.number, ...values },
      update: values,
    });
  }

  // -------------------------------------------------------------------------
  // People
  // -------------------------------------------------------------------------

  await prisma.user.createMany({
    data: store.users.map((user) => ({
      id: user.id,
      tenantId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      // An invited person has not chosen a password yet, and giving them one
      // would mean an invite could be skipped by guessing the demo password.
      passwordHash: user.status === "INVITED" ? null : passwordHash,
      role: user.role,
      status: user.status,
      department: user.customFields.department,
      location: user.customFields.location,
      hireDate: toDateOrNull(user.customFields.hireDate),
      reduceMotion: user.preferences.reduceMotion,
      theme: user.preferences.theme,
      leaderboardOptIn: user.preferences.leaderboardOptIn,
      notifyCourseAssigned: user.preferences.notifications.courseAssigned,
      notifyDueSoon: user.preferences.notifications.dueSoon,
      notifyOverdue: user.preferences.notifications.overdue,
      notifySubmissionGraded: user.preferences.notifications.submissionGraded,
      notifyCertificateEarned: user.preferences.notifications.certificateEarned,
      notifyWeeklySummary: user.preferences.notifications.weeklySummary,
      lastActiveAt: toDateOrNull(user.lastActiveAt),
      createdAt: toDate(user.createdAt),
    })),
  });

  await prisma.group.createMany({
    data: store.groups.map((group) => ({
      id: group.id,
      tenantId,
      name: group.name,
      description: group.description,
      createdAt: toDate(group.createdAt),
    })),
  });

  await prisma.groupMember.createMany({
    data: store.groups.flatMap((group) =>
      group.memberIds.map((userId) => ({
        groupId: group.id,
        userId,
        tenantId,
        joinedAt: toDate(group.createdAt),
      })),
    ),
  });

  // -------------------------------------------------------------------------
  // Certificate templates — before courses and paths, which reference them
  // -------------------------------------------------------------------------

  await prisma.certificateTemplate.createMany({
    data: store.certificateTemplates.map((template) => ({
      id: template.id,
      tenantId,
      name: template.name,
      backgroundUrl: template.backgroundUrl,
      fields: template.fields,
      expiresAfterDays: template.expiresAfterDays,
    })),
  });

  // -------------------------------------------------------------------------
  // Courses and their outlines
  // -------------------------------------------------------------------------

  await prisma.course.createMany({
    data: store.courses.map((course) => ({
      id: course.id,
      tenantId,
      title: course.title,
      slug: course.slug,
      summary: course.summary,
      description: course.description,
      coverImageUrl: course.coverImageUrl,
      category: course.category,
      stage: course.stage,
      level: course.level,
      status: course.status,
      visibility: course.visibility,
      estimatedMinutes: course.estimatedMinutes,
      unitCount: course.unitCount,
      completionRule: course.completionRule,
      certificateTemplateId: course.certificateTemplateId,
      dueInDays: course.dueInDays,
      lessonsInOrder: course.lessonsInOrder,
      createdAt: toDate(course.createdAt),
      updatedAt: toDate(course.updatedAt),
    })),
  });

  await prisma.courseInstructor.createMany({
    data: store.courses.flatMap((course) =>
      course.instructorIds.map((userId) => ({ courseId: course.id, userId, tenantId })),
    ),
  });

  await prisma.coursePrerequisite.createMany({
    data: store.courses.flatMap((course) =>
      course.prerequisiteCourseIds.map((prerequisiteId) => ({
        courseId: course.id,
        prerequisiteId,
        tenantId,
      })),
    ),
  });

  await prisma.section.createMany({
    data: store.sections.map((section) => ({
      id: section.id,
      courseId: section.courseId,
      tenantId,
      title: section.title,
      order: section.order,
    })),
  });

  await prisma.unit.createMany({
    data: store.sections.flatMap((section) =>
      section.units.map((unit) => ({
        id: unit.id,
        sectionId: section.id,
        tenantId,
        title: unit.title,
        order: unit.order,
        type: unit.type,
        estimatedMinutes: unit.estimatedMinutes,
        content: unit.content,
        completionCriteria: unit.completionCriteria,
        // `isLocked` is deliberately not stored. It is derived from
        // prerequisites and the viewer's own progress, so it is different for
        // two people looking at the same unit — a column could only ever be
        // right for one of them.
      })),
    ),
  });

  // -------------------------------------------------------------------------
  // Assessment
  // -------------------------------------------------------------------------

  await prisma.quiz.createMany({
    data: store.quizzes.map((quiz) => ({
      id: quiz.id,
      unitId: quiz.unitId,
      tenantId,
      title: quiz.title,
      passMark: quiz.passMark,
      timeLimitSeconds: quiz.timeLimitSeconds,
      attemptsAllowed: quiz.attemptsAllowed,
      shuffleQuestions: quiz.shuffleQuestions,
      feedbackMode: quiz.feedbackMode,
    })),
  });

  await prisma.question.createMany({
    data: store.quizzes.flatMap((quiz) =>
      quiz.questions.map((question, index) => ({
        id: question.id,
        quizId: quiz.id,
        tenantId,
        order: index,
        type: question.type,
        prompt: question.prompt,
        explanation: question.explanation,
        points: question.points,
        body: questionBody(question),
      })),
    ),
  });

  await prisma.assignment.createMany({
    data: store.assignments.map((assignment) => ({
      id: assignment.id,
      unitId: assignment.unitId,
      tenantId,
      title: assignment.title,
      instructions: assignment.instructions,
      dueAt: toDateOrNull(assignment.dueAt),
      allowFiles: assignment.allowFiles,
      allowText: assignment.allowText,
      acceptedFileTypes: assignment.acceptedFileTypes,
      maxFileSizeBytes: assignment.maxFileSizeBytes,
    })),
  });

  await prisma.quizAttempt.createMany({
    data: store.quizAttempts.map((attempt) => ({
      id: attempt.id,
      quizId: attempt.quizId,
      userId: attempt.userId,
      tenantId,
      attemptNumber: attempt.attemptNumber,
      answers: attempt.answers,
      results: attempt.results,
      score: attempt.score,
      passed: attempt.passed,
      awaitingMarking: attempt.awaitingMarking,
      startedAt: toDate(attempt.startedAt),
      submittedAt: toDateOrNull(attempt.submittedAt),
    })),
  });

  await prisma.submission.createMany({
    data: store.submissions.map((submission) => ({
      id: submission.id,
      assignmentId: submission.assignmentId,
      userId: submission.userId,
      tenantId,
      text: submission.text,
      status: submission.status,
      grade: submission.grade,
      feedback: submission.feedback,
      gradedById: submission.gradedById,
      submittedAt: toDate(submission.submittedAt),
      gradedAt: toDateOrNull(submission.gradedAt),
    })),
  });

  await prisma.submissionFile.createMany({
    data: store.submissions.flatMap((submission) =>
      submission.files.map((file) => ({
        id: file.id,
        submissionId: submission.id,
        tenantId,
        fileName: file.fileName,
        sizeBytes: file.sizeBytes,
        url: file.url,
      })),
    ),
  });

  await prisma.submissionEvent.createMany({
    data: store.submissions.flatMap((submission) =>
      sortedHistory(submission).map((event) => ({
        id: event.id,
        submissionId: submission.id,
        tenantId,
        kind: event.kind,
        at: toDate(event.at),
        actorName: event.actorName,
        grade: event.grade,
        note: event.note,
      })),
    ),
  });

  // -------------------------------------------------------------------------
  // Paths — after courses, before the group rules that reference them
  // -------------------------------------------------------------------------

  await prisma.learningPath.createMany({
    data: store.paths.map((path) => ({
      id: path.id,
      tenantId,
      title: path.title,
      slug: path.slug,
      description: path.description,
      coverImageUrl: path.coverImageUrl,
      enforceOrder: path.enforceOrder,
      certificateTemplateId: path.certificateTemplateId,
      createdAt: toDate(path.createdAt),
    })),
  });

  await prisma.pathCourse.createMany({
    data: store.paths.flatMap((path) =>
      // Position in the contract's array is the step number, which becomes a
      // column here — array order is not something a database preserves.
      path.courseIds.map((courseId, order) => ({
        pathId: path.id,
        courseId,
        tenantId,
        order,
      })),
    ),
  });

  await prisma.groupAutoEnrollCourse.createMany({
    data: store.groups.flatMap((group) =>
      group.autoEnrollCourseIds.map((courseId) => ({
        groupId: group.id,
        courseId,
        tenantId,
      })),
    ),
  });

  await prisma.groupAutoEnrollPath.createMany({
    data: store.groups.flatMap((group) =>
      group.autoEnrollPathIds.map((pathId) => ({ groupId: group.id, pathId, tenantId })),
    ),
  });

  // -------------------------------------------------------------------------
  // Enrolment and progress
  // -------------------------------------------------------------------------

  await prisma.enrollment.createMany({
    data: store.enrollments.map((enrollment) => ({
      id: enrollment.id,
      tenantId,
      userId: enrollment.userId,
      courseId: enrollment.courseId,
      source: enrollment.source,
      status: enrollment.status,
      progressPercent: enrollment.progressPercent,
      minutesRemaining: enrollment.minutesRemaining,
      unitsRemaining: enrollment.unitsRemaining,
      dueAt: toDateOrNull(enrollment.dueAt),
      enrolledAt: toDate(enrollment.enrolledAt),
      completedAt: toDateOrNull(enrollment.completedAt),
      lastUnitId: enrollment.lastUnitId,
      lastPositionSeconds: enrollment.lastPositionSeconds,
    })),
  });

  await prisma.unitProgress.createMany({
    data: store.unitProgress.map((progress) => ({
      enrollmentId: progress.enrollmentId,
      unitId: progress.unitId,
      tenantId,
      status: progress.status,
      positionSeconds: progress.positionSeconds,
      blockPositions: progress.blockPositions,
      blockWatched: progress.blockWatched,
      completedAt: toDateOrNull(progress.completedAt),
    })),
  });

  // -------------------------------------------------------------------------
  // Certificates
  // -------------------------------------------------------------------------

  await prisma.certificate.createMany({
    data: store.certificates.map((certificate) => ({
      id: certificate.id,
      tenantId,
      userId: certificate.userId,
      courseId: certificate.courseId,
      pathId: certificate.pathId,
      templateId: certificate.templateId,
      title: certificate.title,
      learnerName: certificate.learnerName,
      verificationCode: certificate.verificationCode,
      issuedAt: toDate(certificate.issuedAt),
      expiresAt: toDateOrNull(certificate.expiresAt),
    })),
  });

  // -------------------------------------------------------------------------
  // Engagement
  // -------------------------------------------------------------------------

  await prisma.badge.createMany({
    data: store.badges.map((badge) => ({
      id: badge.id,
      tenantId,
      name: badge.name,
      description: badge.description,
      iconKey: badge.iconKey,
      criteria: badge.criteria,
    })),
  });

  await prisma.earnedBadge.createMany({
    data: store.earnedBadges.map((earned) => ({
      userId: earned.userId,
      badgeId: earned.badgeId,
      tenantId,
      earnedAt: toDate(earned.earnedAt),
    })),
  });

  await prisma.pointsEvent.createMany({
    data: store.pointsEvents.map((event) => ({
      id: event.id,
      userId: event.userId,
      tenantId,
      amount: event.amount,
      reason: event.reason,
      description: event.description,
      createdAt: toDate(event.createdAt),
    })),
  });

  await prisma.note.createMany({
    data: store.notes.map((note) => ({
      id: note.id,
      userId: note.userId,
      courseId: note.courseId,
      unitId: note.unitId,
      tenantId,
      positionSeconds: note.positionSeconds,
      body: note.body,
      createdAt: toDate(note.createdAt),
      updatedAt: toDate(note.updatedAt),
    })),
  });

  await prisma.notification.createMany({
    data: store.notifications.map((notification) => ({
      id: notification.id,
      userId: notification.userId,
      tenantId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      href: notification.href,
      readAt: toDateOrNull(notification.readAt),
      createdAt: toDate(notification.createdAt),
    })),
  });

  await prisma.activityEvent.createMany({
    data: store.activity.map((event) => ({
      id: event.id,
      tenantId,
      actorId: event.actor.id,
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      summary: event.summary,
      createdAt: toDate(event.createdAt),
    })),
  });

  /*
   * UserStreak is deliberately left empty.
   *
   * A streak is derived from when somebody actually learned, and the service
   * that derives it arrives with the rest of gamification. Seeding invented
   * streak rows now would mean the table disagreed with the calculation the
   * moment it existed, and a wrong number is worse than a missing one.
   */

  // -------------------------------------------------------------------------
  // The owner and the default certificate — last, because both point at rows
  // created above. The persona administrator owns Northwind.
  // -------------------------------------------------------------------------

  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      ownerId: store.personaUserIds.ADMIN,
      defaultCertificateTemplateId: store.certificateTemplates[0]?.id ?? null,
    },
  });

  const counts = {
    users: store.users.length,
    groups: store.groups.length,
    courses: store.courses.length,
    units: store.sections.reduce((sum, section) => sum + section.units.length, 0),
    quizzes: store.quizzes.length,
    enrollments: store.enrollments.length,
    certificates: store.certificates.length,
    notifications: store.notifications.length,
  };

  console.log("Seeded:", counts);
  console.log("");
  console.log("Sign in with any seeded email and the password:", DEMO_PASSWORD);
  console.log("");

  for (const [persona, userId] of Object.entries(store.personaUserIds)) {
    const user = store.users.find((candidate) => candidate.id === userId);
    console.log(`  ${persona.padEnd(13)} ${user?.email ?? "(missing)"}`);
  }

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
