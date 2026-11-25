import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  STAFF_ROLE_LABEL,
  StaffAuditEventSchema,
  StaffMemberSchema,
  type StaffAuditEvent,
  type StaffMember,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { iso, isoOrNull } from "../common/mappers.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { renderEmail, type Message } from "../mail/render.js";
import { MAIL_TRANSPORT, type MailTransport } from "../mail/transport.js";
import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";
import { consoleUrl } from "./console-host.js";
import { type StaffContext } from "./console.decorators.js";

/** Who an audit entry is by: the signed-in member of staff, as much as is known. */
export type AuditActor = Pick<StaffContext, "staffId" | "email"> &
  Partial<Pick<StaffContext, "roleName" | "ip" | "userAgent">>;

/**
 * The record of what staff did. Called inside the console transaction that
 * does the thing, so there is no change without its line and no line without
 * its change.
 *
 * Each line keeps the role its author held and where the request came from,
 * as they were then: somebody's role changes, and "who could do that at the
 * time" is what the record is asked afterwards (DECISIONS 261).
 *
 * `actor` is null for exactly one case: the command that creates the first
 * member of staff, which nobody is signed in to run.
 */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  actor: AuditActor | null,
  event: { action: string; targetType: string; targetId: string | null; summary: string },
): Promise<void> {
  await tx.staffAuditEvent.create({
    data: {
      staffId: actor?.staffId ?? null,
      staffEmail: actor?.email ?? "command line",
      staffRole: actor?.roleName ?? null,
      ip: actor?.ip ?? null,
      userAgent: actor?.userAgent ?? null,
      ...event,
    },
  });
}

export const STAFF_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  customRoleId: true,
  customRole: { select: { name: true } },
  status: true,
  totpEnabledAt: true,
  lastActiveAt: true,
  createdAt: true,
} as const;

type StaffRow = Prisma.StaffGetPayload<{ select: typeof STAFF_SELECT }>;

export function toStaffMember(row: StaffRow): StaffMember {
  return StaffMemberSchema.parse({
    id: row.id,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    role: row.role,
    roleName: row.customRole?.name ?? STAFF_ROLE_LABEL[row.role],
    customRoleId: row.customRoleId,
    status: row.status,
    twoFactor: row.totpEnabledAt !== null,
    lastActiveAt: isoOrNull(row.lastActiveAt),
    createdAt: iso(row.createdAt),
  });
}

export const AUDIT_SELECT = {
  id: true,
  staffEmail: true,
  action: true,
  targetType: true,
  targetId: true,
  summary: true,
  staffRole: true,
  ip: true,
  userAgent: true,
  createdAt: true,
} as const;

export function toAuditEvent(
  row: Prisma.StaffAuditEventGetPayload<{ select: typeof AUDIT_SELECT }>,
): StaffAuditEvent {
  return StaffAuditEventSchema.parse({ ...row, createdAt: iso(row.createdAt) });
}

/**
 * Email from CoreLearn itself rather than from an organisation: to staff, and
 * to somebody whose sign-up has been decided.
 *
 * Sent now, not queued. The outbox belongs to an organisation and these
 * belong to none; and the person pressing the button is better told at once
 * that an email did not go than left to wonder.
 */
@Injectable()
export class ConsoleMailer {
  private readonly logger = new Logger(ConsoleMailer.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {}

  /** True if the transport took it. Never throws: the caller decides what a failure means. */
  async send(
    to: { address: string; firstName: string; lastName: string },
    message: Message,
    appUrl: string = consoleUrl(this.env),
  ): Promise<boolean> {
    try {
      await this.transport.send({
        to: {
          address: to.address,
          name: `${to.firstName} ${to.lastName}`.trim() || null,
        },
        fromName: "CoreLearn",
        replyTo: null,
        ...renderEmail(
          message,
          {
            productName: "CoreLearn",
            brandColor: ORGANISATION_DEFAULTS.brandColor,
            appUrl,
          },
          to.firstName || null,
        ),
      });
      return true;
    } catch (error) {
      this.logger.error(`Console email to ${to.address} failed: ${String(error)}`);
      return false;
    }
  }
}
