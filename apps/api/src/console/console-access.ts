import { type ExecutionContext, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type StaffPermission } from "@corelearn/contracts";

import { ApiException, forbidden, unauthenticated } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { isConsoleHost } from "./console-host.js";
import {
  IS_STAFF_PUBLIC,
  REQUIRED_STAFF_PERMISSIONS,
  type ConsoleRequest,
} from "./console.decorators.js";
import { StaffSessionService } from "./staff-session.service.js";

/**
 * Who may reach a console route. The staff half of SessionGuard, which calls
 * this for every route marked as the console's.
 *
 * Three questions, in order: is this the console's address, is a member of
 * staff signed in, and does their role allow this. A route answers without
 * the second only if it says `@StaffPublic()` — signing in, and the links
 * that set a password — and nothing gets past the first.
 */
@Injectable()
export class ConsoleAccess {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: StaffSessionService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async authorize(execution: ExecutionContext): Promise<boolean> {
    const request = execution.switchToHttp().getRequest<ConsoleRequest>();

    // The same answer as a route that does not exist, because at any other
    // address it does not.
    if (!isConsoleHost(request.hostname, this.env.APP_BASE_DOMAIN)) {
      throw new ApiException(
        { code: "NOT_FOUND", message: "There is nothing at this address." },
        HttpStatus.NOT_FOUND,
      );
    }

    const targets = [execution.getHandler(), execution.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_STAFF_PUBLIC, targets);

    const staff = await this.sessions.resolve(request);
    if (staff) request.staff = staff;

    if (isPublic) return true;
    if (!staff) throw unauthenticated();

    const required = this.reflector.getAllAndOverride<StaffPermission[]>(
      REQUIRED_STAFF_PERMISSIONS,
      targets,
    );
    if (required && required.length > 0) {
      const allowed = required.some((permission) =>
        staff.permissions.includes(permission),
      );
      if (!allowed) throw forbidden();
    }

    return true;
  }
}
