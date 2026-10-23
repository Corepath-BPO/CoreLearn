import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type CookieOptions, type Request, type Response } from "express";
import { SESSION_COOKIE } from "@corelearn/contracts";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type SessionContext } from "../tenancy/request-context.js";
import { permissionsFor } from "./permissions.js";

const DAY_MS = 86_400_000;

/**
 * Issuing, finding and revoking the thing a browser holds.
 *
 * The cookie carries 256 bits of randomness and nothing else — no user id, no
 * role, no expiry the client could edit. Everything true about a session lives
 * in the row, which is why signing out is a write rather than a hopeful
 * instruction to forget a token.
 *
 * The row stores a SHA-256 of the token, never the token. A database dump is
 * then a pile of hashes rather than a pile of working credentials. SHA-256
 * rather than argon2 deliberately: this is a value we generated with a CSPRNG,
 * so there is no dictionary to run against it and no reason to make every
 * request pay for a slow hash. The password, which a person chose, is the
 * thing that needs argon2id.
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Issues a session and sets the cookie.
   *
   * Always a new row. Reusing one across sign-ins would mean the token a
   * shared computer's previous user walked away with still worked.
   */
  async issue(
    response: Response,
    request: Request,
    user: { id: string; tenantId: string },
  ): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();

    await this.prisma.scoped.authSession.create({
      data: {
        userId: user.id,
        tenantId: user.tenantId,
        tokenHash: hash(token),
        // Trimmed: a header is client-controlled and unbounded, and this is
        // only ever shown back to the person as "Chrome on Windows".
        userAgent: request.headers["user-agent"]?.slice(0, 400) ?? null,
        ip: request.ip ?? null,
        expiresAt: new Date(now + this.env.SESSION_ABSOLUTE_TIMEOUT_DAYS * DAY_MS),
      },
    });

    response.cookie(SESSION_COOKIE, token, this.cookieOptions());
    return token;
  }

  /**
   * The session a request is carrying, if it is carrying a live one.
   *
   * Returns null for every kind of failure — no cookie, a forged one, an
   * expired one, one that was signed out, one belonging to a deactivated
   * person. The caller turns that into a single 401; distinguishing them in
   * the response would tell an attacker which tokens are real.
   */
  async resolve(request: Request): Promise<SessionContext | null> {
    const token = readCookie(request);
    if (!token) return null;

    const found = await this.prisma.scoped.authSession.findUnique({
      where: { tokenHash: hash(token) },
      select: {
        id: true,
        userId: true,
        tenantId: true,
        expiresAt: true,
        revokedAt: true,
        lastSeenAt: true,
        user: { select: { id: true, role: true, status: true } },
      },
    });

    // `scoped` already restricts this to the tenant the hostname resolved to,
    // so a cookie issued for one organisation finds nothing at another's
    // address rather than finding the wrong session.
    if (!found) return null;
    if (found.revokedAt !== null) return null;

    const now = new Date();
    if (found.expiresAt <= now) return null;

    const idleDeadline = new Date(
      found.lastSeenAt.getTime() + this.env.SESSION_IDLE_TIMEOUT_DAYS * DAY_MS,
    );
    if (idleDeadline <= now) return null;

    // Someone deactivated mid-session should stop being signed in, not on
    // their next sign-in attempt.
    if (found.user.status !== "ACTIVE") return null;

    await this.touch(found.id, found.lastSeenAt, now);

    return {
      sessionId: found.id,
      userId: found.userId,
      tenantId: found.tenantId,
      role: found.user.role,
      permissions: permissionsFor({ id: found.user.id, role: found.user.role }),
    };
  }

  /**
   * Moves the idle clock forward, at most once an hour.
   *
   * Writing on every request would turn every read of the API into a write,
   * and the value only matters at a resolution of days. An hour of drift on a
   * fourteen-day idle timeout is not worth a row update per request.
   */
  private async touch(sessionId: string, lastSeenAt: Date, now: Date): Promise<void> {
    if (now.getTime() - lastSeenAt.getTime() < 3_600_000) return;

    await this.prisma.scoped.authSession.update({
      where: { id: sessionId },
      data: { lastSeenAt: now },
    });
  }

  /** Signs out one browser. */
  async revoke(sessionId: string, response: Response): Promise<void> {
    await this.prisma.scoped.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    this.clear(response);
  }

  /**
   * Signs out everywhere. Used when a password changes — the point of
   * changing a password after it may have been seen is that the sessions
   * opened with it stop working.
   */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.scoped.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  clear(response: Response): void {
    // Same attributes as when it was set, minus maxAge. A cookie cleared with
    // different attributes is a cookie the browser keeps.
    const { maxAge: _maxAge, ...options } = this.cookieOptions();
    response.clearCookie(SESSION_COOKIE, options);
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,

      /*
       * Lax rather than Strict. The marketing site links into the app, and
       * Strict withholds the cookie on a cross-site top-level navigation —
       * which would land a signed-in person on the sign-in page, once, and
       * then work on refresh. That is a bug people report as "it logs me out
       * randomly".
       *
       * Lax still withholds it from cross-site POSTs and subrequests, which is
       * the CSRF protection being bought.
       */
      sameSite: "lax",

      // Never over plain HTTP outside development, where there is no TLS to
      // require.
      secure: this.env.NODE_ENV === "production",

      // Signed with SESSION_SECRET, so a mangled or invented cookie is
      // rejected before it costs a database lookup.
      signed: true,

      path: "/",
      domain: this.env.SESSION_COOKIE_DOMAIN || undefined,
      maxAge: this.env.SESSION_ABSOLUTE_TIMEOUT_DAYS * DAY_MS,
    };
  }
}

function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(request: Request): string | null {
  const signed: unknown = request.signedCookies[SESSION_COOKIE];
  if (typeof signed === "string" && signed.length > 0) return signed;
  return null;
}

/**
 * Constant-time string comparison, for the few places that compare a secret
 * that was not already turned into a database lookup.
 *
 * Exported here rather than reimplemented at each call site, because the
 * tempting version — `a === b` — leaks how much of a prefix matched.
 */
export function safeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
