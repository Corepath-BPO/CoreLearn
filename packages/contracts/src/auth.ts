import { z } from "zod";

import { EmailSchema, IdSchema } from "./primitives";
import { TenantSchema, UserSchema } from "./org";

/**
 * Auth and authorization.
 *
 * `/auth/me` returns the role *and* an explicit permission list. The UI hides
 * or disables actions from that list; the API enforces it with CASL in phase
 * 2. The UI is never the security boundary — this list exists so the interface
 * does not offer people buttons that will fail.
 */

export const PermissionSchema = z.enum([
  "course:create",
  "course:edit",
  "course:publish",
  "course:delete",
  "path:manage",
  "user:invite",
  "user:edit",
  "user:deactivate",
  "group:manage",
  "enrollment:manage",
  "submission:grade",
  "report:view",
  "report:export",
  "certificate:manage",
  "gamification:manage",
  "settings:manage",
]);
export type Permission = z.infer<typeof PermissionSchema>;

/**
 * The name of the cookie a session lives in.
 *
 * Not a shape, but a contract all the same: the API sets it and the webapp's
 * proxy looks for it before deciding whether to send somebody to sign in. If
 * the two ever disagreed, nothing would fail loudly — every signed-in person
 * would simply be bounced to the sign-in page on every load. So both import
 * it from here.
 */
export const SESSION_COOKIE = "corelearn.sid";

/**
 * Sent by the instructor area with every request, as `TEACHING_VIEW`.
 *
 * It only ever narrows: an administrator who has switched to the instructor
 * view sees the courses they teach rather than everybody's. An instructor's
 * requests are limited to their own courses whether it is sent or not —
 * except on what learners browse too, the paths list, which it narrows to
 * the paths they made. See docs/DECISIONS.md 216.
 */
export const VIEW_HEADER = "X-CoreLearn-View";
export const TEACHING_VIEW = "teaching";

/** What every authenticated screen is built from. */
export const SessionSchema = z.object({
  user: UserSchema,
  tenant: TenantSchema,
  permissions: z.array(PermissionSchema),
  /** Admins and instructors can drop into the learner view at any time. */
  canViewAsLearner: z.boolean(),
});
export type Session = z.infer<typeof SessionSchema>;

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, "Enter your password"),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({ email: EmailSchema });
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z
  .object({
    token: z.string().min(1, "This reset link is missing its token. Request a new one."),
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string().min(1, "Type the password again to confirm it"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Those passwords do not match",
    path: ["confirmPassword"],
  });
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const AcceptInviteRequestSchema = z
  .object({
    token: z.string().min(1, "This invite link is missing its token. Ask for a new one."),
    firstName: z.string().min(1, "Enter your first name"),
    lastName: z.string().min(1, "Enter your last name"),
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string().min(1, "Type the password again to confirm it"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Those passwords do not match",
    path: ["confirmPassword"],
  });
export type AcceptInviteRequest = z.infer<typeof AcceptInviteRequestSchema>;

/** Shown on the invite screen before the person has an account. */
export const InvitePreviewSchema = z.object({
  email: EmailSchema,
  organizationName: z.string().min(1),
  invitedByName: z.string().min(1),
  tenantId: IdSchema,
});
export type InvitePreview = z.infer<typeof InvitePreviewSchema>;

export function hasPermission(
  session: Pick<Session, "permissions">,
  permission: Permission,
): boolean {
  return session.permissions.includes(permission);
}
