import { SetMetadata } from "@nestjs/common";
import { type Permission } from "@corelearn/contracts";

/**
 * Routes are guarded unless they say otherwise.
 *
 * The guard is registered globally and `@Public()` is the opt-out, rather than
 * `@Auth()` being the opt-in. The difference matters: with an opt-in, a new
 * endpoint written by somebody in a hurry is unprotected and nothing says so.
 * With an opt-out, the same endpoint is protected and the mistake is a 401
 * during development rather than an open door in production.
 */
export const IS_PUBLIC = "corelearn:isPublic";
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Requires one of the permissions `/auth/me` reports.
 *
 * Subject-level, matching the list the UI hides buttons from. Anything that
 * depends on the particular object — an instructor editing a course they do
 * not teach — is checked in the service with the CASL ability, because only
 * the service has the object.
 */
export const REQUIRED_PERMISSIONS = "corelearn:permissions";
export const RequirePermission = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);
