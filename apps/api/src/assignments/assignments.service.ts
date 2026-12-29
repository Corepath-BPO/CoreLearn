import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  GradingQueueItemSchema,
  type GradingQueueItem,
  type Assignment,
  type GradeSubmissionRequest,
  type GradingQueueParams,
  type Paginated,
  type Submission,
  type SubmitAssignmentRequest,
} from "@corelearn/contracts";

import { assertTeaches, coursesFor } from "../auth/teaching.js";
import { notAllowed, notFound } from "../common/api-error.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { FilesService } from "../files/files.service.js";
import { PointsService } from "../gamification/points.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertMayOpenLesson, assertMayReadBrief } from "../progress/lesson-locks.js";
import { EnrollmentRollup } from "../progress/rollup.service.js";
import { logActivity } from "../reports/activity-log.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  ASSIGNMENT_SELECT,
  SUBMISSION_SELECT,
  toAssignment,
  toSubmission,
} from "./assignment.mappers.js";

/**
 * Handing work in, and marking it.
 *
 * A submission is a conversation rather than a row: it can be sent back, and
 * the learner needs to see what was said last time. `Submission.feedback` only
 * ever holds the most recent note, so every state change appends to
 * `history`, which is what the timeline renders.
 */
@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly rollup: EnrollmentRollup,
    private readonly points: PointsService,
    private readonly notify: NotifyService,
    private readonly files: FilesService,
  ) {}

  async get(assignmentId: string): Promise<Assignment> {
    const session = this.context.requireSession();
    const row = await this.prisma.scoped.assignment.findUnique({
      where: { id: assignmentId },
      select: ASSIGNMENT_SELECT,
    });

    if (!row) throw notFound("That assignment");
    // The brief is the lesson: for people on the course once it has opened, and
    // for whoever writes it or marks against it, even if they are on the course
    // too and it is locked for them. DECISIONS 267, 319, 321.
    await this.prisma.transaction((tx) => assertMayReadBrief(tx, session, row.unitId));
    return toAssignment(row);
  }

  /**
   * Null is a normal state: it is how the screen knows to show the form.
   *
   * An assignment that does not exist is a different answer, though, and the
   * existence check is what keeps the two apart. Without it a typo in a URL
   * looks exactly like "you have not sent anything in yet" — and the screen
   * cheerfully offers a form that will 404 when it is used.
   */
  async mySubmission(assignmentId: string): Promise<Submission | null> {
    const session = this.context.requireSession();

    const assignment = await this.prisma.scoped.assignment.findUnique({
      where: { id: assignmentId },
      select: { id: true },
    });

    if (!assignment) throw notFound("That assignment");

    const row = await this.prisma.scoped.submission.findUnique({
      where: { assignmentId_userId: { assignmentId, userId: session.userId } },
      select: SUBMISSION_SELECT,
    });

    return row === null ? null : toSubmission(row);
  }

  async submit(input: SubmitAssignmentRequest): Promise<Submission> {
    const session = this.context.requireSession();
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const assignment = await tx.assignment.findUnique({
        where: { id: input.assignmentId },
        select: {
          id: true,
          allowFiles: true,
          allowText: true,
          acceptedFileTypes: true,
          maxFileSizeBytes: true,
          unit: {
            select: {
              id: true,
              title: true,
              completionCriteria: true,
              section: { select: { courseId: true } },
            },
          },
        },
      });

      if (!assignment) throw notFound("That assignment");
      await assertMayOpenLesson(tx, session, assignment.unit.id);

      const text = input.text?.trim() ?? "";
      const hasText = text.length > 0;
      const hasFiles = input.fileIds.length > 0;

      if (!hasText && !hasFiles) {
        throw notAllowed("Write something or attach a file before sending this in.");
      }

      // The author decided what this assignment accepts. Sending the other
      // kind is not a validation error about a field — it is about the shape
      // of the task.
      if (hasFiles && !assignment.allowFiles) {
        throw notAllowed("This assignment is written work — it does not take files.");
      }

      if (hasText && !assignment.allowText) {
        throw notAllowed("This assignment takes a file rather than typed work.");
      }

      // Before anything is written: a file that is the wrong kind, too big or
      // somebody else's stops the hand-in rather than half of it.
      const files = await this.files.submissionFiles(
        tx,
        input.fileIds,
        session.userId,
        assignment,
      );

      const me = await tx.user.findUniqueOrThrow({
        where: { id: session.userId },
        select: { firstName: true, lastName: true },
      });

      const actorName = `${me.firstName} ${me.lastName}`;

      const existing = await tx.submission.findUnique({
        where: {
          assignmentId_userId: {
            assignmentId: input.assignmentId,
            userId: session.userId,
          },
        },
        select: { id: true, status: true },
      });

      /*
       * Re-sending after a revision was asked for updates the submission and
       * appends another SUBMITTED event, rather than creating a second row.
       * The conversation is one thread; the history is what makes it legible.
       */
      if (existing?.status === "GRADED") {
        throw notAllowed(
          "This has already been marked. Ask your instructor to reopen it if you need to change it.",
        );
      }

      const submission = await tx.submission.upsert({
        where: {
          assignmentId_userId: {
            assignmentId: input.assignmentId,
            userId: session.userId,
          },
        },
        create: {
          assignmentId: input.assignmentId,
          userId: session.userId,
          tenantId: session.tenantId,
          text: hasText ? text : null,
          status: "SUBMITTED",
          grade: null,
          feedback: null,
          gradedById: null,
          submittedAt: now,
          gradedAt: null,
        },
        update: {
          text: hasText ? text : null,
          status: "SUBMITTED",
          submittedAt: now,
          // Cleared: a grade and feedback describe the version that was
          // marked, and this is a different version.
          grade: null,
          feedback: null,
          gradedById: null,
          gradedAt: null,
        },
        select: { id: true },
      });

      await tx.submissionFile.deleteMany({ where: { submissionId: submission.id } });

      if (hasFiles) {
        await tx.submissionFile.createMany({
          data: files.map((file) => ({
            submissionId: submission.id,
            tenantId: session.tenantId,
            ...file,
          })),
        });
      }

      await tx.submissionEvent.create({
        data: {
          submissionId: submission.id,
          tenantId: session.tenantId,
          kind: "SUBMITTED",
          at: now,
          actorName,
          grade: null,
          note: null,
        },
      });

      await logActivity(tx, {
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "SUBMISSION_RECEIVED",
        targetType: "COURSE",
        targetId: assignment.unit.section.courseId,
        summary: `handed in ${assignment.unit.title}`,
      });

      await this.completeUnitIfSubmitting(tx, {
        unit: assignment.unit,
        userId: session.userId,
        tenantId: session.tenantId,
        now,
      });

      return this.load(tx, submission.id);
    });
  }

  /** What a marker works through. */
  async gradingQueue(
    params: GradingQueueParams = {},
  ): Promise<Paginated<GradingQueueItem>> {
    const page = decodeCursor(params.cursor, params.limit);

    const where: Prisma.SubmissionWhereInput = {
      // Unmarked first by default, which is what a queue means.
      status: params.status ?? "SUBMITTED",
      ...(params.courseId
        ? { assignment: { unit: { section: { courseId: params.courseId } } } }
        : {}),
      // An instructor marks their own courses' work. DECISIONS 216.
      AND: [
        {
          assignment: {
            unit: { section: { course: coursesFor(this.context.teacherId()) } },
          },
        },
      ],
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.submission.findMany({
        where,
        select: {
          ...SUBMISSION_SELECT,
          // What it was for, so the queue can say. DECISIONS 244.
          assignment: {
            select: {
              title: true,
              unit: {
                select: {
                  section: { select: { course: { select: { id: true, title: true } } } },
                },
              },
            },
          },
        },
        orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.submission.count({ where }),
    ]);

    return paginate(
      rows.map((row) =>
        GradingQueueItemSchema.parse({
          ...toSubmission(row),
          assignmentTitle: row.assignment.title,
          courseId: row.assignment.unit.section.course.id,
          courseTitle: row.assignment.unit.section.course.title,
        }),
      ),
      total,
      page,
    );
  }

  async grade(input: GradeSubmissionRequest): Promise<Submission> {
    const session = this.context.requireSession();
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const submission = await tx.submission.findUnique({
        where: { id: input.submissionId },
        select: {
          id: true,
          userId: true,
          status: true,
          assignment: {
            select: {
              title: true,
              unit: {
                select: {
                  id: true,
                  completionCriteria: true,
                  section: { select: { courseId: true } },
                },
              },
            },
          },
        },
      });

      if (!submission) throw notFound("That submission");
      await assertTeaches(
        tx,
        this.context.teacherId(),
        submission.assignment.unit.section.courseId,
      );

      const marker = await tx.user.findUniqueOrThrow({
        where: { id: session.userId },
        select: { firstName: true, lastName: true },
      });

      /*
       * Asking for a revision is not a grade, it is a returned piece of work.
       * The number is still recorded — the learner is entitled to know where
       * they stood — but the status says the conversation is still open.
       */
      const status = input.requestRevision ? "NEEDS_REVISION" : "GRADED";

      await tx.submission.update({
        where: { id: submission.id },
        data: {
          status,
          grade: input.grade,
          feedback: input.feedback,
          gradedById: session.userId,
          gradedAt: now,
        },
      });

      await tx.submissionEvent.create({
        data: {
          submissionId: submission.id,
          tenantId: session.tenantId,
          kind: input.requestRevision ? "RETURNED" : "GRADED",
          at: now,
          actorName: `${marker.firstName} ${marker.lastName}`,
          grade: input.grade,
          note: input.feedback,
        },
      });

      // Points for having work marked, once — not again each time a revision
      // comes back round.
      if (status === "GRADED" && submission.status !== "GRADED") {
        await this.points.award(tx, {
          userId: submission.userId,
          tenantId: session.tenantId,
          reason: "ASSIGNMENT_GRADED",
          description: `Work marked on ${submission.assignment.title}`,
        });
      }

      await this.notify.submissionMarked(tx, {
        id: submission.id,
        userId: submission.userId,
      });

      return this.load(tx, submission.id);
    });
  }

  /**
   * Handing work in is what completes a unit whose rule is SUBMITTED.
   *
   * Done here rather than leaving the client to call /progress afterwards,
   * for the same reason passing a quiz completes its unit: that would be a
   * second request, and second requests get lost.
   */
  private async completeUnitIfSubmitting(
    tx: Prisma.TransactionClient,
    input: {
      unit: { id: string; completionCriteria: unknown; section: { courseId: string } };
      userId: string;
      tenantId: string;
      now: Date;
    },
  ): Promise<void> {
    const criteria = input.unit.completionCriteria as { kind?: string } | null;
    if (criteria?.kind !== "SUBMITTED") return;

    const enrollment = await tx.enrollment.findUnique({
      where: {
        userId_courseId: { userId: input.userId, courseId: input.unit.section.courseId },
      },
      select: { id: true },
    });

    if (!enrollment) return;

    await tx.unitProgress.upsert({
      where: {
        enrollmentId_unitId: { enrollmentId: enrollment.id, unitId: input.unit.id },
      },
      create: {
        enrollmentId: enrollment.id,
        unitId: input.unit.id,
        tenantId: input.tenantId,
        status: "COMPLETED",
        positionSeconds: 0,
        completedAt: input.now,
      },
      update: { status: "COMPLETED", completedAt: input.now },
    });

    await this.rollup.recompute(tx, enrollment.id, input.now);
  }

  private async load(
    tx: Prisma.TransactionClient,
    submissionId: string,
  ): Promise<Submission> {
    const row = await tx.submission.findUniqueOrThrow({
      where: { id: submissionId },
      select: SUBMISSION_SELECT,
    });

    return toSubmission(row);
  }
}
