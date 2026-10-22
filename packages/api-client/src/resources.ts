/**
 * The resource groups the ApiClient interface is split into.
 *
 * Screens never import a client directly — they call TanStack Query hooks,
 * which call the client that the ApiClientProvider supplied. In phase 1 that
 * is MockApiClient; in phase 2 HttpApiClient replaces it behind the same
 * interface, so no screen changes when the real API lands.
 */
export const API_RESOURCES = [
  "auth",
  "me",
  "courses",
  "enrollments",
  "progress",
  "quizzes",
  "assignments",
  "paths",
  "certificates",
  "gamification",
  "notes",
  "notifications",
  "users",
  "groups",
  "reports",
  "settings",
  "files",
  "signup",
] as const;

export type ApiResource = (typeof API_RESOURCES)[number];
