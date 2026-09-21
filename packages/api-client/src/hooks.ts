"use client";

import { useEffect } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  AcceptInviteRequest,
  AdminDashboard,
  Assignment,
  CatalogParams,
  Certificate,
  CertificateVerification,
  CourseDetail,
  CourseListParams,
  CourseOutline,
  CourseSummary,
  CreateNoteRequest,
  EnrolledCourse,
  Enrollment,
  ForgotPasswordRequest,
  GamificationSummary,
  GradeSubmissionRequest,
  Group,
  InvitePreview,
  LeaderboardPeriod,
  LeaderboardScope,
  LearnerHome,
  LearningPath,
  LoginRequest,
  MyLearningParams,
  Note,
  NoteWithContext,
  Notification,
  Paginated,
  PathDetail,
  PlayerUnit,
  QuestionResult,
  QuizAnswer,
  QuizAttempt,
  QuizForLearner,
  RecordProgressRequest,
  ReportRange,
  ResetPasswordRequest,
  Session,
  Submission,
  SubmitAssignmentRequest,
  Tenant,
  UserListParams,
  User,
  UserPreferences,
} from "@corelearn/contracts";

import { useApiClient } from "./provider";
import { QUERY_KEY_ROOT, queryKeys } from "./query-keys";

/**
 * The hooks screens actually use.
 *
 * Components talk to these and never to a client directly, which is what keeps
 * the swap to HttpApiClient invisible. Mutations invalidate the keys their
 * change actually affects rather than blowing the whole cache away — a
 * completed lesson changes home, my learning and that course, not the user
 * list.
 */

/* ---- auth -------------------------------------------------------------- */

export function useSession(): UseQueryResult<Session> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.auth.session(),
    queryFn: () => api.auth.me(),
    // The shell needs this everywhere; refetching it constantly is wasteful.
    staleTime: 5 * 60_000,
  });
}

export function useInvitePreview(token: string): UseQueryResult<InvitePreview> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.auth.invitePreview(token),
    queryFn: () => api.auth.invitePreview(token),
    enabled: token.length > 0,
    retry: false,
  });
}

/**
 * Signing in replaces the whole session, so the cache is cleared rather than
 * invalidated: anything fetched as the previous person is not stale, it is
 * somebody else's data.
 */
export function useLogin(): UseMutationResult<Session, Error, LoginRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LoginRequest) => api.auth.login(input),
    onSuccess: (session) => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.session(), session);
    },
  });
}

export function useLogout(): UseMutationResult<void, Error, void> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.auth.logout(),
    onSuccess: () => {
      queryClient.clear();
    },
  });
}

export function useForgotPassword(): UseMutationResult<
  void,
  Error,
  ForgotPasswordRequest
> {
  const api = useApiClient();
  return useMutation({ mutationFn: (input) => api.auth.forgotPassword(input) });
}

export function useResetPassword(): UseMutationResult<void, Error, ResetPasswordRequest> {
  const api = useApiClient();
  return useMutation({ mutationFn: (input) => api.auth.resetPassword(input) });
}

export function useAcceptInvite(): UseMutationResult<
  Session,
  Error,
  AcceptInviteRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AcceptInviteRequest) => api.auth.acceptInvite(input),
    onSuccess: (session) => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.session(), session);
    },
  });
}

/* ---- learner ----------------------------------------------------------- */

export function useLearnerHome(): UseQueryResult<LearnerHome> {
  const api = useApiClient();
  return useQuery({ queryKey: queryKeys.me.home(), queryFn: () => api.me.home() });
}

export function useMyLearning(
  params?: MyLearningParams,
): UseQueryResult<Paginated<EnrolledCourse>> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.me.learning(params),
    queryFn: () => api.me.learning(params),
  });
}

export function useCatalog(
  params?: CatalogParams,
): UseQueryResult<Paginated<CourseSummary>> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.catalog(params),
    queryFn: () => api.courses.catalog(params),
  });
}

export function useCourseCategories(): UseQueryResult<string[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.categories(),
    queryFn: () => api.courses.categories(),
    staleTime: 10 * 60_000,
  });
}

export function useCourse(slug: string): UseQueryResult<CourseDetail> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.detail(slug),
    queryFn: () => api.courses.bySlug(slug),
    enabled: slug.length > 0,
  });
}

export function useCourseOutline(courseId: string): UseQueryResult<CourseOutline> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.outline(courseId),
    queryFn: () => api.courses.outline(courseId),
    enabled: courseId.length > 0,
  });
}

export function useEnrollmentForCourse(
  courseSlug: string,
): UseQueryResult<EnrolledCourse | null> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.enrollments.forCourse(courseSlug),
    queryFn: () => api.enrollments.forCourse(courseSlug),
    enabled: courseSlug.length > 0,
  });
}

export function usePlayerUnit(
  courseSlug: string,
  unitId: string,
): UseQueryResult<PlayerUnit> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.progress.unit(courseSlug, unitId),
    queryFn: () => api.progress.unit(courseSlug, unitId),
    enabled: courseSlug.length > 0 && unitId.length > 0,
  });
}

/**
 * Warms the cache for the lesson after this one.
 *
 * Next is where almost everyone goes next, and moving between lessons is a
 * full route change, so paying for that fetch while the learner is still
 * reading turns the transition from a skeleton into nothing at all. Passing
 * `null` — on the last unit of a course — fetches nothing.
 */
export function usePrefetchPlayerUnit(courseSlug: string, unitId: string | null): void {
  const api = useApiClient();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!courseSlug || !unitId) return;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.progress.unit(courseSlug, unitId),
      queryFn: () => api.progress.unit(courseSlug, unitId),
    });
  }, [api, courseSlug, queryClient, unitId]);
}

/* ---- learner mutations -------------------------------------------------- */

/**
 * Everything a *completion* changes.
 *
 * The player's own query and the outline are in here deliberately: without
 * them, finishing a lesson updates the store and leaves the screen you are
 * looking at showing the old state. Both are matched by key prefix, so the
 * outline for any course and the player for any unit are covered without
 * threading ids through.
 */
function completionKeys(courseSlug: string) {
  return [
    queryKeys.me.home(),
    queryKeys.me.learning(),
    queryKeys.enrollments.forCourse(courseSlug),
    queryKeys.courses.detail(courseSlug),
    [QUERY_KEY_ROOT, "courses", "outline"],
    [QUERY_KEY_ROOT, "progress"],
  ];
}

/**
 * Reports a playback position.
 *
 * Deliberately invalidates nothing. A position report changes no derived
 * value — not progress percent, not minutes remaining, not status — and this
 * fires every few seconds while a video plays, so invalidating here would
 * refetch the whole home page on a timer and fight the player for the
 * position it just reported.
 */
export function useRecordProgress(
  _courseSlug: string,
): UseMutationResult<Enrollment, Error, RecordProgressRequest> {
  const api = useApiClient();

  return useMutation({
    mutationFn: (input: RecordProgressRequest) => api.progress.record(input),
  });
}

export function useCompleteUnit(courseSlug: string) {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RecordProgressRequest) => api.progress.completeUnit(input),
    onSuccess: async () => {
      await Promise.all(
        [
          ...completionKeys(courseSlug),
          queryKeys.gamification.summary(),
          queryKeys.certificates.mine(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useSelfEnrol(): UseMutationResult<EnrolledCourse, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (courseId: string) => api.enrollments.selfEnrol(courseId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.home() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.learning() });
    },
  });
}

/* ---- assessment --------------------------------------------------------- */

export function useQuiz(quizId: string): UseQueryResult<QuizForLearner> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.quizzes.forLearner(quizId),
    queryFn: () => api.quizzes.forLearner(quizId),
    enabled: quizId.length > 0,
  });
}

export function useQuizAttempts(quizId: string): UseQueryResult<QuizAttempt[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.quizzes.attempts(quizId),
    queryFn: () => api.quizzes.attempts(quizId),
    enabled: quizId.length > 0,
  });
}

export function useStartQuizAttempt(quizId: string): UseMutationResult<
  QuizAttempt,
  Error,
  void
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.quizzes.start(quizId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.quizzes.attempts(quizId),
      });
    },
  });
}

/** One answer, graded server-side. Only used when feedbackMode is INSTANT. */
export function useCheckAnswer(quizId: string): UseMutationResult<
  QuestionResult,
  Error,
  QuizAnswer
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (answer: QuizAnswer) => api.quizzes.checkAnswer(quizId, answer),
  });
}

export function useSubmitQuizAttempt(
  quizId: string,
): UseMutationResult<QuizAttempt, Error, { attemptId: string; answers: QuizAnswer[] }> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ attemptId, answers }) => api.quizzes.submit(attemptId, answers),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.quizzes.attempts(quizId),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.home() });
    },
  });
}

/* ---- assignments -------------------------------------------------------- */

export function useAssignment(assignmentId: string): UseQueryResult<Assignment> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.assignments.detail(assignmentId),
    queryFn: () => api.assignments.get(assignmentId),
    enabled: assignmentId.length > 0,
  });
}

export function useMySubmission(
  assignmentId: string,
): UseQueryResult<Submission | null> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.assignments.mySubmission(assignmentId),
    queryFn: () => api.assignments.mySubmission(assignmentId),
    enabled: assignmentId.length > 0,
  });
}

export function useSubmitAssignment(
  assignmentId: string,
): UseMutationResult<Submission, Error, SubmitAssignmentRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SubmitAssignmentRequest) => api.assignments.submit(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.assignments.mySubmission(assignmentId),
      });
    },
  });
}

export function useCertificate(certificateId: string): UseQueryResult<Certificate> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.certificates.detail(certificateId),
    queryFn: () => api.certificates.get(certificateId),
    enabled: certificateId.length > 0,
  });
}

export function useGradingQueue(): UseQueryResult<Paginated<Submission>> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.assignments.gradingQueue(),
    queryFn: () => api.assignments.gradingQueue(),
  });
}

export function useGradeSubmission(): UseMutationResult<
  Submission,
  Error,
  GradeSubmissionRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: GradeSubmissionRequest) => api.assignments.grade(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.assignments.gradingQueue(),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.dashboard() });
    },
  });
}

/* ---- engagement --------------------------------------------------------- */

export function usePaths(): UseQueryResult<LearningPath[]> {
  const api = useApiClient();
  return useQuery({ queryKey: queryKeys.paths.list(), queryFn: () => api.paths.list() });
}

export function usePath(slug: string): UseQueryResult<PathDetail> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.paths.detail(slug),
    queryFn: () => api.paths.bySlug(slug),
    enabled: slug.length > 0,
  });
}

export function useMyCertificates(): UseQueryResult<Certificate[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.certificates.mine(),
    queryFn: () => api.certificates.mine(),
  });
}

export function useVerifyCertificate(
  code: string,
): UseQueryResult<CertificateVerification> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.certificates.verify(code),
    queryFn: () => api.certificates.verify(code),
    enabled: code.length > 0,
    retry: false,
  });
}

export function useGamification(): UseQueryResult<GamificationSummary> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.gamification.summary(),
    queryFn: () => api.gamification.summary(),
  });
}

export function useLeaderboard(scope: LeaderboardScope, period: LeaderboardPeriod) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.gamification.leaderboard(scope, period),
    queryFn: () => api.gamification.leaderboard(scope, period),
  });
}

export function useNotes(): UseQueryResult<NoteWithContext[]> {
  const api = useApiClient();
  return useQuery({ queryKey: queryKeys.notes.list(), queryFn: () => api.notes.list() });
}

export function useUnitNotes(unitId: string): UseQueryResult<Note[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.notes.forUnit(unitId),
    queryFn: () => api.notes.forUnit(unitId),
    enabled: unitId.length > 0,
  });
}

export function useCreateNote(): UseMutationResult<Note, Error, CreateNoteRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateNoteRequest) => api.notes.create(input),
    onSuccess: async (note) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notes.list() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notes.forUnit(note.unitId),
      });
    },
  });
}

export function useUpdateNote(): UseMutationResult<
  Note,
  Error,
  { noteId: string; body: string }
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ noteId, body }) => api.notes.update(noteId, body),
    onSuccess: async (note) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notes.list() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notes.forUnit(note.unitId),
      });
    },
  });
}

/**
 * Deleting takes the whole note, not just its id.
 *
 * The unit key can only be invalidated if we know which unit the note belonged
 * to, and after the delete there is nothing left to ask.
 */
export function useDeleteNote(): UseMutationResult<void, Error, Note> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (note: Note) => api.notes.remove(note.id),
    onSuccess: async (_result, note) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notes.list() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notes.forUnit(note.unitId),
      });
    },
  });
}

export function useNotifications(): UseQueryResult<Notification[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.notifications.list(),
    queryFn: () => api.notifications.list(),
  });
}

export function useUnreadNotificationCount(): UseQueryResult<number> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: () => api.notifications.unreadCount(),
  });
}

export function useMarkNotificationRead(): UseMutationResult<Notification, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: string) => api.notifications.markRead(notificationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.unreadCount(),
      });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.notifications.markAllRead(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.unreadCount(),
      });
    },
  });
}

/**
 * Saves preferences and refreshes the session they came from.
 *
 * `/auth/me` is what every screen reads the current user out of, so a
 * preference saved without invalidating it is a preference that reverts on the
 * next render. The leaderboard is invalidated too, because opting in or out
 * changes who is on it.
 */
export function useUpdatePreferences(): UseMutationResult<User, Error, UserPreferences> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (preferences: UserPreferences) => api.me.updatePreferences(preferences),
    onSuccess: async () => {
      await Promise.all(
        [queryKeys.auth.session(), [QUERY_KEY_ROOT, "gamification"]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

/* ---- admin -------------------------------------------------------------- */

export function useAdminCourses(params?: CourseListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.list(params),
    queryFn: () => api.courses.list(params),
  });
}

export function useUsers(params?: UserListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.users.list(params),
    queryFn: () => api.users.list(params),
  });
}

export function useGroups(): UseQueryResult<Group[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.groups.list(),
    queryFn: () => api.groups.list(),
  });
}

export function useAdminDashboard(): UseQueryResult<AdminDashboard> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.reports.dashboard(),
    queryFn: () => api.reports.dashboard(),
  });
}

export function useCourseCompletionReport(range: ReportRange) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.reports.courseCompletion(range),
    queryFn: () => api.reports.courseCompletion(range),
  });
}

export function useLearnerProgressReport(range: ReportRange) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.reports.learnerProgress(range),
    queryFn: () => api.reports.learnerProgress(range),
  });
}

export function useTenant(): UseQueryResult<Tenant> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.settings.tenant(),
    // The organisation's name and brand change about once a year, so this one
    // is allowed to sit in the cache for the whole session.
    staleTime: Infinity,
    queryFn: () => api.settings.tenant(),
  });
}
