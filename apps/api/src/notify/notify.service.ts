import { Inject, Injectable } from "@nestjs/common";
import { type EmailKind, type NotificationType, type Prisma } from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { RequestContext } from "../tenancy/request-context.js";
import { DeliveryService } from "./delivery.service.js";
import { appUrlFor, dateFormatFor } from "./links.js";
import { buildMessage } from "./message-source.js";

/** Which preference column governs which email. */
type PreferenceKey =
  | "notifyCourseAssigned"
  | "notifyDueSoon"
  | "notifyOverdue"
  | "notifySubmissionGraded"
  | "notifyCertificateEarned";

/**
 * Telling somebody something happened.
 *
 * Every method runs in the caller's transaction, next to the event. Two
 * things come out of each: an in-app notification, always — the settings
 * screen promises "in-app notifications always arrive" — and an email, if the
 * person has that kind switched on and has an account to sign in to.
 *
 * Until M18 the API created no notifications at all. The bell showed what the
 * seed put there and nothing that ever happened (DECISIONS 184).
 */
@Injectable()
export class NotifyService {
  constructor(
    private readonly deliveries: DeliveryService,
    private readonly context: RequestContext,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Enrolled by somebody else: the wizard, a group, a path. Not self-enrolment. */
  async courseAssigned(tx: Prisma.TransactionClient, enrollmentIds: readonly string[]) {
    if (enrollmentIds.length === 0) return;

    const enrollments = await tx.enrollment.findMany({
      where: { id: { in: [...enrollmentIds] } },
      select: { id: true, userId: true },
    });

    for (const enrollment of enrollments) {
      await this.notify(tx, {
        userId: enrollment.userId,
        type: "COURSE_ASSIGNED",
        kind: "COURSE_ASSIGNED",
        preference: "notifyCourseAssigned",
        dedupeKey: `course-assigned:${enrollment.id}`,
        subjectId: enrollment.id,
      });
    }
  }

  /** An assignment marked or sent back. */
  async submissionMarked(
    tx: Prisma.TransactionClient,
    submission: { id: string; userId: string },
  ) {
    await this.notify(tx, {
      userId: submission.userId,
      type: "SUBMISSION_GRADED",
      kind: "SUBMISSION_GRADED",
      preference: "notifySubmissionGraded",
      // Per marking, not per submission: a piece of work sent back and then
      // marked is two things worth hearing about.
      dedupeKey: `submission-marked:${submission.id}:${String(Date.now())}`,
      subjectId: `submission:${submission.id}`,
    });
  }

  /** The last written answer in a quiz attempt has been read. */
  async attemptMarked(
    tx: Prisma.TransactionClient,
    attempt: { id: string; userId: string },
  ) {
    await this.notify(tx, {
      userId: attempt.userId,
      type: "SUBMISSION_GRADED",
      kind: "SUBMISSION_GRADED",
      preference: "notifySubmissionGraded",
      dedupeKey: `attempt-marked:${attempt.id}`,
      subjectId: `attempt:${attempt.id}`,
    });
  }

  async certificateEarned(
    tx: Prisma.TransactionClient,
    certificate: { id: string; userId: string },
  ) {
    await this.notify(tx, {
      userId: certificate.userId,
      type: "CERTIFICATE_EARNED",
      kind: "CERTIFICATE_EARNED",
      preference: "notifyCertificateEarned",
      dedupeKey: `certificate-earned:${certificate.id}`,
      subjectId: certificate.id,
    });
  }

  /**
   * An invitation. Email only — the person cannot sign in to see a bell yet —
   * and not subject to preferences, which they have not had a chance to set.
   */
  async invitation(tx: Prisma.TransactionClient, invite: { id: string; userId: string }) {
    await this.deliveries.record(tx, {
      userId: invite.userId,
      kind: "INVITATION",
      dedupeKey: `invitation:${invite.id}`,
      subjectId: invite.id,
      wanted: true,
    });
  }

  /** A password reset somebody asked for. Email only, always. */
  async passwordReset(
    tx: Prisma.TransactionClient,
    reset: { id: string; userId: string },
  ) {
    await this.deliveries.record(tx, {
      userId: reset.userId,
      kind: "PASSWORD_RESET",
      dedupeKey: `password-reset:${reset.id}`,
      subjectId: reset.id,
      wanted: true,
    });
  }

  /**
   * The in-app notification and the email for one event.
   *
   * The delivery row is written first, because its dedupe key is what says
   * whether this has already been said; only a new one gets a notification.
   * The in-app copy is built from the same message the email will be, so the
   * bell and the inbox never disagree about what happened.
   */
  async notify(
    tx: Prisma.TransactionClient,
    input: {
      userId: string;
      type: NotificationType;
      kind: EmailKind;
      preference: PreferenceKey;
      dedupeKey: string;
      subjectId: string;
    },
  ): Promise<boolean> {
    const tenant = this.context.tenant();

    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: {
        status: true,
        notifyCourseAssigned: true,
        notifyDueSoon: true,
        notifyOverdue: true,
        notifySubmissionGraded: true,
        notifyCertificateEarned: true,
      },
    });
    if (!user || user.status === "DEACTIVATED") return false;

    const settings = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.id },
      select: { name: true, productName: true, weeklyGoalMinutes: true },
    });

    const built = await buildMessage(tx, input.kind, input.subjectId, input.userId, {
      productName: settings.productName ?? settings.name,
      organisationName: settings.name,
      appUrl: appUrlFor(this.env, tenant.slug),
      date: dateFormatFor(this.env.JOBS_TIMEZONE),
      now: new Date(),
      weeklyGoalMinutes: settings.weeklyGoalMinutes,
    });
    if ("skip" in built) return false;

    const recorded = await this.deliveries.record(tx, {
      userId: input.userId,
      kind: input.kind,
      dedupeKey: input.dedupeKey,
      subjectId: input.subjectId,
      // Somebody invited but not yet signed up has nowhere to click through
      // to; they will see the bell when they arrive.
      wanted: user.status === "ACTIVE" && user[input.preference],
    });
    if (!recorded) return false;

    await tx.notification.create({
      data: {
        tenantId: tenant.id,
        userId: input.userId,
        type: input.type,
        title: built.message.title,
        body: built.message.lines[0] ?? "",
        href: built.message.action?.href ?? "/notifications",
      },
    });

    return true;
  }
}
