import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type Request, type Response } from "express";
import {
  STAFF_ROLE_LABEL,
  StaffDetailSchema,
  StaffTokenPreviewSchema,
  resolveStaffPermissions,
  type ConsoleAuthStep,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type InviteStaffRequest,
  type StaffDetail,
  type StaffMember,
  type StaffRole,
  type StaffSetPasswordRequest,
  type StaffTokenPreview,
  type UpdateStaffRequest,
} from "@corelearn/contracts";
import { hashPassword, needsRehash, Prisma, verifyPassword } from "@corelearn/database";

import { DUMMY_HASH } from "../auth/auth.service.js";
import {
  ApiException,
  conflict,
  notAllowed,
  notFound,
  unauthenticated,
  validationFailed,
} from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { staffInvitation, staffPasswordReset } from "../mail/messages.js";
import { dateFormatFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { consoleUrl } from "./console-host.js";
import {
  AUDIT_SELECT,
  ConsoleMailer,
  STAFF_SELECT,
  recordAudit,
  toAuditEvent,
  toStaffMember,
  type AuditActor,
} from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import { StaffSecurityService } from "./staff-security.service.js";
import { StaffSessionService } from "./staff-session.service.js";

const HOUR_MS = 3_600_000;
const INVITE_VALID_MS = 7 * 24 * HOUR_MS;
const RESET_VALID_MS = HOUR_MS;
const ACTIVITY_SHOWN = 12;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** A role as it is chosen for somebody: built in, or CUSTOM and which. */
type RoleChoice = { role: StaffRole; customRoleId: string | null };

/**
 * CoreLearn's own staff: the password step of signing in, the link that sets
 * a password, and who is on the staff at all.
 *
 * The same rules as an organisation's sign-in, for the same reasons — a wrong
 * address and a wrong password are one answer taking one length of time, and
 * asking for a reset says nothing about whether the address is known. What a
 * right password earns is only a pending session: StaffSecurityService has
 * the second step (DECISIONS 260).
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: StaffSessionService,
    private readonly security: StaffSecurityService,
    private readonly mailer: ConsoleMailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async signIn(
    input: ConsoleSignInRequest,
    request: Request,
    response: Response,
  ): Promise<ConsoleAuthStep> {
    const staff = await this.prisma.console((tx) =>
      tx.staff.findUnique({
        where: { email: input.email.toLowerCase() },
        select: {
          id: true,
          email: true,
          status: true,
          passwordHash: true,
          totpEnabledAt: true,
          role: true,
          customRole: { select: { name: true } },
        },
      }),
    );

    // Against a dummy when there is nobody, or nobody with a password yet, so
    // all three kinds of no take as long as each other.
    const correct = await verifyPassword(
      staff?.passwordHash ?? DUMMY_HASH,
      input.password,
    );
    if (!staff?.passwordHash || !correct || staff.status !== "ACTIVE") {
      // Written down for an account that exists, so its owner can see somebody
      // tried. An address nobody has is not recorded: the log would fill with
      // whatever a scanner typed.
      if (staff?.status === "ACTIVE") {
        await this.prisma.console((tx) =>
          recordAudit(tx, actorFrom(staff, request), {
            action: "auth.wrong-password",
            targetType: "staff",
            targetId: staff.id,
            summary: "Wrong password",
          }),
        );
      }
      throw unauthenticated();
    }

    if (needsRehash(staff.passwordHash)) {
      const upgraded = await hashPassword(input.password);
      await this.prisma.console((tx) =>
        tx.staff.update({ where: { id: staff.id }, data: { passwordHash: upgraded } }),
      );
    }

    await this.sessions.issue(response, request, staff.id);
    return { state: staff.totpEnabledAt === null ? "SETUP_REQUIRED" : "CODE_REQUIRED" };
  }

  async sessionFor(staffId: string): Promise<ConsoleSession> {
    const row = await this.prisma.console((tx) =>
      tx.staff.findUniqueOrThrow({
        where: { id: staffId },
        select: {
          ...STAFF_SELECT,
          customRole: { select: { name: true, permissions: true } },
        },
      }),
    );
    return {
      staff: toStaffMember(row),
      permissions: resolveStaffPermissions(row.role, row.customRole?.permissions),
    };
  }

  /** Who a set-password link is for, or a 404 that does not say why. */
  async tokenPreview(token: string): Promise<StaffTokenPreview> {
    const found = await this.prisma.console((tx) =>
      tx.staffToken.findUnique({
        where: { tokenHash: sha256(token) },
        select: {
          usedAt: true,
          expiresAt: true,
          staff: {
            select: { email: true, firstName: true, lastName: true, status: true },
          },
        },
      }),
    );

    if (!found) throw linkGone();
    if (
      found.usedAt !== null ||
      found.expiresAt <= new Date() ||
      found.staff.status === "DEACTIVATED"
    ) {
      throw linkGone();
    }

    return StaffTokenPreviewSchema.parse({
      email: found.staff.email,
      firstName: found.staff.firstName,
      lastName: found.staff.lastName,
      invitation: found.staff.status === "INVITED",
    });
  }

  /**
   * Chooses a password with the link, and takes the person on to the second
   * step: setting two-factor up, the first time, or a code from their app.
   *
   * A reset link does not get round two-factor — it proves the email, which
   * is one factor. Every other session of theirs ends: the point of a new
   * password is that whatever was opened with the old one stops working.
   */
  async setPassword(
    input: StaffSetPasswordRequest,
    request: Request,
    response: Response,
  ): Promise<ConsoleAuthStep> {
    const passwordHash = await hashPassword(input.password);
    const now = new Date();

    const staff = await this.prisma.console(async (tx) => {
      // Claimed in one statement, so two people with the same link cannot
      // both use it.
      const claimed = await tx.staffToken.updateManyAndReturn({
        where: { tokenHash: sha256(input.token), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
        select: { staffId: true },
      });
      const token = claimed[0];
      if (!token) throw linkGone();

      const found = await tx.staff.findUniqueOrThrow({
        where: { id: token.staffId },
        select: {
          id: true,
          email: true,
          status: true,
          totpEnabledAt: true,
          role: true,
          customRole: { select: { name: true } },
        },
      });
      if (found.status === "DEACTIVATED") throw linkGone();

      await tx.staff.update({
        where: { id: found.id },
        data: { passwordHash, passwordChangedAt: now, status: "ACTIVE" },
      });
      await this.sessions.revokeAll(tx, found.id);
      // And every other link of theirs: one was enough.
      await tx.staffToken.updateMany({
        where: { staffId: found.id, usedAt: null },
        data: { usedAt: now },
      });
      await recordAudit(tx, actorFrom(found, request), {
        action: "security.password-set",
        targetType: "staff",
        targetId: found.id,
        summary:
          found.status === "INVITED"
            ? "Accepted their invitation and chose a password"
            : "Chose a new password with an emailed link",
      });

      return found;
    });

    await this.sessions.issue(response, request, staff.id);
    return { state: staff.totpEnabledAt === null ? "SETUP_REQUIRED" : "CODE_REQUIRED" };
  }

  /** Emails a reset link if the address is an active member of staff. Says nothing either way. */
  async forgotPassword(email: string): Promise<void> {
    const staff = await this.prisma.console((tx) =>
      tx.staff.findUnique({
        where: { email: email.toLowerCase() },
        select: { id: true, email: true, firstName: true, lastName: true, status: true },
      }),
    );
    if (staff?.status !== "ACTIVE") return;
    await this.sendResetLink(staff);
  }

  async list(): Promise<StaffMember[]> {
    const rows = await this.prisma.console((tx) =>
      tx.staff.findMany({
        select: STAFF_SELECT,
        orderBy: [{ status: "asc" }, { firstName: "asc" }, { lastName: "asc" }],
      }),
    );
    return rows.map(toStaffMember);
  }

  /** One member of staff: who they are, how they sign in, and what they have done lately. */
  async detail(staffId: string, viewer: StaffContext): Promise<StaffDetail> {
    return this.prisma.console(async (tx) => {
      const row = await tx.staff.findUnique({
        where: { id: staffId },
        select: STAFF_SELECT,
      });
      if (!row) throw notFound("That member of staff");

      const [security, activity] = await Promise.all([
        this.security.read(
          tx,
          staffId,
          staffId === viewer.staffId ? viewer.sessionId : null,
        ),
        tx.staffAuditEvent.findMany({
          where: { staffId, NOT: { action: { startsWith: "auth." } } },
          select: AUDIT_SELECT,
          orderBy: { createdAt: "desc" },
          take: ACTIVITY_SHOWN,
        }),
      ]);

      return StaffDetailSchema.parse({
        staff: toStaffMember(row),
        security,
        activity: activity.map(toAuditEvent),
      });
    });
  }

  /**
   * Adds a member of staff and emails them the link to choose a password.
   *
   * `actor` is null from the command line, which is how the first one comes
   * to exist. The account is made whether or not the email goes; `emailed`
   * says which, and the link can be sent again.
   */
  async invite(
    input: InviteStaffRequest,
    actor: StaffContext | null,
  ): Promise<{ staff: StaffMember; emailed: boolean }> {
    const email = input.email.toLowerCase();
    const choice: RoleChoice = {
      role: input.role,
      customRoleId: input.customRoleId ?? null,
    };

    const row = await this.prisma
      .console(async (tx) => {
        const roleName = await this.roleNameOf(tx, choice);
        const created = await tx.staff.create({
          data: {
            email,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash: null,
            role: choice.role,
            customRoleId: choice.customRoleId,
            status: "INVITED",
          },
          select: STAFF_SELECT,
        });
        await recordAudit(tx, actor, {
          action: "staff.invite",
          targetType: "staff",
          targetId: created.id,
          summary: `Invited ${email} as ${roleName}`,
        });
        return created;
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw conflict("Somebody on the staff already has that email address.");
        }
        throw error;
      });

    const member = toStaffMember(row);
    const emailed = await this.sendInvitation(member, actor?.name ?? null);
    return { staff: member, emailed };
  }

  /** The invitation again, with a new link; the old ones stop working. */
  async resend(
    staffId: string,
    actor: StaffContext | null,
  ): Promise<{ emailed: boolean }> {
    const row = await this.prisma.console(async (tx) => {
      const found = await tx.staff.findUnique({
        where: { id: staffId },
        select: STAFF_SELECT,
      });
      if (!found) throw notFound("That member of staff");
      if (found.status !== "INVITED") {
        throw notAllowed("They have already set up their account.");
      }
      await tx.staffToken.updateMany({
        where: { staffId, usedAt: null },
        data: { usedAt: new Date() },
      });
      await recordAudit(tx, actor, {
        action: "staff.resend",
        targetType: "staff",
        targetId: staffId,
        summary: `Sent ${found.email} their invitation again`,
      });
      return found;
    });

    return {
      emailed: await this.sendInvitation(toStaffMember(row), actor?.name ?? null),
    };
  }

  /** `resend`, for the command that creates the first member of staff. */
  resendFromCommandLine(staffId: string): Promise<{ emailed: boolean }> {
    return this.resend(staffId, null);
  }

  /**
   * Changes somebody's role, or deactivates or reactivates them.
   *
   * Two rules keep the console from locking itself: nobody changes their own
   * account here, and there is always at least one active super admin left.
   */
  async update(
    staffId: string,
    input: UpdateStaffRequest,
    actor: StaffContext,
  ): Promise<StaffMember> {
    if (staffId === actor.staffId) {
      throw notAllowed(
        "You cannot change your own role or status. Ask another super admin.",
      );
    }

    const row = await this.prisma.console(async (tx) => {
      const before = await tx.staff.findUnique({
        where: { id: staffId },
        select: {
          id: true,
          email: true,
          role: true,
          customRoleId: true,
          status: true,
          customRole: { select: { name: true } },
        },
      });
      if (!before) throw notFound("That member of staff");

      if (input.status === "ACTIVE" && before.status === "INVITED") {
        throw notAllowed(
          "They have not set up their account yet. Send the invitation again instead.",
        );
      }

      const choice: RoleChoice =
        input.role === undefined
          ? { role: before.role, customRoleId: before.customRoleId }
          : { role: input.role, customRoleId: input.customRoleId ?? null };
      const status = input.status ?? before.status;
      const roleChanged =
        choice.role !== before.role || choice.customRoleId !== before.customRoleId;
      const roleName = roleChanged
        ? await this.roleNameOf(tx, choice)
        : (before.customRole?.name ?? STAFF_ROLE_LABEL[before.role]);

      const losesSuperAdmin =
        before.role === "SUPER_ADMIN" &&
        before.status === "ACTIVE" &&
        (choice.role !== "SUPER_ADMIN" || status !== "ACTIVE");
      if (losesSuperAdmin) {
        const others = await tx.staff.count({
          where: { role: "SUPER_ADMIN", status: "ACTIVE", id: { not: staffId } },
        });
        if (others === 0) {
          throw notAllowed(
            "This is the last active super admin. Make somebody else one first.",
          );
        }
      }

      const updated = await tx.staff.update({
        where: { id: staffId },
        data: { role: choice.role, customRoleId: choice.customRoleId, status },
        select: STAFF_SELECT,
      });

      // Deactivated means signed out everywhere, now.
      if (status === "DEACTIVATED" && before.status !== "DEACTIVATED") {
        await this.sessions.revokeAll(tx, staffId);
      }

      const changes = [
        roleChanged ? `role to ${roleName}` : null,
        status !== before.status
          ? status === "DEACTIVATED"
            ? "deactivated"
            : "reactivated"
          : null,
      ].filter((change) => change !== null);

      if (changes.length > 0) {
        await recordAudit(tx, actor, {
          action: "staff.update",
          targetType: "staff",
          targetId: staffId,
          summary: `Changed ${before.email}: ${changes.join(", ")}`,
        });
      }

      return updated;
    });

    return toStaffMember(row);
  }

  /**
   * Forgets somebody's authenticator, for a lost phone. They are signed out
   * everywhere and set two-factor up again the next time they sign in.
   */
  async resetTwoFactor(staffId: string, actor: StaffContext | null): Promise<void> {
    if (actor?.staffId === staffId) {
      throw notAllowed(
        'Use "Move to a new phone" on Your security to change your own two-factor.',
      );
    }
    await this.prisma.console(async (tx) => {
      const found = await this.existing(tx, staffId);
      await this.security.clearTwoFactor(tx, staffId);
      await this.sessions.revokeAll(tx, staffId);
      await recordAudit(tx, actor, {
        action: "security.two-factor-reset",
        targetType: "staff",
        targetId: staffId,
        summary: `Reset two-factor sign-in for ${found.email}`,
      });
    });
  }

  /** Signs somebody out: one session, or all of them. */
  async signOut(
    staffId: string,
    sessionId: string | null,
    actor: StaffContext,
  ): Promise<void> {
    await this.prisma.console(async (tx) => {
      const found = await this.existing(tx, staffId);
      const ended =
        sessionId === null
          ? await this.sessions.revokeAll(tx, staffId)
          : (
              await tx.staffSession.updateMany({
                where: { id: sessionId, staffId, revokedAt: null },
                data: { revokedAt: new Date() },
              })
            ).count;
      if (sessionId !== null && ended === 0) throw notFound("That session");
      if (ended === 0) return;
      await recordAudit(tx, actor, {
        action: "security.session-ended",
        targetType: "staff",
        targetId: staffId,
        summary:
          sessionId === null
            ? `Signed ${found.email} out everywhere`
            : `Signed ${found.email} out of one session`,
      });
    });
  }

  /** Emails somebody a link to choose a new password. Nobody sets a password for anybody else. */
  async sendPasswordLink(
    staffId: string,
    actor: StaffContext,
  ): Promise<{ emailed: boolean }> {
    const found = await this.prisma.console(async (tx) => {
      const row = await tx.staff.findUnique({
        where: { id: staffId },
        select: { id: true, email: true, firstName: true, lastName: true, status: true },
      });
      if (!row) throw notFound("That member of staff");
      if (row.status !== "ACTIVE") {
        throw notAllowed(
          row.status === "INVITED"
            ? "They have not set up their account yet. Send the invitation again instead."
            : "They are deactivated. Reactivate them first.",
        );
      }
      await recordAudit(tx, actor, {
        action: "security.password-link",
        targetType: "staff",
        targetId: staffId,
        summary: `Sent ${row.email} a link to choose a new password`,
      });
      return row;
    });
    return { emailed: await this.sendResetLink(found) };
  }

  private async existing(
    tx: Prisma.TransactionClient,
    staffId: string,
  ): Promise<{ email: string }> {
    const found = await tx.staff.findUnique({
      where: { id: staffId },
      select: { email: true },
    });
    if (!found) throw notFound("That member of staff");
    return found;
  }

  /** The chosen role's name, having checked a custom one exists. */
  private async roleNameOf(
    tx: Prisma.TransactionClient,
    choice: RoleChoice,
  ): Promise<string> {
    if (choice.role !== "CUSTOM") return STAFF_ROLE_LABEL[choice.role];
    const role = choice.customRoleId
      ? await tx.staffCustomRole.findUnique({
          where: { id: choice.customRoleId },
          select: { name: true },
        })
      : null;
    if (!role) throw validationFailed({ role: ["That role no longer exists."] });
    return role.name;
  }

  private async sendResetLink(staff: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  }): Promise<boolean> {
    const link = await this.mintLink(staff.id, RESET_VALID_MS);
    return this.mailer.send(
      { address: staff.email, firstName: staff.firstName, lastName: staff.lastName },
      staffPasswordReset({ link: link.url }),
    );
  }

  private async sendInvitation(
    staff: StaffMember,
    inviterName: string | null,
  ): Promise<boolean> {
    const link = await this.mintLink(staff.id, INVITE_VALID_MS);
    return this.mailer.send(
      { address: staff.email, firstName: staff.firstName, lastName: staff.lastName },
      staffInvitation({
        inviterName,
        roleLabel: staff.roleName,
        link: link.url,
        expiresAt: link.expiresAt,
        date: dateFormatFor(this.env.JOBS_TIMEZONE),
      }),
    );
  }

  /** A new set-password link. The token is only ever in the email. */
  private async mintLink(
    staffId: string,
    validMs: number,
  ): Promise<{ url: string; expiresAt: Date }> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + validMs);

    await this.prisma.console((tx) =>
      tx.staffToken.create({
        data: { staffId, tokenHash: sha256(token), expiresAt },
      }),
    );

    return { url: `${consoleUrl(this.env)}/set-password/${token}`, expiresAt };
  }
}

/** Somebody who is not signed in yet, as the record of what they did names them. */
function actorFrom(
  staff: {
    id: string;
    email: string;
    role: StaffRole;
    customRole: { name: string } | null;
  },
  request: Request,
): AuditActor {
  return {
    staffId: staff.id,
    email: staff.email,
    roleName: staff.customRole?.name ?? STAFF_ROLE_LABEL[staff.role],
    ip: request.ip ?? null,
    userAgent: request.headers["user-agent"]?.slice(0, 400) ?? null,
  };
}

function linkGone(): ApiException {
  return new ApiException(
    {
      code: "NOT_FOUND",
      message: "This link has expired or has already been used. Ask for a new one.",
    },
    404,
  );
}
