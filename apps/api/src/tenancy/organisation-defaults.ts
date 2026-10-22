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
