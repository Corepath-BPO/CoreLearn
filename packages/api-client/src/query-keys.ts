import type {
  CatalogParams,
  CertificateListParams,
  CourseListParams,
  EnrollmentListParams,
  GradingQueueParams,
  LeaderboardPeriod,
  LeaderboardScope,
  MyLearningParams,
  ReportRange,
  UserListParams,
} from "@corelearn/contracts";

import { API_RESOURCES, type ApiResource } from "./resources";

/** Root segment, so every CoreLearn key can be invalidated in one call. */
export const QUERY_KEY_ROOT = "corelearn" as const;

/**
 * The query-key factory.
 *
 * Keys are built here rather than inline at call sites so invalidation can be
 * coarse or precise on purpose: `queryKeys.resource("courses")` invalidates
 * everything course-shaped, while `queryKeys.courses.detail(slug)` touches one
 * course. Params are part of the key, so two filtered lists never share a
 * cache entry.
 */
export const queryKeys = {
  all: [QUERY_KEY_ROOT] as const,
  resource: (resource: ApiResource) => [QUERY_KEY_ROOT, resource] as const,

  signup: {
    availability: (slug: string) =>
      [QUERY_KEY_ROOT, "signup", "availability", slug] as const,
  },

  auth: {
    session: () => [QUERY_KEY_ROOT, "auth", "session"] as const,
    invitePreview: (token: string) => [QUERY_KEY_ROOT, "auth", "invite", token] as const,
  },

  me: {
    home: () => [QUERY_KEY_ROOT, "me", "home"] as const,
    learning: (params?: MyLearningParams) =>
      [QUERY_KEY_ROOT, "me", "learning", params ?? {}] as const,
  },

  courses: {
    list: (params?: CourseListParams) =>
      [QUERY_KEY_ROOT, "courses", "list", params ?? {}] as const,
    catalog: (params?: CatalogParams) =>
      [QUERY_KEY_ROOT, "courses", "catalog", params ?? {}] as const,
    /** Under the catalogue's key, so whatever refreshes the catalogue refreshes this. */
    catalogLevels: () => [QUERY_KEY_ROOT, "courses", "catalog", "levels"] as const,
    categories: () => [QUERY_KEY_ROOT, "courses", "categories"] as const,
    allCategories: () => [QUERY_KEY_ROOT, "courses", "categories", "all"] as const,
    stagesAndLevels: () => [QUERY_KEY_ROOT, "courses", "stages-and-levels"] as const,
    detail: (slug: string) => [QUERY_KEY_ROOT, "courses", "detail", slug] as const,
    byId: (courseId: string) => [QUERY_KEY_ROOT, "courses", "by-id", courseId] as const,
    outline: (courseId: string) =>
      [QUERY_KEY_ROOT, "courses", "outline", courseId] as const,
    publishCheck: (courseId: string) =>
      [QUERY_KEY_ROOT, "courses", "publish-check", courseId] as const,
    deleteCheck: (courseId: string) =>
      [QUERY_KEY_ROOT, "courses", "delete-check", courseId] as const,
  },

  surveys: {
    results: (unitId: string) => [QUERY_KEY_ROOT, "surveys", "results", unitId] as const,
  },

  enrollments: {
    list: (params?: EnrollmentListParams) =>
      [QUERY_KEY_ROOT, "enrollments", "list", params ?? {}] as const,
    forCourse: (courseSlug: string) =>
      [QUERY_KEY_ROOT, "enrollments", "course", courseSlug] as const,
  },

  progress: {
    unit: (courseSlug: string, unitId: string) =>
      [QUERY_KEY_ROOT, "progress", courseSlug, unitId] as const,
  },

  quizzes: {
    forLearner: (quizId: string) => [QUERY_KEY_ROOT, "quizzes", quizId] as const,
    forAuthor: (quizId: string) => [QUERY_KEY_ROOT, "quizzes", quizId, "author"] as const,
    attempts: (quizId: string) =>
      [QUERY_KEY_ROOT, "quizzes", quizId, "attempts"] as const,
    markingQueue: () => [QUERY_KEY_ROOT, "quizzes", "marking"] as const,
    /*
     * The verdicts on answers an open attempt has already had checked. Kept
     * outside `["quizzes", quizId]` on purpose: refreshing the attempts after
     * a submit must not ask for them again, because checking an answer on a
     * submitted attempt is refused.
     */
    checkedAnswers: (quizId: string, attemptId: string | null) =>
      [QUERY_KEY_ROOT, "quiz-checks", quizId, attemptId] as const,
  },

  files: {
    details: (fileId: string) => [QUERY_KEY_ROOT, "files", fileId] as const,
  },

  assignments: {
    detail: (assignmentId: string) =>
      [QUERY_KEY_ROOT, "assignments", assignmentId] as const,
    mySubmission: (assignmentId: string) =>
      [QUERY_KEY_ROOT, "assignments", assignmentId, "submission"] as const,
    gradingQueue: (params?: GradingQueueParams) =>
      [QUERY_KEY_ROOT, "assignments", "grading", params ?? {}] as const,
  },

  paths: {
    list: () => [QUERY_KEY_ROOT, "paths", "list"] as const,
    detail: (slug: string) => [QUERY_KEY_ROOT, "paths", "detail", slug] as const,
    byId: (pathId: string) => [QUERY_KEY_ROOT, "paths", "by-id", pathId] as const,
  },

  certificates: {
    mine: () => [QUERY_KEY_ROOT, "certificates", "mine"] as const,
    detail: (id: string) => [QUERY_KEY_ROOT, "certificates", id] as const,
    verify: (code: string) => [QUERY_KEY_ROOT, "certificates", "verify", code] as const,
    list: (params?: CertificateListParams) =>
      [QUERY_KEY_ROOT, "certificates", "list", params ?? {}] as const,
    templates: () => [QUERY_KEY_ROOT, "certificates", "templates"] as const,
  },

  gamification: {
    summary: () => [QUERY_KEY_ROOT, "gamification", "summary"] as const,
    leaderboard: (scope: LeaderboardScope, period: LeaderboardPeriod) =>
      [QUERY_KEY_ROOT, "gamification", "leaderboard", scope, period] as const,
    badges: () => [QUERY_KEY_ROOT, "gamification", "badges"] as const,
    levels: () => [QUERY_KEY_ROOT, "gamification", "levels"] as const,
  },

  notes: {
    list: () => [QUERY_KEY_ROOT, "notes", "list"] as const,
    forUnit: (unitId: string) => [QUERY_KEY_ROOT, "notes", "unit", unitId] as const,
  },

  notifications: {
    list: () => [QUERY_KEY_ROOT, "notifications", "list"] as const,
    unreadCount: () => [QUERY_KEY_ROOT, "notifications", "unread"] as const,
  },

  users: {
    list: (params?: UserListParams) =>
      [QUERY_KEY_ROOT, "users", "list", params ?? {}] as const,
    detail: (userId: string) => [QUERY_KEY_ROOT, "users", "detail", userId] as const,
    seats: () => [QUERY_KEY_ROOT, "users", "seats"] as const,
  },

  groups: {
    list: () => [QUERY_KEY_ROOT, "groups", "list"] as const,
    detail: (groupId: string) => [QUERY_KEY_ROOT, "groups", "detail", groupId] as const,
  },

  reports: {
    dashboard: () => [QUERY_KEY_ROOT, "reports", "dashboard"] as const,
    courseCompletion: (range: ReportRange) =>
      [QUERY_KEY_ROOT, "reports", "course-completion", range] as const,
    learnerProgress: (range: ReportRange) =>
      [QUERY_KEY_ROOT, "reports", "learner-progress", range] as const,
  },

  settings: {
    tenant: () => [QUERY_KEY_ROOT, "settings", "tenant"] as const,
    organisation: () => [QUERY_KEY_ROOT, "settings", "organisation"] as const,
  },
} as const;

export { API_RESOURCES, type ApiResource };
