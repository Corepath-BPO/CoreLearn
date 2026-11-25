export {
  assertNotPrivileged,
  createAppClient,
  createOwnerClient,
  type PrismaClientOptions,
} from "./client";

export { ARGON2_OPTIONS, hashPassword, needsRehash, verifyPassword } from "./password";

export { leaveConsoleForTenant, withConsoleTransaction } from "./console";

export { readWebsitePricing, type WebsitePricingRow } from "./pricing";

export {
  confirmSignupRequest,
  createSignupRequest,
  type ConfirmedSignupRequest,
  type NewSignupRequest,
} from "./signup";

export {
  findMemberships,
  forTenant,
  listTenants,
  resolveTenantBySlug,
  verifyCertificateByCode,
  withTenantTransaction,
  type CertificateVerificationRow,
  type ResolvedTenant,
  type TenantClient,
} from "./tenant";

/*
 * Re-exported so the API has one import for the database rather than two, and
 * so nothing outside this package ever reaches for the generated client
 * directly — which is what keeps `createAppClient` the only way a client gets
 * built.
 *
 * Since Prisma 7's `prisma-client` generator, that client is src/generated/
 * rather than node_modules/@prisma/client: untracked, rebuilt by
 * `prisma generate`, and compiled into dist alongside everything else here.
 * Nothing outside the package could import it by name even if it wanted to.
 */
export { Prisma, PrismaClient } from "./generated/prisma/client";
export type {
  ActivityAction,
  ActivityTargetType,
  BadgeIconKey,
  CompletionRule,
  CourseStatus,
  CourseVisibility,
  EmailKind,
  EmailStatus,
  EnrollmentSource,
  EnrollmentStatus,
  FeedbackMode,
  FilePurpose,
  NotificationType,
  PointsReason,
  QuestionType,
  Role,
  SignupDecision,
  StaffRole,
  StaffStatus,
  SubmissionEventKind,
  SubmissionStatus,
  TenantStatus,
  ThemePreference,
  UnitProgressStatus,
  UnitType,
  UserStatus,
} from "./generated/prisma/client";
