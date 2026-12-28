import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Request, type Response } from "express";
import { hashPassword, needsRehash, verifyPassword } from "@corelearn/database";
import {
  SessionSchema,
  InvitePreviewSchema,
  type AcceptInviteRequest,
  type ForgotPasswordRequest,
  type InvitePreview,
  type LoginRequest,
  type ResetPasswordRequest,
  type Session,
} from "@corelearn/contracts";

import { notFound, unauthenticated, notAllowed } from "../common/api-error.js";
import { TENANT_SELECT, USER_SELECT, toTenant, toUser } from "../common/mappers.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertSeats } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";
import { canViewAsLearner, permissionsFor } from "./permissions.js";
import { SessionService } from "./session.service.js";
import { SignInFailures } from "./sign-in-failures.js";

const HOUR_MS = 3_600_000;
/** How long a handoff from the bare domain lasts. DECISIONS 212. */
const HANDOFF_MS = 60_000;

/**
 * Sign in, sign out, and the three flows that hand out a password.
 *
 * The recurring theme is that failure says as little as possible. A sign-in
 * with an unknown email takes the same path and the same time as one with a
 * wrong password; a forgotten-password request answers identically whether or
 * not the address exists. An endpoint that distinguishes them is an endpoint
 * that will be used to find out who has an account.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly context: RequestContext,
    private readonly notify: NotifyService,
    private readonly failures: SignInFailures,
  ) {}

  async login(
    input: LoginRequest,
    request: Request,
    response: Response,
  ): Promise<Session> {
    const attempt = this.failures.attempt(input.email, clientAddress(request));
    const userId = await this.checkPassword(input);
    if (!userId) throw signInFailed();
    this.failures.succeeded(attempt);

    await this.sessions.issue(response, request, {
      id: userId,
      tenantId: this.context.tenantId(),
    });

    await this.prisma.scoped.user.update({
      where: { id: userId },
      data: { lastActiveAt: new Date() },
    });

    return this.sessionFor(userId);
  }

  /**
   * Whether this email and password sign somebody in to this organisation:
   * their id if so, null for every kind of no.
   *
   * Signing in here and signing in on the bare domain both come through this,
   * the second once for each organisation the address is at — so the timing
   * and the "say nothing" rules below hold for both.
   */
  async checkPassword(input: LoginRequest): Promise<string | null> {
    const user = await this.prisma.scoped.user.findUnique({
      where: {
        tenantId_email: {
          tenantId: this.context.tenantId(),
          email: input.email.toLowerCase(),
        },
      },
      select: { id: true, status: true, passwordHash: true },
    });

    /*
     * A user with no hash has been invited but has not set a password. Hashing
     * against a dummy anyway keeps the timing of "no such account", "invited
     * but not set up" and "wrong password" indistinguishable — otherwise the
     * first two return in microseconds and the third takes the argon2 cost,
     * which is a reliable oracle for whether an address is registered.
     */
    const candidate = user?.passwordHash ?? DUMMY_HASH;
    const correct = await verifyPassword(candidate, input.password);

    if (!user?.passwordHash || !correct) return null;

    if (user.status !== "ACTIVE") return null;

    // Free upgrade: this is the only moment the plaintext exists, so it is the
    // only moment a hash made with weaker parameters can be replaced.
    if (needsRehash(user.passwordHash)) {
      const upgraded = await hashPassword(input.password);
      await this.prisma.scoped.user.update({
        where: { id: user.id },
        data: { passwordHash: upgraded },
      });
    }

    return user.id;
  }

  /**
   * As long as checking one password takes, and checks nothing.
   *
   * For the bare domain, which checks the password once per organisation the
   * address is at: making up the difference to a fixed number of checks keeps
   * how many there were — none, one, two — out of the response time.
   */
  async checkNothing(password: string): Promise<void> {
    await verifyPassword(DUMMY_HASH, password);
  }

  /**
   * A one-time pass to this organisation's own address, for somebody the bare
   * domain has just signed in. Inside this organisation's context, like any
   * sign-in: the handoff belongs to it, and is invisible at any other address.
   *
   * A minute is long enough for a browser to follow a redirect, and short
   * enough that a link left in a history is no use to whoever finds it — which
   * it would not be anyway once used. See DECISIONS 212.
   */
  async handOff(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");

    await this.prisma.transaction(async (tx) => {
      // The only housekeeping the table needs: this organisation's handoffs
      // that ended a day or more ago.
      await tx.signInHandoff.deleteMany({
        where: { expiresAt: { lt: new Date(Date.now() - 24 * HOUR_MS) } },
      });

      await tx.signInHandoff.create({
        data: {
          userId,
          tenantId: this.context.tenantId(),
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + HANDOFF_MS),
        },
      });
    });

    return token;
  }

  /**
   * Trades a handoff from the bare domain for a session here, at the
   * organisation's own address — the only place its cookie can be set.
   */
  async redeemHandoff(
    token: string,
    request: Request,
    response: Response,
  ): Promise<Session> {
    const now = new Date();

    const userId = await this.prisma.transaction(async (tx) => {
      const handoff = await tx.signInHandoff.findUnique({
        where: { tokenHash: sha256(token) },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          usedAt: true,
          user: { select: { status: true } },
        },
      });

      // Unknown, used and expired are one answer, as with a reset link. So is
      // somebody deactivated in the minute since they signed in.
      if (
        handoff?.usedAt !== null ||
        handoff.expiresAt <= now ||
        handoff.user.status !== "ACTIVE"
      ) {
        return null;
      }

      // Once. Conditional on still being unused, so two tabs racing to trade
      // the same link get one session between them, not two.
      const { count } = await tx.signInHandoff.updateMany({
        where: { id: handoff.id, usedAt: null },
        data: { usedAt: now },
      });

      return count === 1 ? handoff.userId : null;
    });

    if (!userId) {
      throw notAllowed("That sign-in link has expired. Sign in again.");
    }

    await this.sessions.issue(response, request, {
      id: userId,
      tenantId: this.context.tenantId(),
    });

    await this.prisma.scoped.user.update({
      where: { id: userId },
      data: { lastActiveAt: now },
    });

    return this.sessionFor(userId);
  }

  /**
   * Signs somebody in who has just proved who they are another way — by
   * following the link that created their organisation. Inside that
   * organisation's context, like every other sign-in.
   */
  async signIn(userId: string, request: Request, response: Response): Promise<Session> {
    await this.sessions.issue(response, request, {
      id: userId,
      tenantId: this.context.tenantId(),
    });
    return this.sessionFor(userId);
  }

  async logout(response: Response): Promise<void> {
    const session = this.context.session();

    // Clear the cookie regardless. Someone signing out while already signed
    // out should end up signed out, not receive an error about it.
    if (session) {
      await this.sessions.revoke(session.sessionId, response);
      return;
    }

    this.sessions.clear(response);
  }

  /** Throws UNAUTHENTICATED when there is no session, as the contract says. */
  async me(): Promise<Session> {
    const session = this.context.session();
    if (!session) throw unauthenticated();
    return this.sessionFor(session.userId);
  }

  /**
   * Always resolves, whatever the address was.
   *
   * "No account with that email" on this endpoint turns a password-reset form
   * into a way to enumerate a customer's staff list, which is worth rather
   * more to an attacker than it sounds.
   */
  async forgotPassword(input: ForgotPasswordRequest): Promise<void> {
    const tenantId = this.context.tenantId();

    const user = await this.prisma.scoped.user.findUnique({
      where: { tenantId_email: { tenantId, email: input.email.toLowerCase() } },
      select: { id: true, status: true },
    });

    if (!user || user.status === "DEACTIVATED") return;

    await this.prisma.transaction(async (tx) => {
      const reset = await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tenantId,
          // A placeholder hash; the job that sends the email mints the real
          // link and replaces it, so the working token exists only in the
          // inbox (DECISIONS 182).
          tokenHash: sha256(randomBytes(32).toString("base64url")),
          // Short, because a reset link is a live credential sitting in an
          // inbox. An hour is enough to walk to the kitchen and back.
          expiresAt: new Date(Date.now() + HOUR_MS),
        },
        select: { id: true },
      });

      await this.notify.passwordReset(tx, { id: reset.id, userId: user.id });
    });
  }

  async resetPassword(input: ResetPasswordRequest): Promise<void> {
    const record = await this.prisma.scoped.passwordResetToken.findUnique({
      where: { tokenHash: sha256(input.token) },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    /*
     * Unknown, already used and expired are one answer. Which of the three it
     * was is not information the person holding the link is owed, and telling
     * them turns this into a way to test whether a token was ever valid.
     *
     * The optional chain carries two conditions at once: `record?.usedAt` is
     * `undefined` when there is no record at all, which is not null either, so
     * a missing token takes the same branch as a spent one.
     */
    if (record?.usedAt !== null || record.expiresAt <= new Date()) {
      throw notAllowed("That reset link has expired. Request a new one.");
    }

    const passwordHash = await hashPassword(input.password);

    const { email } = await this.prisma.transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
        select: { email: true },
      });

      // One use. Without this, a reset link forwarded or left in a browser
      // history stays a working key to the account.
      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      return user;
    });

    // The 429 for too many wrong passwords says to reset, so a reset ends it.
    // It is also the way out for somebody whose address a stranger is keeping
    // locked (COR-47).
    this.failures.clear(email);

    /*
     * Every other session ends. The reason somebody resets a password after it
     * may have been seen is to lock out whoever saw it, and leaving their
     * existing sessions alive defeats exactly that.
     */
    await this.sessions.revokeAllForUser(record.userId);
  }

  async invitePreview(token: string): Promise<InvitePreview> {
    const invite = await this.findLiveInvite(token);

    const [tenant, inviter] = await Promise.all([
      this.prisma.scoped.tenant.findUniqueOrThrow({
        where: { id: invite.tenantId },
        select: { name: true },
      }),
      this.prisma.scoped.user.findUniqueOrThrow({
        where: { id: invite.invitedById },
        select: { firstName: true, lastName: true },
      }),
    ]);

    return InvitePreviewSchema.parse({
      email: invite.email,
      organizationName: tenant.name,
      invitedByName: `${inviter.firstName} ${inviter.lastName}`,
      tenantId: invite.tenantId,
    });
  }

  async acceptInvite(
    input: AcceptInviteRequest,
    request: Request,
    response: Response,
  ): Promise<Session> {
    const invite = await this.findLiveInvite(input.token);
    const passwordHash = await hashPassword(input.password);

    const userId = await this.prisma.transaction(async (tx) => {
      /*
       * Somebody deactivated since they were invited has no invitation any
       * more: following the old link must not bring them back, least of all
       * past the organisation's limit on people. And an invitation with no
       * row behind it takes a place when it is accepted, so it needs one.
       */
      const current = await tx.user.findUnique({
        where: {
          tenantId_email: { tenantId: invite.tenantId, email: invite.email },
        },
        select: { status: true },
      });
      if (current?.status === "DEACTIVATED") throw notFound("That invitation");
      if (!current) await assertSeats(tx, invite.tenantId, 1, false);

      /*
       * The person may already exist as an INVITED row — that is how an admin
       * inviting somebody shows them in the user list before they accept. So
       * this updates that row rather than creating a second one, and only
       * creates when there is nothing there.
       */
      const user = await tx.user.upsert({
        where: {
          tenantId_email: { tenantId: invite.tenantId, email: invite.email },
        },
        update: {
          firstName: input.firstName,
          lastName: input.lastName,
          passwordHash,
          status: "ACTIVE",
        },
        create: {
          tenantId: invite.tenantId,
          email: invite.email,
          firstName: input.firstName,
          lastName: input.lastName,
          passwordHash,
          role: invite.role,
          status: "ACTIVE",
          avatarUrl: null,
          department: null,
          location: null,
          hireDate: null,
          reduceMotion: false,
          theme: "system",
          leaderboardOptIn: true,
          notifyCourseAssigned: true,
          notifyDueSoon: true,
          notifyOverdue: true,
          notifySubmissionGraded: true,
          notifyCertificateEarned: true,
          notifyWeeklySummary: true,
          lastActiveAt: null,
        },
        select: { id: true },
      });

      await tx.invite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      return user.id;
    });

    await this.sessions.issue(response, request, {
      id: userId,
      tenantId: invite.tenantId,
    });

    return this.sessionFor(userId);
  }

  /** The bundle every authenticated screen is built from. */
  private async sessionFor(userId: string): Promise<Session> {
    const [userRow, tenantRow] = await Promise.all([
      this.prisma.scoped.user.findUniqueOrThrow({
        where: { id: userId },
        select: USER_SELECT,
      }),
      this.prisma.scoped.tenant.findUniqueOrThrow({
        where: { id: this.context.tenantId() },
        select: TENANT_SELECT,
      }),
    ]);

    return SessionSchema.parse({
      user: toUser(userRow),
      tenant: toTenant(tenantRow),
      permissions: permissionsFor({ id: userRow.id, role: userRow.role }),
      canViewAsLearner: canViewAsLearner(userRow.role),
    });
  }

  private async findLiveInvite(token: string) {
    const invite = await this.prisma.scoped.invite.findUnique({
      where: { tokenHash: sha256(token) },
      select: {
        id: true,
        tenantId: true,
        email: true,
        role: true,
        invitedById: true,
        expiresAt: true,
        acceptedAt: true,
      },
    });

    // Same shape as the reset token above: missing, already accepted and
    // expired are one answer.
    if (invite?.acceptedAt !== null || invite.expiresAt <= new Date()) {
      throw notFound("That invitation");
    }

    return invite;
  }
}

/**
 * Wrong email and wrong password are the same answer.
 *
 * Distinguishing them is the single most common way a sign-in form becomes a
 * tool for checking whether somebody works at a company.
 */
function signInFailed() {
  return unauthenticated();
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * A real argon2id hash of a value nothing will ever submit.
 *
 * Verified against when the account does not exist, purely so the response
 * takes the same time as a genuine failed attempt. Generated once at module
 * load rather than checked in, so it is obviously not a credential.
 */
export const DUMMY_HASH = buildDummyHash();

function buildDummyHash(): string {
  // Shape of a real argon2id digest with the parameters in ARGON2_OPTIONS.
  // verifyPassword returns false for it either way; what matters is that it
  // parses, so the work actually happens.
  const salt = randomBytes(16).toString("base64").replace(/=+$/, "");
  const digest = randomBytes(32).toString("base64").replace(/=+$/, "");
  return `$argon2id$v=19$m=19456,t=2,p=1$${salt}$${digest}`;
}

/**
 * Who a sign-in comes from, as the throttler sees it: `trust proxy` makes
 * this the client in front of the load balancer, not the load balancer. An
 * office behind one connection is one address.
 */
export function clientAddress(request: Request): string {
  return request.ip ?? "unknown";
}
