export {
  assertNotPrivileged,
  createAppClient,
  createOwnerClient,
  type PrismaClientOptions,
} from "./client";

export { ARGON2_OPTIONS, hashPassword, needsRehash, verifyPassword } from "./password";

export {
  forTenant,
  resolveTenantBySlug,
  verifyCertificateByCode,
  withTenantTransaction,
  type CertificateVerificationRow,
  type TenantClient,
} from "./tenant";

/*
 * Re-exported so the API has one import for the database rather than two, and
 * so nothing outside this package ever reaches for @prisma/client directly —
 * which is what keeps `createAppClient` the only way a client gets built.
 */
export { Prisma, PrismaClient } from "@prisma/client";
export type {
  ActivityAction,
  ActivityTargetType,
  BadgeIconKey,
  CompletionRule,
  CourseStatus,
  CourseVisibility,
  EnrollmentSource,
  EnrollmentStatus,
  FeedbackMode,
  NotificationType,
  PointsReason,
  QuestionType,
  Role,
  SubmissionEventKind,
  SubmissionStatus,
  ThemePreference,
  UnitProgressStatus,
  UnitType,
  UserStatus,
} from "@prisma/client";
