import { DEFAULT_CERTIFICATE_FIELDS } from "@corelearn/contracts";

/**
 * What a new organisation starts with: the product's own colour and the same
 * settings the seeded organisation has. An administrator changes any of it
 * under Settings. Shared by sign-up and `org:create`.
 */
export const ORGANISATION_DEFAULTS = {
  productName: null,
  logoUrl: null,
  markUrl: null,
  brandColor: "#7bc043",
  weeklyGoalMinutes: 90,
  gamificationEnabled: true,
  leaderboardsEnabled: true,
  selfEnrolmentEnabled: true,
  certificateExpiryRemindersDays: 30,
} as const;

/**
 * The certificate template a new organisation starts with, so its first
 * course can award a certificate without anybody making one first. It never
 * expires; an administrator changes that under Certificates.
 */
export const DEFAULT_CERTIFICATE_TEMPLATE = {
  name: "Certificate of completion",
  backgroundUrl: null,
  fields: DEFAULT_CERTIFICATE_FIELDS,
  expiresAfterDays: null,
};
