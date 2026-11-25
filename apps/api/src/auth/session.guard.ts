import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type Request } from "express";
import { type Permission } from "@corelearn/contracts";

import { forbidden, unauthenticated } from "../common/api-error.js";
import { ConsoleAccess } from "../console/console-access.js";
import { IS_CONSOLE } from "../console/console.decorators.js";
import { RequestContext } from "../tenancy/request-context.js";
import { IS_PUBLIC, REQUIRED_PERMISSIONS } from "./auth.decorators.js";
import { SessionService } from "./session.service.js";

/**
 * Resolves the session, and refuses the request if there isn't one.
 *
 * Registered globally, so every route is behind it unless marked `@Public()`.
 * It runs inside the context the tenant middleware opened, which is what lets
 * it attach the session to that same context for services to read.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly context: RequestContext,
    private readonly console: ConsoleAccess,
  ) {}

  async canActivate(execution: ExecutionContext): Promise<boolean> {
    /*
     * The console's routes belong to CoreLearn's staff rather than to an
     * organisation's people: a different table, a different cookie, a
     * different list of permissions. Handed over whole, before anything here
     * looks for a user's session. See docs/DECISIONS.md 228.
     */
    const isConsole = this.reflector.getAllAndOverride<boolean>(IS_CONSOLE, [
      execution.getHandler(),
      execution.getClass(),
    ]);
    if (isConsole) return this.console.authorize(execution);

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      execution.getHandler(),
      execution.getClass(),
    ]);

    /*
     * No organisation, no session to look for: sessions belong to one. Only
     * the routes the tenant middleware leaves out get here — health, signing
     * up and the bare domain's sign-in — and they are public. Anything else
     * that did would be refused rather than resolved against nothing.
     */
    if (this.context.peek() === null) {
      if (isPublic) return true;
      throw unauthenticated();
    }

    const request = execution.switchToHttp().getRequest<Request>();
    const session = await this.sessions.resolve(request);

    if (session) {
      // Attached even on a public route: /auth/me is public in the sense that
      // it must answer without a session, and it needs to know when there is
      // one. Same for a catalog page that highlights what you are enrolled on.
      this.context.setSession(session);
    }

    if (isPublic) return true;
    if (!session) throw unauthenticated();

    this.requirePermissions(execution, session.permissions);

    return true;
  }

  private requirePermissions(
    execution: ExecutionContext,
    held: readonly Permission[],
  ): void {
    const required = this.reflector.getAllAndOverride<Permission[]>(
      REQUIRED_PERMISSIONS,
      [execution.getHandler(), execution.getClass()],
    );

    if (!required || required.length === 0) return;

    // Any, not all. A route listing courses is reachable by somebody who can
    // edit them or by somebody who can only publish them, and demanding both
    // would lock out people the product intends to let in.
    const allowed = required.some((permission) => held.includes(permission));
    if (!allowed) throw forbidden();
  }
}
