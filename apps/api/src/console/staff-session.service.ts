import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type CookieOptions, type Request, type Response } from "express";
import { STAFF_SESSION_COOKIE, staffPermissionsFor } from "@corelearn/contracts";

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
 * The staff session: SessionService's twin, for the console.
 *
 * The same construction — a random token in a signed, http-only cookie, its
 * SHA-256 in the row, signing out as a write — against the staff tables, and
 * under a cookie name of its own so neither kind of session can be taken for
 * the other.
 */
@Injectable()
export class StaffSessionService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  async issue(response: Response, request: Request, staffId: string): Promise<void> {
    const token = randomBytes(32).toString("base64url");
    const now = new Date();

    await this.prisma.console(async (tx) => {
      await tx.staffSession.create({
        data: {
          staffId,
          tokenHash: hash(token),
          userAgent: request.headers["user-agent"]?.slice(0, 400) ?? null,
          ip: request.ip ?? null,
          expiresAt: new Date(now.getTime() + ABSOLUTE_MS),
        },
      });
      await tx.staff.update({ where: { id: staffId }, data: { lastActiveAt: now } });
    });

    response.cookie(STAFF_SESSION_COOKIE, token, this.cookieOptions());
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
          lastSeenAt: true,
          staff: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              role: true,
              status: true,
            },
          },
        },
      });

      if (!found) return null;
      if (found.revokedAt !== null) return null;

      const now = new Date();
      if (found.expiresAt <= now) return null;
      if (found.lastSeenAt.getTime() + IDLE_MS <= now.getTime()) return null;

      // Deactivated mid-session stops working now, not at the next sign-in.
      if (found.staff.status !== "ACTIVE") return null;

      // At most once an hour, as with an organisation's sessions.
      if (now.getTime() - found.lastSeenAt.getTime() >= HOUR_MS) {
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
        // Worked out from the role on every request, so changing somebody's
        // role changes what their open session may do at once.
        permissions: staffPermissionsFor(found.staff.role),
      };
    });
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
