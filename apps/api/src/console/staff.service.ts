import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type Request, type Response } from "express";
import {
  STAFF_ROLE_LABEL,
  StaffTokenPreviewSchema,
  staffPermissionsFor,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type InviteStaffRequest,
  type StaffMember,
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
} from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { staffInvitation, staffPasswordReset } from "../mail/messages.js";
import { dateFormatFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { consoleUrl } from "./console-host.js";
import {
  ConsoleMailer,
  STAFF_SELECT,
  recordAudit,
  toStaffMember,
} from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import { StaffSessionService } from "./staff-session.service.js";

const HOUR_MS = 3_600_000;
const INVITE_VALID_MS = 7 * 24 * HOUR_MS;
const RESET_VALID_MS = HOUR_MS;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * CoreLearn's own staff: signing in, the link that sets a password, and who
 * is on the staff at all.
 *
 * The same rules as an organisation's sign-in, for the same reasons — a wrong
 * address and a wrong password are one answer taking one length of time, and
 * asking for a reset says nothing about whether the address is known.
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: StaffSessionService,
    private readonly mailer: ConsoleMailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async signIn(
    input: ConsoleSignInRequest,
    request: Request,
    response: Response,
  ): Promise<ConsoleSession> {
    const staff = await this.prisma.console((tx) =>
      tx.staff.findUnique({
        where: { email: input.email.toLowerCase() },
        select: { id: true, status: true, passwordHash: true },
      }),
    );

    // Against a dummy when there is nobody, or nobody with a password yet, so
    // all three kinds of no take as long as each other.
    const correct = await verifyPassword(
      staff?.passwordHash ?? DUMMY_HASH,
      input.password,
    );
    if (!staff?.passwordHash || !correct || staff.status !== "ACTIVE") {
      throw unauthenticated();
    }

    if (needsRehash(staff.passwordHash)) {
      const upgraded = await hashPassword(input.password);
      await this.prisma.console((tx) =>
        tx.staff.update({ where: { id: staff.id }, data: { passwordHash: upgraded } }),
      );
    }

    await this.sessions.issue(response, request, staff.id);
    return this.sessionFor(staff.id);
  }

  async sessionFor(staffId: string): Promise<ConsoleSession> {
    const row = await this.prisma.console((tx) =>
      tx.staff.findUniqueOrThrow({ where: { id: staffId }, select: STAFF_SELECT }),
    );
    return { staff: toStaffMember(row), permissions: staffPermissionsFor(row.role) };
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
   * Chooses a password with the link, and signs the person in.
   *
   * Every other session of theirs ends: the point of a new password is that
   * whatever was opened with the old one stops working.
   */
  async setPassword(
    input: StaffSetPasswordRequest,
    request: Request,
    response: Response,
  ): Promise<ConsoleSession> {
    const passwordHash = await hashPassword(input.password);
    const now = new Date();

    const staffId = await this.prisma.console(async (tx) => {
      // Claimed in one statement, so two people with the same link cannot
      // both use it.
      const claimed = await tx.staffToken.updateManyAndReturn({
        where: { tokenHash: sha256(input.token), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
        select: { staffId: true },
      });
      const token = claimed[0];
      if (!token) throw linkGone();

      const staff = await tx.staff.findUniqueOrThrow({
        where: { id: token.staffId },
        select: { id: true, status: true },
      });
      if (staff.status === "DEACTIVATED") throw linkGone();

      await tx.staff.update({
        where: { id: staff.id },
        data: { passwordHash, status: "ACTIVE" },
      });
      await tx.staffSession.updateMany({
        where: { staffId: staff.id, revokedAt: null },
        data: { revokedAt: now },
      });
      // And every other link of theirs: one was enough.
      await tx.staffToken.updateMany({
        where: { staffId: staff.id, usedAt: null },
        data: { usedAt: now },
      });

      return staff.id;
    });

    await this.sessions.issue(response, request, staffId);
    return this.sessionFor(staffId);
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

    const link = await this.mintLink(staff.id, RESET_VALID_MS);
    await this.mailer.send(
      { address: staff.email, firstName: staff.firstName, lastName: staff.lastName },
      staffPasswordReset({ link: link.url }),
    );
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

    const row = await this.prisma
      .console(async (tx) => {
        const created = await tx.staff.create({
          data: {
            email,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash: null,
            role: input.role,
            status: "INVITED",
          },
          select: STAFF_SELECT,
        });
        await recordAudit(tx, actor, {
          action: "staff.invite",
          targetType: "staff",
          targetId: created.id,
          summary: `Invited ${email} as ${STAFF_ROLE_LABEL[input.role]}`,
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

    const emailed = await this.sendInvitation(row, actor?.name ?? null);
    return { staff: toStaffMember(row), emailed };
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

    return { emailed: await this.sendInvitation(row, actor?.name ?? null) };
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
        select: { id: true, email: true, role: true, status: true },
      });
      if (!before) throw notFound("That member of staff");

      if (input.status === "ACTIVE" && before.status === "INVITED") {
        throw notAllowed(
          "They have not set up their account yet. Send the invitation again instead.",
        );
      }

      const role = input.role ?? before.role;
      const status = input.status ?? before.status;

      const losesSuperAdmin =
        before.role === "SUPER_ADMIN" &&
        before.status === "ACTIVE" &&
        (role !== "SUPER_ADMIN" || status !== "ACTIVE");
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
        data: { role, status },
        select: STAFF_SELECT,
      });

      // Deactivated means signed out everywhere, now.
      if (status === "DEACTIVATED" && before.status !== "DEACTIVATED") {
        await tx.staffSession.updateMany({
          where: { staffId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      const changes = [
        role !== before.role ? `role to ${STAFF_ROLE_LABEL[role]}` : null,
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

  private async sendInvitation(
    staff: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: StaffMember["role"];
    },
    inviterName: string | null,
  ): Promise<boolean> {
    const link = await this.mintLink(staff.id, INVITE_VALID_MS);
    return this.mailer.send(
      { address: staff.email, firstName: staff.firstName, lastName: staff.lastName },
      staffInvitation({
        inviterName,
        roleLabel: STAFF_ROLE_LABEL[staff.role],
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

function linkGone(): ApiException {
  return new ApiException(
    {
      code: "NOT_FOUND",
      message: "This link has expired or has already been used. Ask for a new one.",
    },
    404,
  );
}
