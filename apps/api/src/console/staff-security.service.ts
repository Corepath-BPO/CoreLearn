import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type Response } from "express";
import {
  StaffSecuritySchema,
  type ChangeOwnPasswordRequest,
  type ConfirmIdentityRequest,
  type ConsoleAuthState,
  type RecoveryCodes,
  type StaffSecurity,
  type TwoFactorSetup,
} from "@corelearn/contracts";
import { hashPassword, verifyPassword, type Prisma } from "@corelearn/database";

import {
  ApiException,
  notAllowed,
  notFound,
  tooManyRequests,
  unauthenticated,
  validationFailed,
} from "../common/api-error.js";
import { isoOrNull } from "../common/mappers.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { staffNewSignIn } from "../mail/messages.js";
import { dateTimeFormatFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  AUDIT_SELECT,
  ConsoleMailer,
  recordAudit,
  toAuditEvent,
} from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import { decryptSecret, encryptSecret } from "./staff-crypto.js";
import { StaffSessionService } from "./staff-session.service.js";
import {
  RECOVERY_CODE_COUNT,
  generateRecoveryCode,
  generateTotpSecret,
  groupSecret,
  normaliseRecoveryCode,
  otpauthUri,
  verifyTotp,
} from "./totp.js";

/** Wrong codes in a row before the second step locks, and for how long. */
const MAX_WRONG_CODES = 5;
const LOCK_MS = 15 * 60_000;

/** What the authenticator app calls the account. */
const ISSUER = "CoreLearn Console";

const SIGN_IN_HISTORY = 20;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * The second factor, and a member of staff's own security.
 *
 * Every staff account opens every organisation, so a password alone is not a
 * sign-in: it earns a pending session, and this service is what turns one
 * into a real one — by a code from an authenticator app, by a recovery code,
 * or, the first time, by setting the authenticator up. Required of everybody;
 * there is no switch to turn it off. See docs/DECISIONS.md 260.
 */
@Injectable()
export class StaffSecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: StaffSessionService,
    private readonly mailer: ConsoleMailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** How far the request's own session has got. */
  async state(staff: StaffContext | null): Promise<ConsoleAuthState> {
    if (!staff) return "SIGNED_OUT";
    if (!staff.pending) return "SIGNED_IN";
    const row = await this.prisma.console((tx) =>
      tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: { totpEnabledAt: true },
      }),
    );
    return row.totpEnabledAt === null ? "SETUP_REQUIRED" : "CODE_REQUIRED";
  }

  /**
   * The secret to give an authenticator app, for somebody who has none yet.
   *
   * Kept as "pending" until a code proves the app has it: a secret shown and
   * never scanned must not become the account's second factor. Asking again
   * returns the same one, so reloading the page does not orphan a scan.
   */
  async setup(staff: StaffContext): Promise<TwoFactorSetup> {
    const secret = await this.prisma.console(async (tx) => {
      const row = await tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: { totpEnabledAt: true, totpPendingSecret: true },
      });
      if (row.totpEnabledAt !== null) {
        throw notAllowed("Two-factor sign-in is already set up on this account.");
      }

      const existing = row.totpPendingSecret
        ? decryptSecret(row.totpPendingSecret, this.env.SESSION_SECRET)
        : null;
      if (existing) return existing;

      const created = generateTotpSecret();
      await tx.staff.update({
        where: { id: staff.staffId },
        data: { totpPendingSecret: encryptSecret(created, this.env.SESSION_SECRET) },
      });
      return created;
    });

    return {
      secret: groupSecret(secret),
      otpauthUri: otpauthUri({ secret, account: staff.email, issuer: ISSUER }),
    };
  }

  /**
   * Turns two-factor on: the code proves the app has the secret. Signs the
   * person in, and hands back their recovery codes, this once.
   */
  async enable(staff: StaffContext, code: string): Promise<RecoveryCodes> {
    return this.prisma.console(async (tx) => {
      const row = await tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: { totpEnabledAt: true, totpPendingSecret: true },
      });
      if (row.totpEnabledAt !== null) {
        throw notAllowed("Two-factor sign-in is already set up on this account.");
      }
      const secret = row.totpPendingSecret
        ? decryptSecret(row.totpPendingSecret, this.env.SESSION_SECRET)
        : null;
      if (!secret) throw notAllowed("Start the set-up again to get a new QR code.");

      const step = verifyTotp(secret, code);
      if (step === null) throw wrongCode();

      await tx.staff.update({
        where: { id: staff.staffId },
        data: {
          totpSecret: encryptSecret(secret, this.env.SESSION_SECRET),
          totpPendingSecret: null,
          totpEnabledAt: new Date(),
          totpLastStep: step,
          totpFailedCount: 0,
          totpLockedUntil: null,
        },
      });
      const recoveryCodes = await this.replaceRecoveryCodes(tx, staff.staffId);

      await this.sessions.verify(tx, staff.sessionId);
      await recordAudit(tx, staff, {
        action: "security.two-factor-enabled",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Set up two-factor sign-in",
      });
      await recordAudit(tx, staff, {
        action: "auth.signed-in",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Signed in",
      });

      return { recoveryCodes };
    });
  }

  /**
   * The second step of signing in: a code from the app, or a recovery code.
   *
   * Five wrong in a row lock it for fifteen minutes. The count is kept on the
   * account rather than the session, or signing in again would reset it.
   */
  async verifyCode(staff: StaffContext, code: string): Promise<void> {
    type Outcome =
      | { kind: "ok"; newDevice: boolean }
      | { kind: "wrong" }
      | { kind: "locked"; until: Date };

    // The failure is committed, not thrown out of the transaction: a wrong
    // code has to count even though the request as a whole is refused.
    const outcome = await this.prisma.console(async (tx): Promise<Outcome> => {
      const row = await tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: {
          totpSecret: true,
          totpEnabledAt: true,
          totpLastStep: true,
          totpFailedCount: true,
          totpLockedUntil: true,
        },
      });
      if (row.totpEnabledAt === null || !row.totpSecret) throw unauthenticated();

      const now = new Date();
      if (row.totpLockedUntil && row.totpLockedUntil > now) {
        return { kind: "locked", until: row.totpLockedUntil };
      }

      const secret = decryptSecret(row.totpSecret, this.env.SESSION_SECRET);
      const step = secret ? verifyTotp(secret, code, { after: row.totpLastStep }) : null;
      const recovery =
        step === null ? await this.useRecoveryCode(tx, staff, code) : false;

      if (step === null && !recovery) {
        const failed = row.totpFailedCount + 1;
        const locked = failed >= MAX_WRONG_CODES;
        await tx.staff.update({
          where: { id: staff.staffId },
          data: {
            totpFailedCount: locked ? 0 : failed,
            totpLockedUntil: locked ? new Date(now.getTime() + LOCK_MS) : null,
          },
        });
        await recordAudit(tx, staff, {
          action: locked ? "auth.locked" : "auth.wrong-code",
          targetType: "staff",
          targetId: staff.staffId,
          summary: locked
            ? "Too many wrong codes: sign-in locked for 15 minutes"
            : "Wrong two-factor code",
        });
        return locked
          ? { kind: "locked", until: new Date(now.getTime() + LOCK_MS) }
          : { kind: "wrong" };
      }

      await tx.staff.update({
        where: { id: staff.staffId },
        data: {
          ...(step !== null ? { totpLastStep: step } : {}),
          totpFailedCount: 0,
          totpLockedUntil: null,
        },
      });

      // Before this sign-in is written down: has this browser been here before?
      const seenBefore = await tx.staffAuditEvent.count({
        where: {
          staffId: staff.staffId,
          action: { in: ["auth.signed-in", "auth.recovery-code"] },
          userAgent: staff.userAgent,
        },
      });

      await this.sessions.verify(tx, staff.sessionId);
      await recordAudit(tx, staff, {
        action: recovery ? "auth.recovery-code" : "auth.signed-in",
        targetType: "staff",
        targetId: staff.staffId,
        summary: recovery ? "Signed in with a recovery code" : "Signed in",
      });

      return { kind: "ok", newDevice: seenBefore === 0 };
    });

    if (outcome.kind === "wrong") throw wrongCode();
    if (outcome.kind === "locked") {
      throw tooManyRequests(
        "Too many wrong codes. Sign-in is locked for 15 minutes; then try again.",
      );
    }

    if (outcome.newDevice) await this.announceNewSignIn(staff);
  }

  /** Two-factor, password, sessions and recent sign-ins: one member of staff's. */
  async read(
    tx: Prisma.TransactionClient,
    staffId: string,
    currentSessionId: string | null,
  ): Promise<StaffSecurity> {
    const row = await tx.staff.findUnique({
      where: { id: staffId },
      select: { totpEnabledAt: true, passwordChangedAt: true },
    });
    if (!row) throw notFound("That member of staff");

    const [recoveryCodesLeft, sessions, signIns] = await Promise.all([
      tx.staffRecoveryCode.count({ where: { staffId, usedAt: null } }),
      this.sessions.list(tx, staffId, currentSessionId),
      tx.staffAuditEvent.findMany({
        where: { staffId, action: { startsWith: "auth." } },
        select: AUDIT_SELECT,
        orderBy: { createdAt: "desc" },
        take: SIGN_IN_HISTORY,
      }),
    ]);

    return StaffSecuritySchema.parse({
      twoFactor: { enabledAt: isoOrNull(row.totpEnabledAt), recoveryCodesLeft },
      passwordChangedAt: isoOrNull(row.passwordChangedAt),
      sessions,
      signIns: signIns.map(toAuditEvent),
    });
  }

  mine(staff: StaffContext): Promise<StaffSecurity> {
    return this.prisma.console((tx) => this.read(tx, staff.staffId, staff.sessionId));
  }

  /** Changes your own password, and signs you out everywhere else. */
  async changePassword(
    staff: StaffContext,
    input: ChangeOwnPasswordRequest,
  ): Promise<void> {
    const row = await this.prisma.console((tx) =>
      tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: { passwordHash: true },
      }),
    );
    if (
      !row.passwordHash ||
      !(await verifyPassword(row.passwordHash, input.currentPassword))
    ) {
      throw validationFailed({ currentPassword: ["That is not your current password."] });
    }

    const passwordHash = await hashPassword(input.password);
    await this.prisma.console(async (tx) => {
      await tx.staff.update({
        where: { id: staff.staffId },
        data: { passwordHash, passwordChangedAt: new Date() },
      });
      await this.sessions.revokeAll(tx, staff.staffId, { except: staff.sessionId });
      await recordAudit(tx, staff, {
        action: "security.password-changed",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Changed their password",
      });
    });
  }

  /** New recovery codes, replacing the old. Asks for the password and a code first. */
  async newRecoveryCodes(
    staff: StaffContext,
    input: ConfirmIdentityRequest,
  ): Promise<RecoveryCodes> {
    await this.confirmIdentity(staff, input);
    return this.prisma.console(async (tx) => {
      const recoveryCodes = await this.replaceRecoveryCodes(tx, staff.staffId);
      await recordAudit(tx, staff, {
        action: "security.recovery-codes",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Made new recovery codes",
      });
      return { recoveryCodes };
    });
  }

  /**
   * Moving to a new phone: after the password and a current code, the old
   * authenticator is forgotten and this session goes back to the set-up step.
   * Every other session ends.
   */
  async restart(staff: StaffContext, input: ConfirmIdentityRequest): Promise<void> {
    await this.confirmIdentity(staff, input);
    await this.prisma.console(async (tx) => {
      await this.clearTwoFactor(tx, staff.staffId);
      await this.sessions.revokeAll(tx, staff.staffId, { except: staff.sessionId });
      await this.sessions.unverify(tx, staff.sessionId);
      await recordAudit(tx, staff, {
        action: "security.two-factor-restarted",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Started moving two-factor to a new device",
      });
    });
  }

  /** Signs out one of your own other sessions. */
  async revokeOwnSession(staff: StaffContext, sessionId: string): Promise<void> {
    if (sessionId === staff.sessionId) {
      throw notAllowed("Use Sign out to end the session you are using.");
    }
    await this.prisma.console(async (tx) => {
      const ended = await tx.staffSession.updateMany({
        where: { id: sessionId, staffId: staff.staffId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (ended.count === 0) throw notFound("That session");
      await recordAudit(tx, staff, {
        action: "security.session-ended",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Signed out one of their other sessions",
      });
    });
  }

  async signOutOthers(staff: StaffContext): Promise<void> {
    await this.prisma.console(async (tx) => {
      const ended = await this.sessions.revokeAll(tx, staff.staffId, {
        except: staff.sessionId,
      });
      if (ended === 0) return;
      await recordAudit(tx, staff, {
        action: "security.session-ended",
        targetType: "staff",
        targetId: staff.staffId,
        summary: "Signed out everywhere else",
      });
    });
  }

  async signOut(staff: StaffContext, response: Response): Promise<void> {
    await this.sessions.revoke(staff.sessionId, response);
  }

  /** Forgets somebody's authenticator and recovery codes. They set up again at their next sign-in. */
  async clearTwoFactor(tx: Prisma.TransactionClient, staffId: string): Promise<void> {
    await tx.staff.update({
      where: { id: staffId },
      data: {
        totpSecret: null,
        totpPendingSecret: null,
        totpEnabledAt: null,
        totpLastStep: null,
        totpFailedCount: 0,
        totpLockedUntil: null,
      },
    });
    await tx.staffRecoveryCode.deleteMany({ where: { staffId } });
  }

  /**
   * A current code from the authenticator, for the one thing in the console
   * that cannot be undone. Wrong codes count towards the same lock as at
   * sign-in, and a code is used up by being accepted.
   */
  async confirmCode(staff: StaffContext, code: string): Promise<void> {
    const outcome = await this.prisma.console(async (tx) => {
      const row = await tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: {
          totpSecret: true,
          totpLastStep: true,
          totpFailedCount: true,
          totpLockedUntil: true,
        },
      });
      const now = new Date();
      if (row.totpLockedUntil && row.totpLockedUntil > now) return "locked" as const;

      const secret = row.totpSecret
        ? decryptSecret(row.totpSecret, this.env.SESSION_SECRET)
        : null;
      const step = secret ? verifyTotp(secret, code, { after: row.totpLastStep }) : null;
      if (step === null) {
        const failed = row.totpFailedCount + 1;
        const locked = failed >= MAX_WRONG_CODES;
        await tx.staff.update({
          where: { id: staff.staffId },
          data: {
            totpFailedCount: locked ? 0 : failed,
            totpLockedUntil: locked ? new Date(now.getTime() + LOCK_MS) : null,
          },
        });
        return locked ? ("locked" as const) : ("wrong" as const);
      }

      await tx.staff.update({
        where: { id: staff.staffId },
        data: { totpLastStep: step, totpFailedCount: 0, totpLockedUntil: null },
      });
      return "ok" as const;
    });

    if (outcome === "wrong") throw wrongCode();
    if (outcome === "locked") {
      throw tooManyRequests("Too many wrong codes. Wait 15 minutes, then try again.");
    }
  }

  /** The password and a current code, both right, or a refusal that says which field. */
  private async confirmIdentity(
    staff: StaffContext,
    input: ConfirmIdentityRequest,
  ): Promise<void> {
    const row = await this.prisma.console((tx) =>
      tx.staff.findUniqueOrThrow({
        where: { id: staff.staffId },
        select: { passwordHash: true, totpSecret: true, totpLastStep: true },
      }),
    );
    if (!row.passwordHash || !(await verifyPassword(row.passwordHash, input.password))) {
      throw validationFailed({ password: ["That is not your password."] });
    }

    const secret = row.totpSecret
      ? decryptSecret(row.totpSecret, this.env.SESSION_SECRET)
      : null;
    const step = secret
      ? verifyTotp(secret, input.code, { after: row.totpLastStep })
      : null;
    if (step === null) {
      throw validationFailed({
        code: ["That code is not right. Wait for the next one and try again."],
      });
    }
    await this.prisma.console((tx) =>
      tx.staff.update({ where: { id: staff.staffId }, data: { totpLastStep: step } }),
    );
  }

  /** True if `code` was an unused recovery code of theirs; it is used up by this. */
  private async useRecoveryCode(
    tx: Prisma.TransactionClient,
    staff: StaffContext,
    code: string,
  ): Promise<boolean> {
    const normalised = normaliseRecoveryCode(code);
    if (!normalised) return false;
    const used = await tx.staffRecoveryCode.updateMany({
      where: { staffId: staff.staffId, codeHash: sha256(normalised), usedAt: null },
      data: { usedAt: new Date() },
    });
    return used.count === 1;
  }

  private async replaceRecoveryCodes(
    tx: Prisma.TransactionClient,
    staffId: string,
  ): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode);
    await tx.staffRecoveryCode.deleteMany({ where: { staffId } });
    await tx.staffRecoveryCode.createMany({
      data: codes.map((code) => ({
        staffId,
        codeHash: sha256(normaliseRecoveryCode(code) ?? code),
      })),
    });
    return codes;
  }

  /** Tells somebody their account was signed in to from a browser it had not used. Best effort. */
  private async announceNewSignIn(staff: StaffContext): Promise<void> {
    const [firstName = "", ...rest] = staff.name.split(" ");
    await this.mailer.send(
      { address: staff.email, firstName, lastName: rest.join(" ") },
      staffNewSignIn({
        when: dateTimeFormatFor(this.env.JOBS_TIMEZONE)(new Date()),
        userAgent: staff.userAgent,
        ip: staff.ip,
      }),
    );
  }
}

function wrongCode(): ApiException {
  return validationFailed({
    code: ["That code is not right. Check your app and try the next one."],
  });
}
