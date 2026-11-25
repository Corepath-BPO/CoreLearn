import {
  applyDecorators,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { type Request } from "express";
import { type StaffPermission, type StaffRole } from "@corelearn/contracts";

import { unauthenticated } from "../common/api-error.js";

/**
 * How a route says it belongs to the console.
 *
 * The global SessionGuard reads this and hands the request to the staff guard
 * instead of looking for an organisation's session — so a console route is
 * refused unless a member of staff is signed in, exactly as every other route
 * is refused unless a user is. Use `ConsoleController` rather than `Controller`
 * and the marker cannot be forgotten; a controller under `console/` without it
 * has no organisation and no `@Public()`, so the guard refuses it outright.
 */
export const IS_CONSOLE = "corelearn:isConsole";

export function ConsoleController(path: string): ClassDecorator {
  return applyDecorators(
    Controller({ path: `console/${path}`, version: "1" }),
    SetMetadata(IS_CONSOLE, true),
  );
}

/** A console route that answers without a staff session: signing in, and the links. */
export const IS_STAFF_PUBLIC = "corelearn:isStaffPublic";
export const StaffPublic = () => SetMetadata(IS_STAFF_PUBLIC, true);

/**
 * A console route for somebody whose password was right and who has not yet
 * proved a second factor: the two-factor step itself, and nothing else. Every
 * other route treats such a session as no session at all (DECISIONS 260).
 */
export const ALLOWS_PENDING_STAFF = "corelearn:allowsPendingStaff";
export const AllowPendingStaff = () => SetMetadata(ALLOWS_PENDING_STAFF, true);

/** Requires one of these staff permissions. Any, not all — as with RequirePermission. */
export const REQUIRED_STAFF_PERMISSIONS = "corelearn:staffPermissions";
export const RequireStaffPermission = (...permissions: StaffPermission[]) =>
  SetMetadata(REQUIRED_STAFF_PERMISSIONS, permissions);

/** The member of staff a console request is from. */
export type StaffContext = {
  sessionId: string;
  staffId: string;
  email: string;
  name: string;
  role: StaffRole;
  /** The role as a person reads it, for the record of what they did. */
  roleName: string;
  permissions: readonly StaffPermission[];
  /** True until the second factor is proved; such a session has no permissions. */
  pending: boolean;
  /** Where the request came from, for the same record. */
  ip: string | null;
  userAgent: string | null;
};

export type ConsoleRequest = Request & { staff?: StaffContext };

/**
 * The signed-in member of staff, handed to a controller method.
 *
 * Passed down as an argument rather than carried in the request context: that
 * context is an organisation's, and the console has none.
 */
export const CurrentStaff = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffContext => {
    const staff = context.switchToHttp().getRequest<ConsoleRequest>().staff;
    // Only reachable on a route marked StaffPublic that asked for one anyway.
    if (!staff) throw unauthenticated();
    return staff;
  },
);

/** The same, or null: for the public routes that answer differently when somebody is part-way in. */
export const OptionalStaff = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffContext | null =>
    context.switchToHttp().getRequest<ConsoleRequest>().staff ?? null,
);
