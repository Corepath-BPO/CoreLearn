import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type CookieOptions, type Request, type Response } from "express";
import {
  STAFF_ROLE_LABEL,
  STAFF_SESSION_COOKIE,
  StaffSessionInfoSchema,
  resolveStaffPermissions,
  type StaffSessionInfo,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { iso } from "../common/mappers.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type StaffContext } from "./console.decorators.js";

const HOUR_MS = 3_600_000;

/**
 * Shorter than an organisation's sessions, on purpose: this cookie opens
 * every organisation at once. A working week at most, and a day unused.
 */
const ABSOLUTE_MS = 7 * 24 * HOUR_MS;
const IDLE_MS = 24 * HOUR_MS;

/**
 * How long a session may wait for its second factor. Long enough to find a
 * phone or set an authenticator up; short enough that a password typed on a
 * borrowed machine does not leave a half-open door behind it.
 */
const PENDING_MS = 15 * 60_000;

/**
 * The staff session: SessionService's twin, for the console.
 *
 * The same construction — a random token in a signed, http-only cookie, its
 * SHA-256 in the row, signing out as a write — against the staff tables, and
 * under a cookie name of its own so neither kind of session can be taken for
 * the other.
 *
 * One thing it has that the other does not: a session starts *pending*. The
 * right password earns a row with no `verifiedAt`, which ConsoleAccess lets
 * through to the two-factor step and nowhere else. Proving the second factor
 * is what stamps it (DECISIONS 260).
 */
@Injectable()
export class StaffSessionService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  /** A new, pending session: the password was right and nothing else has been. */
  async issue(response: Response, request: Request, staffId: string): Promise<void> {
    const token = randomBytes(32).toString("base64url");
    const now = new Date();

    await this.prisma.console((tx) =>
      tx.staffSession.create({
        data: {
          staffId,
          tokenHash: hash(token),
          userAgent: userAgentOf(request),
          ip: request.ip ?? null,
          expiresAt: new Date(now.getTime() + ABSOLUTE_MS),
        },
      }),
    );

    response.cookie(STAFF_SESSION_COOKIE, token, this.cookieOptions());
  }

  /** The second factor is proved: from here the session opens the console. */
  async verify(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
    const now = new Date();
    const session = await tx.staffSession.update({
      where: { id: sessionId },
      data: { verifiedAt: now, lastSeenAt: now },
      select: { staffId: true },
    });
    await tx.staff.update({
      where: { id: session.staffId },
      data: { lastActiveAt: now },
    });
  }

  /** Back to pending, for somebody moving their authenticator to a new phone. */
  async unverify(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
    await tx.staffSession.update({
      where: { id: sessionId },
      data: { verifiedAt: null, lastSeenAt: new Date() },
    });
  }

  /** The member of staff a request is from, or null for every kind of no. */
  async resolve(request: Request): Promise<StaffContext | null> {
    const signed: unknown = request.signedCookies[STAFF_SESSION_COOKIE];
    if (typeof signed !== "string" || signed.length === 0) return null;

    return this.prisma.console(async (tx) => {
      const found = await tx.staffSession.findUnique({
        where: { tokenHash: hash(signed) },
        select: {
          id: true,
          expiresAt: true,
          revokedAt: true,
          verifiedAt: true,
          lastSeenAt: true,
          staff: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              role: true,
              status: true,
              customRole: { select: { name: true, permissions: true } },
            },
          },
        },
      });

      if (!found) return null;
      if (found.revokedAt !== null) return null;

      const now = new Date();
      if (found.expiresAt <= now) return null;

      const pending = found.verifiedAt === null;
      const idleFor = pending ? PENDING_MS : IDLE_MS;
      if (found.lastSeenAt.getTime() + idleFor <= now.getTime()) return null;

      // Deactivated mid-session stops working now, not at the next sign-in.
      if (found.staff.status !== "ACTIVE") return null;

      // At most once an hour, as with an organisation's sessions; and never
      // for a pending one, whose clock is the fifteen minutes it started with.
      if (!pending && now.getTime() - found.lastSeenAt.getTime() >= HOUR_MS) {
        await tx.staffSession.update({
          where: { id: found.id },
          data: { lastSeenAt: now },
        });
        await tx.staff.update({
          where: { id: found.staff.id },
          data: { lastActiveAt: now },
        });
      }

      return {
        sessionId: found.id,
        staffId: found.staff.id,
        email: found.staff.email,
        name: `${found.staff.firstName} ${found.staff.lastName}`.trim(),
        role: found.staff.role,
        roleName: found.staff.customRole?.name ?? STAFF_ROLE_LABEL[found.staff.role],
        // Worked out on every request, so changing somebody's role, or what
        // their role allows, changes what their open session may do at once.
        // A pending session may do nothing at all.
        permissions: pending
          ? []
          : resolveStaffPermissions(
              found.staff.role,
              found.staff.customRole?.permissions,
            ),
        pending,
        ip: request.ip ?? null,
        userAgent: userAgentOf(request),
      };
    });
  }

  /** Somebody's live, verified sessions, newest first. */
  async list(
    tx: Prisma.TransactionClient,
    staffId: string,
    currentSessionId: string | null,
  ): Promise<StaffSessionInfo[]> {
    const now = new Date();
    const rows = await tx.staffSession.findMany({
      where: {
        staffId,
        revokedAt: null,
        verifiedAt: { not: null },
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - IDLE_MS) },
      },
      select: { id: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true },
      orderBy: { lastSeenAt: "desc" },
    });
    return rows.map((row) =>
      StaffSessionInfoSchema.parse({
        id: row.id,
        current: row.id === currentSessionId,
        userAgent: row.userAgent,
        ip: row.ip,
        createdAt: iso(row.createdAt),
        lastSeenAt: iso(row.lastSeenAt),
      }),
    );
  }

  async revoke(sessionId: string, response: Response): Promise<void> {
    await this.prisma.console((tx) =>
      tx.staffSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    );
    this.clear(response);
  }

  /** Ends somebody's sessions: all of them, or all but one. Returns how many. */
  async revokeAll(
    tx: Prisma.TransactionClient,
    staffId: string,
    options: { except?: string } = {},
  ): Promise<number> {
    const ended = await tx.staffSession.updateMany({
      where: {
        staffId,
        revokedAt: null,
        ...(options.except ? { id: { not: options.except } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return ended.count;
  }

  clear(response: Response): void {
    const { maxAge: _maxAge, ...options } = this.cookieOptions();
    response.clearCookie(STAFF_SESSION_COOKIE, options);
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      // Lax, for the reason SessionService gives: Strict would land somebody
      // following a link from their email on the sign-in page, signed in.
      sameSite: "lax",
      secure: this.env.NODE_ENV === "production",
      signed: true,
      path: "/",
      // No domain, whatever SESSION_COOKIE_DOMAIN says: this cookie is the
      // console host's and is never sent to an organisation's address.
      maxAge: ABSOLUTE_MS,
    };
  }
}

function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Trimmed: a header is client-controlled and unbounded. */
function userAgentOf(request: Request): string | null {
  return request.headers["user-agent"]?.slice(0, 400) ?? null;
}
