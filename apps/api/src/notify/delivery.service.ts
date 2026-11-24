import { Inject, Injectable, Logger } from "@nestjs/common";
import { type EmailKind, type EmailStatus, type Prisma } from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { JobQueue } from "../jobs/job-queue.js";
import { renderEmail } from "../mail/render.js";
import {
  MAIL_TRANSPORT,
  MailTransportError,
  type MailTransport,
  type OutgoingEmail,
} from "../mail/transport.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { appUrlFor, dateFormatFor } from "./links.js";
import { buildMessage, type MessageContext } from "./message-source.js";

export type RecordInput = {
  userId: string;
  kind: EmailKind;
  /** Unique per tenant. A second record with the same key is ignored. */
  dedupeKey: string;
  subjectId: string;
  /**
   * Whether to send it. False when the person has this kind switched off —
   * the row is still written, as SKIPPED, because it is also what stops a
   * reminder being offered again tomorrow.
   */
  wanted: boolean;
};

/**
 * Recording an email, and later sending it.
 *
 * `record` runs in the caller's transaction, next to whatever happened: the
 * row and its job commit together or not at all. `deliver` runs in the job,
 * later, in its own transactions. See docs/DECISIONS.md 181.
 */
@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly jobs: JobQueue,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Write the row, and queue the email if it is wanted.
   *
   * Returns the new delivery's id, or null if one with this dedupe key
   * already exists — which for a reminder means "already chased this week",
   * and the caller should not create the in-app notification either.
   */
  async record(tx: Prisma.TransactionClient, input: RecordInput): Promise<string | null> {
    const tenantId = this.context.tenantId();

    const [created] = await tx.emailDelivery.createManyAndReturn({
      data: [
        {
          tenantId,
          userId: input.userId,
          kind: input.kind,
          dedupeKey: input.dedupeKey,
          subjectId: input.subjectId,
          status: input.wanted ? "QUEUED" : "SKIPPED",
          lastError: input.wanted
            ? null
            : "The person has this kind of email switched off.",
        },
      ],
      skipDuplicates: true,
      select: { id: true },
    });

    if (!created) return null;

    if (input.wanted) {
      await this.jobs.enqueueDelivery(tx, { tenantId, deliveryId: created.id });
    }

    return created.id;
  }

  /**
   * Send one delivery. Runs inside its tenant's context.
   *
   * Two transactions around the send, deliberately not one: the network call
   * to Graph can take seconds, and holding a database transaction open across
   * it would hold a connection and any row locks with it. The first prepares
   * — reads, decides, mints a token if the kind has one, counts the attempt —
   * and the second records the outcome.
   *
   * Throws on a failure worth retrying, so the queue retries it. Returns the
   * final status otherwise.
   */
  async deliver(
    deliveryId: string,
    options: { lastAttempt?: boolean } = {},
  ): Promise<EmailStatus> {
    const now = new Date();
    const tenant = this.context.tenant();

    const prepared = await this.prisma.transaction(async (tx) => {
      const delivery = await tx.emailDelivery.findUnique({
        where: { id: deliveryId },
        select: {
          kind: true,
          subjectId: true,
          status: true,
          userId: true,
          user: { select: { email: true, firstName: true, status: true } },
        },
      });

      // Sent, failed or skipped already: a duplicate job, or a sweep that
      // raced the worker. Nothing to do either way.
      if (delivery?.status !== "QUEUED") {
        return { send: false as const, status: delivery?.status ?? ("SKIPPED" as const) };
      }

      if (delivery.user.status === "DEACTIVATED") {
        await tx.emailDelivery.update({
          where: { id: deliveryId },
          data: { status: "SKIPPED", lastError: "The person was deactivated." },
        });
        return { send: false as const, status: "SKIPPED" as const };
      }

      const settings = await tx.tenant.findUniqueOrThrow({
        where: { id: tenant.id },
        select: {
          name: true,
          productName: true,
          brandColor: true,
          weeklyGoalMinutes: true,
          timeZone: true,
          replyToEmail: true,
          supportEmail: true,
        },
      });

      const productName = settings.productName ?? settings.name;
      const ctx: MessageContext = {
        productName,
        organisationName: settings.name,
        appUrl: appUrlFor(this.env, tenant.slug),
        // In the organisation's own time zone: a due date is a day in Texas,
        // not in wherever the server happens to be.
        date: dateFormatFor(settings.timeZone),
        now,
        weeklyGoalMinutes: settings.weeklyGoalMinutes,
      };

      const built = await buildMessage(
        tx,
        delivery.kind,
        delivery.subjectId,
        delivery.userId,
        ctx,
      );

      if ("skip" in built) {
        await tx.emailDelivery.update({
          where: { id: deliveryId },
          data: { status: "SKIPPED", lastError: built.skip },
        });
        return { send: false as const, status: "SKIPPED" as const };
      }

      await tx.emailDelivery.update({
        where: { id: deliveryId },
        data: { attempts: { increment: 1 } },
      });

      const rendered = renderEmail(
        built.message,
        { productName, brandColor: settings.brandColor, appUrl: ctx.appUrl },
        // An invited person's name is the placeholder until they accept.
        delivery.user.status === "INVITED" ? null : delivery.user.firstName,
      );

      const email: OutgoingEmail = {
        to: { address: delivery.user.email, name: null },
        // Shown by Mailpit only. Graph sends under the mailbox's own display
        // name whatever a message asks for (DECISIONS 222).
        fromName: productName,
        // Replies reach a person: the reply-to address, or else whoever the
        // organisation named for help.
        replyTo: settings.replyToEmail ?? settings.supportEmail,
        ...rendered,
      };
      return { send: true as const, email };
    });

    if (!prepared.send) return prepared.status;

    try {
      await this.transport.send(prepared.email);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const permanent = error instanceof MailTransportError && error.permanent;
      const giveUp = permanent || options.lastAttempt === true;

      await this.prisma.transaction((tx) =>
        tx.emailDelivery.update({
          where: { id: deliveryId },
          data: {
            lastError: message.slice(0, 1000),
            ...(giveUp ? { status: "FAILED" } : {}),
          },
        }),
      );

      if (giveUp) {
        this.logger.error(`Email ${deliveryId} failed for good: ${message}`);
        return "FAILED";
      }

      throw error;
    }

    await this.prisma.transaction((tx) =>
      tx.emailDelivery.update({
        where: { id: deliveryId },
        data: { status: "SENT", sentAt: new Date(), lastError: null },
      }),
    );

    return "SENT";
  }

  /**
   * Send everything still queued for this tenant, now, in this process.
   *
   * What the tests use in place of the queue, and how the daily sweep finds
   * deliveries whose job was lost. A failure is recorded on the row and the
   * rest carry on, rather than one bad address stopping the batch.
   */
  async deliverQueued(options: { olderThan?: Date } = {}): Promise<number> {
    const queued = await this.prisma.scoped.emailDelivery.findMany({
      where: {
        status: "QUEUED",
        ...(options.olderThan ? { createdAt: { lt: options.olderThan } } : {}),
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });

    for (const { id } of queued) {
      try {
        await this.deliver(id);
      } catch (error) {
        this.logger.warn(`Email ${id} will be retried: ${String(error)}`);
      }
    }

    return queued.length;
  }

  /**
   * Put stragglers back on the queue.
   *
   * A delivery is queued in the transaction that creates it, so a lost job
   * means the queue itself lost it — a restore, a manual purge. Cheap to
   * check once a day; the singleton key makes re-queueing one that is in fact
   * still queued a no-op.
   */
  async requeueStragglers(olderThan: Date): Promise<number> {
    const tenantId = this.context.tenantId();
    const stale = await this.prisma.scoped.emailDelivery.findMany({
      where: { status: "QUEUED", createdAt: { lt: olderThan } },
      select: { id: true },
    });

    for (const { id } of stale) {
      await this.jobs.requeueDelivery({ tenantId, deliveryId: id });
    }

    return stale.length;
  }
}
