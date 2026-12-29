"use client";

import { useEffect } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  AcceptInviteRequest,
  ConfirmSignupRequest,
  DeleteOrganisationRequest,
  AdminDashboard,
  Assignment,
  Badge,
  CatalogParams,
  Certificate,
  CertificateListParams,
  CertificateTemplateSummary,
  CertificateVerification,
  Course,
  CourseDeleteCheck,
  CourseDetail,
  CourseStagesAndLevels,
  SubmitSurveyRequest,
  SurveyResults,
  CourseListParams,
  CourseOutline,
  CourseSummary,
  CreateCourseFromTemplateRequest,
  CreateCourseRequest,
  CreatedFromTemplate,
  PublishCourseRequest,
  PublishResult,
  CreateNoteRequest,
  CreateUnitRequest,
  PlanOutlineRequest,
  EnrolledCourse,
  Enrollment,
  EnrollmentListParams,
  EnrolPreview,
  EnrolRequest,
  ImportedLesson,
  ForgotPasswordRequest,
  FrontDoorSignIn,
  FrontDoorSignInRequest,
  GamificationSummary,
  GradeSubmissionRequest,
  GradingQueueItem,
  Group,
  InvitePreview,
  ChangeRoleRequest,
  InviteUsersRequest,
  LeaderboardPeriod,
  LeaderboardScope,
  LearnerHome,
  LearningPath,
  Level,
  LoginRequest,
  MarkQuizAnswerRequest,
  MyLearningParams,
  Note,
  NoteWithContext,
  Notification,
  OrganisationSettings,
  Paginated,
  PathDetail,
  PendingAnswer,
  PlayerUnit,
  PublishCheck,
  QuestionResult,
  Quiz,
  QuizAnswer,
  QuizAttempt,
  QuizForLearner,
  RecordProgressRequest,
  RedeemHandoffRequest,
  ReportRange,
  ExportableReport,
  ResetPasswordRequest,
  SaveBadgeRequest,
  SaveCertificateTemplateRequest,
  SaveGroupRequest,
  SavePathRequest,
  SaveQuizRequest,
  Session,
  SetGroupMembersRequest,
  SignupRequest,
  SignupConfirmed,
  SignupStarted,
  SlugAvailability,
  StoredFile,
  Submission,
  SubmitAssignmentRequest,
  Tenant,
  TransferOwnershipRequest,
  UpdateCourseRequest,
  UpdateOrganisationSettingsRequest,
  UpdateTenantRequest,
  UpdateAssignmentBriefRequest,
  UpdateUnitRequest,
  UploadFileParams,
  User,
  UserDetail,
  UserListParams,
  UserPreferences,
} from "@corelearn/contracts";
import { fileIdFromUrl, toId } from "@corelearn/contracts";

import type { UploadOptions } from "./client";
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

/**
 * Whether an address can be had. Disabled for an empty one; the form passes
 * the address once somebody has stopped typing.
 */
export function useSlugAvailability(slug: string): UseQueryResult<SlugAvailability> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.signup.availability(slug),
    queryFn: () => api.signup.availability(slug),
    enabled: slug.length > 0,
    staleTime: 30_000,
  });
}

export function useSignup(): UseMutationResult<SignupStarted, Error, SignupRequest> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (input: SignupRequest) => api.signup.request(input),
  });
}

/**
 * Confirming creates the organisation. Nothing to cache: the session is made
 * at its own address, which the handoff in the answer goes on to.
 */
export function useConfirmSignup(): UseMutationResult<
  SignupConfirmed,
  Error,
  ConfirmSignupRequest
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (input: ConfirmSignupRequest) => api.signup.confirm(input),
  });
}

/**
 * Signing in on the bare domain. Nothing to cache: no session is made here,
 * only an answer — go on to one organisation, or choose between several.
 */
export function useFrontDoorSignIn(): UseMutationResult<
  FrontDoorSignIn,
  Error,
  FrontDoorSignInRequest
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (input: FrontDoorSignInRequest) => api.frontDoor.signIn(input),
  });
}

export function useFrontDoorForgotPassword(): UseMutationResult<
  void,
  Error,
  ForgotPasswordRequest
> {
  const api = useApiClient();
  return useMutation({ mutationFn: (input) => api.frontDoor.forgotPassword(input) });
}

/** The far end of the bare domain's sign-in: a session, as signing in makes one. */
export function useRedeemHandoff(): UseMutationResult<
  Session,
  Error,
  RedeemHandoffRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RedeemHandoffRequest) => api.auth.redeemHandoff(input),
    onSuccess: (session) => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.session(), session);
    },
  });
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

/** The levels the catalogue's courses use, for its Level filter. DECISIONS 277. */
export function useCatalogLevels(): UseQueryResult<string[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.catalogLevels(),
    queryFn: () => api.courses.catalogLevels(),
    staleTime: 10 * 60_000,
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

/** Every category in use, drafts included — for the admin's filter and suggestions. */
export function useAllCourseCategories(): UseQueryResult<string[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.allCategories(),
    queryFn: () => api.courses.allCategories(),
  });
}

/** Every stage and level in use, drafts included — for the admin’s filters and suggestions. */
export function useCourseStagesAndLevels(): UseQueryResult<CourseStagesAndLevels> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.stagesAndLevels(),
    queryFn: () => api.courses.stagesAndLevels(),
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
 *
 * Gives back the lesson once it is here, for a screen that says something
 * about it before it opens.
 */
export function usePrefetchPlayerUnit(
  courseSlug: string,
  unitId: string | null,
): PlayerUnit | undefined {
  const api = useApiClient();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!courseSlug || !unitId) return;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.progress.unit(courseSlug, unitId),
      queryFn: () => api.progress.unit(courseSlug, unitId),
    });
  }, [api, courseSlug, queryClient, unitId]);

  // Off, so it only reads what is there: the line above is what fetches.
  return useQuery({
    queryKey: queryKeys.progress.unit(courseSlug, unitId ?? ""),
    queryFn: () => api.progress.unit(courseSlug, unitId ?? ""),
    enabled: false,
  }).data;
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
    // A course's progress is a share of every path it is on.
    [QUERY_KEY_ROOT, "paths", "detail"],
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
    // The course's own page too: it said "not enrolled", and its lessons may
    // open in order now that there is somebody to open them for.
    onSuccess: async (enrolled) => {
      await Promise.all(
        completionKeys(enrolled.course.slug).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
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
    /*
     * Always fetched again when a quiz opens. A cached copy can be from before
     * answers were checked, and a quiz that came back to it would show those
     * questions blank (COR-132). The page waits for this fetch.
     */
    staleTime: 0,
  });
}

export function useStartQuizAttempt(
  quizId: string,
): UseMutationResult<QuizAttempt, Error, void> {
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
export function useCheckAnswer(
  quizId: string,
): UseMutationResult<QuestionResult, Error, { attemptId: string; answer: QuizAnswer }> {
  const api = useApiClient();
  return useMutation({
    mutationFn: ({ attemptId, answer }) =>
      api.quizzes.checkAnswer(quizId, attemptId, answer),
  });
}

/**
 * The verdicts on the answers an open attempt has already had checked.
 *
 * For a quiz reopened part way through. The attempt keeps each checked answer
 * but not what the learner was told about it, so the page asks again: a check
 * of an answer already checked returns the verdict on that answer and stores
 * nothing new, which makes asking safe to repeat. Without this, a reopened
 * quiz shows its questions blank and then marks the learner on answers they
 * can no longer see (COR-112, F4).
 */
export function useCheckedAnswers(
  quizId: string,
  attemptId: string | null,
  answers: readonly QuizAnswer[],
  enabled: boolean,
): UseQueryResult<QuestionResult[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: [
      ...queryKeys.quizzes.checkedAnswers(quizId, attemptId),
      answers.map((answer) => answer.questionId),
    ],
    queryFn: () =>
      Promise.all(
        answers.map((answer) => api.quizzes.checkAnswer(quizId, attemptId ?? "", answer)),
      ),
    enabled: enabled && attemptId !== null && answers.length > 0,
    staleTime: Infinity,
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

export function useMySubmission(assignmentId: string): UseQueryResult<Submission | null> {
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

export function useGradingQueue(): UseQueryResult<Paginated<GradingQueueItem>> {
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

/**
 * Written quiz answers waiting to be read.
 *
 * A sibling of the grading queue rather than part of it: they are different
 * records with different shapes, and the one screen that shows both is where
 * they are put side by side.
 */
export function useMarkingQueue(): UseQueryResult<Paginated<PendingAnswer>> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.quizzes.markingQueue(),
    queryFn: () => api.quizzes.markingQueue(),
  });
}

export function useMarkQuizAnswer(): UseMutationResult<
  QuizAttempt,
  Error,
  MarkQuizAnswerRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: MarkQuizAnswerRequest) => api.quizzes.markAnswer(input),
    onSuccess: async (attempt) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.quizzes.markingQueue(),
      });
      // The learner's own view of the attempt now has a different score.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.quizzes.attempts(attempt.quizId),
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

/**
 * Several paths' journeys at once, for the percentage on each card of the
 * paths list. Each is the same query the path's own page uses, so opening one
 * afterwards is instant. DECISIONS 275.
 */
export function usePathDetails(slugs: readonly string[]): UseQueryResult<PathDetail>[] {
  const api = useApiClient();
  return useQueries({
    queries: slugs.map((slug) => ({
      queryKey: queryKeys.paths.detail(slug),
      queryFn: () => api.paths.bySlug(slug),
    })),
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

export function useMarkNotificationRead(): UseMutationResult<
  Notification,
  Error,
  string
> {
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

/* ---- authoring ---------------------------------------------------------- */

export function useAdminCourse(courseId: string): UseQueryResult<CourseDetail> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.byId(courseId),
    queryFn: () => api.courses.byId(courseId),
    enabled: courseId.length > 0,
  });
}

export function usePublishCheck(courseId: string): UseQueryResult<PublishCheck> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.publishCheck(courseId),
    queryFn: () => api.courses.publishCheck(courseId),
    enabled: courseId.length > 0,
  });
}

/**
 * Every authoring mutation goes through here.
 *
 * All of them answer with the whole `CourseDetail`, so the builder writes that
 * straight into the cache instead of refetching — which is what keeps a drag
 * from flickering back to its old position while a round trip lands. The
 * learner-facing views of the same course are invalidated rather than
 * written, because they are shaped differently and nobody is looking at them.
 */
function useAuthoringMutation<TInput>(
  courseId: string,
  mutationFn: (input: TInput) => Promise<CourseDetail>,
): UseMutationResult<CourseDetail, Error, TInput> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (course) => {
      queryClient.setQueryData(queryKeys.courses.byId(courseId), course);
      await Promise.all(
        [
          queryKeys.courses.publishCheck(courseId),
          queryKeys.courses.detail(course.slug),
          queryKeys.courses.outline(courseId),
          [QUERY_KEY_ROOT, "courses", "list"],
          [QUERY_KEY_ROOT, "courses", "catalog"],
          [QUERY_KEY_ROOT, "progress"],
          queryKeys.me.home(),
          queryKeys.me.learning(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useCreateSection(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (title: string) =>
    api.sections.create({ courseId: toId(courseId), title }),
  );
}

export function useRenameSection(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(
    courseId,
    ({ sectionId, title }: { sectionId: string; title: string }) =>
      api.sections.rename(sectionId, title),
  );
}

export function useRemoveSection(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (sectionId: string) =>
    api.sections.remove(sectionId),
  );
}

export function useReorderSections(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (sectionIds: string[]) =>
    api.sections.reorder({ courseId: toId(courseId), sectionIds: sectionIds.map(toId) }),
  );
}

/** The outline planner's one call. DECISIONS 276. */
export function usePlanOutline(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (modules: PlanOutlineRequest["modules"]) =>
    api.sections.plan({ courseId: toId(courseId), modules }),
  );
}

export function useCreateUnit(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (input: CreateUnitRequest) =>
    api.units.create(input),
  );
}

export function useUpdateUnit(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(
    courseId,
    ({ unitId, input }: { unitId: string; input: UpdateUnitRequest }) =>
      api.units.update(unitId, input),
  );
}

/** An assignment lesson's brief. Refreshes the assignment as well as the course. */
export function useUpdateAssignmentBrief(courseId: string, assignmentId: string) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useAuthoringMutation(
    courseId,
    async ({
      unitId,
      input,
    }: {
      unitId: string;
      input: UpdateAssignmentBriefRequest;
    }) => {
      const course = await api.units.updateAssignmentBrief(unitId, input);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.assignments.detail(assignmentId),
      });
      return course;
    },
  );
}

export function useRemoveUnit(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(courseId, (unitId: string) => api.units.remove(unitId));
}

export function useReorderUnits(courseId: string) {
  const api = useApiClient();
  return useAuthoringMutation(
    courseId,
    ({ sectionId, unitIds }: { sectionId: string; unitIds: string[] }) =>
      api.units.reorder({ sectionId: toId(sectionId), unitIds: unitIds.map(toId) }),
  );
}

export function useAuthoredQuiz(quizId: string): UseQueryResult<Quiz> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.quizzes.forAuthor(quizId),
    queryFn: () => api.quizzes.forAuthor(quizId),
    enabled: quizId.length > 0,
  });
}

export function useSaveQuiz(
  courseId: string,
): UseMutationResult<Quiz, Error, SaveQuizRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveQuizRequest) => api.quizzes.save(input),
    onSuccess: async (quiz) => {
      queryClient.setQueryData(queryKeys.quizzes.forAuthor(quiz.id), quiz);
      await Promise.all(
        [
          queryKeys.quizzes.forLearner(quiz.id),
          queryKeys.quizzes.attempts(quiz.id),
          // Its lesson takes the quiz's title, and its questions decide
          // whether learners see it — so the course and everything showing
          // progress on it are stale too. DECISIONS 233, 237.
          queryKeys.courses.publishCheck(courseId),
          queryKeys.courses.outline(courseId),
          [QUERY_KEY_ROOT, "courses"],
          [QUERY_KEY_ROOT, "progress"],
          queryKeys.me.home(),
          queryKeys.me.learning(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useCreateCourse(): UseMutationResult<Course, Error, CreateCourseRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCourseRequest) => api.courses.create(input),
    onSuccess: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "courses", "list"],
          // A new course can bring a new category, stage or level with it.
          queryKeys.courses.categories(),
          queryKeys.courses.stagesAndLevels(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useUpdateCourse(
  courseId: string,
): UseMutationResult<Course, Error, UpdateCourseRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateCourseRequest) => api.courses.update(courseId, input),
    onSuccess: async () => {
      await Promise.all(
        [
          queryKeys.courses.byId(courseId),
          queryKeys.courses.publishCheck(courseId),
          [QUERY_KEY_ROOT, "courses", "list"],
          [QUERY_KEY_ROOT, "courses", "detail"],
          // A published course's level is on its catalogue card and in the
          // catalogue's Level filter. DECISIONS 277.
          [QUERY_KEY_ROOT, "courses", "catalog"],
          queryKeys.courses.categories(),
          queryKeys.courses.stagesAndLevels(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/** Publish and archive both move the course between states the list filters on. */
function useCourseStatusMutation(
  courseId: string,
  mutationFn: () => Promise<Course>,
): UseMutationResult<Course, Error, void> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all(
        [
          queryKeys.courses.byId(courseId),
          queryKeys.courses.publishCheck(courseId),
          [QUERY_KEY_ROOT, "courses"],
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/**
 * Publish; with `assign`, also give the course to those people and groups in
 * the same step, and say how many will be emailed. DECISIONS 302.
 */
export function usePublishCourse(
  courseId: string,
): UseMutationResult<PublishResult, Error, PublishCourseRequest | void> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input) => api.courses.publish(courseId, input ?? {}),
    onSuccess: async () => {
      await Promise.all(
        [
          queryKeys.courses.byId(courseId),
          queryKeys.courses.publishCheck(courseId),
          [QUERY_KEY_ROOT, "courses"],
          queryKeys.reports.dashboard(),
          // Anybody it was given to is on it now.
          [QUERY_KEY_ROOT, "enrollments"],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/** A new course from a template, ready for the builder. DECISIONS 302. */
export function useCreateCourseFromTemplate(): UseMutationResult<
  CreatedFromTemplate,
  Error,
  CreateCourseFromTemplateRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input) => api.courses.createFromTemplate(input),
    onSuccess: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "courses"],
          // Onboarding makes a learning path as well.
          [QUERY_KEY_ROOT, "paths"],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useArchiveCourse(courseId: string) {
  const api = useApiClient();
  return useCourseStatusMutation(courseId, () => api.courses.archive(courseId));
}

/** Asked when the delete question opens, not before: it is only for that. */
export function useCourseDeleteCheck(
  courseId: string,
  enabled: boolean,
): UseQueryResult<CourseDeleteCheck> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.courses.deleteCheck(courseId),
    queryFn: () => api.courses.deleteCheck(courseId),
    enabled: enabled && courseId.length > 0,
  });
}

/**
 * Deletes a course, by id, so one hook serves every row of the list.
 *
 * The course's own queries are left alone rather than refetched: whoever
 * deleted it is leaving it, and a refetch would only find it gone. Paths and
 * groups are refetched, since deleting takes the course out of them.
 */
export function useDeleteCourse(): UseMutationResult<void, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (courseId: string) => api.courses.remove(courseId),
    onSuccess: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "courses", "list"],
          [QUERY_KEY_ROOT, "courses", "catalog"],
          [QUERY_KEY_ROOT, "courses", "categories"],
          [QUERY_KEY_ROOT, "paths"],
          [QUERY_KEY_ROOT, "groups"],
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/**
 * What a bulk action managed, and what it could not — with the API's own
 * reason for each, so the screen can say which were left and why.
 */
export type BulkResult = {
  done: string[];
  refused: { id: string; message: string }[];
};

/**
 * The single-item action, once per id, one after another.
 *
 * In turn rather than all at once: they touch the same lists and counts, and
 * a dozen in flight together would race each other for them. A refusal is
 * recorded rather than thrown, so one course people are on does not stop the
 * other nine. DECISIONS 217.
 */
async function eachOf(
  ids: readonly string[],
  act: (id: string) => Promise<unknown>,
): Promise<BulkResult> {
  const result: BulkResult = { done: [], refused: [] };
  for (const id of ids) {
    try {
      await act(id);
      result.done.push(id);
    } catch (error) {
      result.refused.push({
        id,
        message: error instanceof Error ? error.message : "That did not work.",
      });
    }
  }
  return result;
}

export function useArchiveCourses(): UseMutationResult<BulkResult, Error, string[]> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (courseIds) => eachOf(courseIds, (id) => api.courses.archive(id)),
    onSettled: async () => {
      await Promise.all(
        [[QUERY_KEY_ROOT, "courses"], queryKeys.reports.dashboard()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useDeleteCourses(): UseMutationResult<BulkResult, Error, string[]> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (courseIds) => eachOf(courseIds, (id) => api.courses.remove(id)),
    onSettled: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "courses", "list"],
          [QUERY_KEY_ROOT, "courses", "catalog"],
          [QUERY_KEY_ROOT, "courses", "categories"],
          [QUERY_KEY_ROOT, "paths"],
          [QUERY_KEY_ROOT, "groups"],
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useDeactivateUsers(): UseMutationResult<BulkResult, Error, string[]> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userIds) => eachOf(userIds, (id) => api.users.deactivate(id)),
    onSettled: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "users"],
          [QUERY_KEY_ROOT, "gamification"],
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/**
 * Sends a learner's survey answers, which completes the lesson — so the
 * player, the outline and the learner's progress are fetched again.
 */
export function useSubmitSurvey(): UseMutationResult<void, Error, SubmitSurveyRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SubmitSurveyRequest) => api.surveys.submit(input),
    onSuccess: async (_, input) => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "progress"],
          [QUERY_KEY_ROOT, "courses", "outline"],
          queryKeys.surveys.results(input.unitId),
          queryKeys.me.home(),
          queryKeys.me.learning(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useSurveyResults(unitId: string): UseQueryResult<SurveyResults> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.surveys.results(unitId),
    queryFn: () => api.surveys.results(unitId),
    enabled: unitId.length > 0,
  });
}

/* ---- people and delivery administration --------------------------------- */

export function useUser(userId: string): UseQueryResult<UserDetail> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.users.detail(userId),
    queryFn: () => api.users.get(userId),
    enabled: userId.length > 0,
  });
}

/**
 * How many places the organisation has and how many are taken. Under the
 * "users" key, so inviting or deactivating somebody asks again.
 */
export function useSeats(enabled = true) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.users.seats(),
    queryFn: () => api.users.seats(),
    enabled,
  });
}

export function useInviteUsers(): UseMutationResult<
  { invited: number },
  Error,
  InviteUsersRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: InviteUsersRequest) => api.users.invite(input),
    onSuccess: async () => {
      await Promise.all(
        [[QUERY_KEY_ROOT, "users"], queryKeys.reports.dashboard()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

/**
 * Sends somebody who has not accepted a fresh invitation. Nothing on screen
 * changes — they are still Invited — so there is nothing to fetch again.
 */
export function useResendInvitation(): UseMutationResult<User, Error, string> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (userId: string) => api.users.resendInvitation(userId),
  });
}

/**
 * The same for several people, one after another. Somebody sent one a few
 * minutes ago is a refusal, not a failure: the others still go.
 */
export function useResendInvitations(): UseMutationResult<BulkResult, Error, string[]> {
  const api = useApiClient();
  return useMutation({
    mutationFn: (userIds) => eachOf(userIds, (id) => api.users.resendInvitation(id)),
  });
}

/**
 * Deactivating and reactivating, as one hook.
 *
 * They are the same edit in opposite directions and invalidate the same
 * things; splitting them would mean keeping two identical invalidation lists
 * in step.
 */
export function useSetUserActive(): UseMutationResult<
  User,
  Error,
  { userId: string; active: boolean }
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, active }) =>
      active ? api.users.reactivate(userId) : api.users.deactivate(userId),
    onSuccess: async (user) => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "users"],
          queryKeys.users.detail(user.id),
          [QUERY_KEY_ROOT, "gamification"],
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

/**
 * Makes somebody a learner, an instructor or an administrator. Every list of
 * people may show or filter by it, and the dashboard's feed records it.
 */
export function useChangeRole(): UseMutationResult<
  User,
  Error,
  { userId: string; role: ChangeRoleRequest["role"] }
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, role }) => api.users.changeRole(userId, { role }),
    onSuccess: async () => {
      await Promise.all(
        [[QUERY_KEY_ROOT, "users"], queryKeys.reports.dashboard()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useGroup(groupId: string): UseQueryResult<Group> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.groups.detail(groupId),
    queryFn: () => api.groups.get(groupId),
    enabled: groupId.length > 0,
  });
}

/**
 * Anything that changes a group.
 *
 * Saving and setting members both invalidate enrolments, because a group
 * carries an auto-enrol list: joining one, or adding a course to one, puts
 * people on courses.
 */
function useGroupMutation<TInput>(
  mutationFn: (input: TInput) => Promise<Group>,
): UseMutationResult<Group, Error, TInput> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async (group) => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "groups"],
          queryKeys.groups.detail(group.id),
          [QUERY_KEY_ROOT, "enrollments"],
          [QUERY_KEY_ROOT, "users"],
          queryKeys.me.home(),
          queryKeys.me.learning(),
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useSaveGroup() {
  const api = useApiClient();
  return useGroupMutation((input: SaveGroupRequest) => api.groups.save(input));
}

export function useSetGroupMembers() {
  const api = useApiClient();
  return useGroupMutation((input: SetGroupMembersRequest) =>
    api.groups.setMembers(input),
  );
}

export function useRemoveGroup(): UseMutationResult<void, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => api.groups.remove(groupId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEY_ROOT, "groups"] });
    },
  });
}

export function useEnrollments(params?: EnrollmentListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.enrollments.list(params),
    queryFn: () => api.enrollments.list(params),
  });
}

export function useEnrolPreview(
  input: EnrolRequest,
  enabled: boolean,
): UseQueryResult<EnrolPreview> {
  const api = useApiClient();
  return useQuery({
    queryKey: [QUERY_KEY_ROOT, "enrollments", "preview", input] as const,
    queryFn: () => api.enrollments.preview(input),
    enabled,
  });
}

export function useCreateEnrollments(): UseMutationResult<
  { created: number },
  Error,
  EnrolRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: EnrolRequest) => api.enrollments.create(input),
    onSuccess: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "enrollments"],
          [QUERY_KEY_ROOT, "users"],
          queryKeys.me.home(),
          queryKeys.me.learning(),
          queryKeys.reports.dashboard(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useResetProgress(): UseMutationResult<Enrollment, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (enrollmentId: string) => api.enrollments.resetProgress(enrollmentId),
    onSuccess: async () => {
      await Promise.all(
        [
          [QUERY_KEY_ROOT, "enrollments"],
          [QUERY_KEY_ROOT, "users"],
          [QUERY_KEY_ROOT, "progress"],
          queryKeys.me.home(),
          queryKeys.me.learning(),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useAdminCertificates(params?: CertificateListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.certificates.list(params),
    queryFn: () => api.certificates.list(params),
  });
}

export function useRevokeCertificate(): UseMutationResult<void, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (certificateId: string) => api.certificates.revoke(certificateId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [QUERY_KEY_ROOT, "certificates"],
      });
    },
  });
}

export function useCertificateTemplates(): UseQueryResult<CertificateTemplateSummary[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.certificates.templates(),
    queryFn: () => api.certificates.templates(),
  });
}

/** Creates a template, or with `templateId`, changes one. */
export function useSaveCertificateTemplate(): UseMutationResult<
  CertificateTemplateSummary,
  Error,
  { templateId: string | null; input: SaveCertificateTemplateRequest }
> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      templateId,
      input,
    }: {
      templateId: string | null;
      input: SaveCertificateTemplateRequest;
    }) =>
      templateId === null
        ? api.certificates.createTemplate(input)
        : api.certificates.updateTemplate(templateId, input),
    onSuccess: async () => {
      // A new design changes how every certificate from the template looks,
      // so certificates are stale too, not just the templates list.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.resource("certificates"),
      });
    },
  });
}

export function useAdminPath(pathId: string): UseQueryResult<PathDetail> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.paths.byId(pathId),
    queryFn: () => api.paths.byId(pathId),
    enabled: pathId.length > 0,
  });
}

export function useSavePath(): UseMutationResult<LearningPath, Error, SavePathRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SavePathRequest) => api.paths.save(input),
    onSuccess: async (path) => {
      await Promise.all(
        [[QUERY_KEY_ROOT, "paths"], queryKeys.paths.byId(path.id)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useRemovePath(): UseMutationResult<void, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (pathId: string) => api.paths.remove(pathId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEY_ROOT, "paths"] });
    },
  });
}

export function useBadges(): UseQueryResult<Badge[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.gamification.badges(),
    queryFn: () => api.gamification.badges(),
  });
}

export function useLevels(): UseQueryResult<Level[]> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.gamification.levels(),
    // Levels are fixed configuration in phase 1, so this never goes stale.
    staleTime: Infinity,
    queryFn: () => api.gamification.levels(),
  });
}

export function useSaveBadge(): UseMutationResult<Badge, Error, SaveBadgeRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveBadgeRequest) => api.gamification.saveBadge(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [QUERY_KEY_ROOT, "gamification"],
      });
    },
  });
}

export function useRemoveBadge(): UseMutationResult<void, Error, string> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (badgeId: string) => api.gamification.removeBadge(badgeId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [QUERY_KEY_ROOT, "gamification"],
      });
    },
  });
}

/** What only administrators see. Owner-only actions read `viewerIsOwner`. */
export function useOrganisationSettings(): UseQueryResult<OrganisationSettings> {
  const api = useApiClient();
  return useQuery({
    queryKey: queryKeys.settings.organisation(),
    queryFn: () => api.settings.organisation(),
  });
}

export function useUpdateOrganisationSettings(): UseMutationResult<
  OrganisationSettings,
  Error,
  UpdateOrganisationSettingsRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateOrganisationSettingsRequest) =>
      api.settings.updateOrganisation(input),
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.settings.organisation(), settings);
    },
  });
}

export function useTransferOwnership(): UseMutationResult<
  OrganisationSettings,
  Error,
  TransferOwnershipRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TransferOwnershipRequest) =>
      api.settings.transferOwnership(input),
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.settings.organisation(), settings);
    },
  });
}

export function useExportOrganisation(): UseMutationResult<
  { fileName: string; data: Blob },
  Error,
  void
> {
  const api = useApiClient();
  return useMutation({ mutationFn: () => api.settings.exportData() });
}

/** Deletes the organisation; the session goes with it, so everything cached goes too. */
export function useDeleteOrganisation(): UseMutationResult<
  void,
  Error,
  DeleteOrganisationRequest
> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DeleteOrganisationRequest) =>
      api.settings.deleteOrganisation(input),
    onSuccess: () => {
      queryClient.clear();
    },
  });
}

export function useUpdateTenant(): UseMutationResult<Tenant, Error, UpdateTenantRequest> {
  const api = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateTenantRequest) => api.settings.updateTenant(input),
    onSuccess: (tenant) => {
      queryClient.setQueryData(queryKeys.settings.tenant(), tenant);
    },
  });
}

/**
 * One file up, its address back.
 *
 * Nothing to invalidate: an upload changes nothing anybody is looking at
 * until its address is saved, and the save is its own mutation.
 */
export function useUploadFile(): UseMutationResult<
  StoredFile,
  Error,
  { params: UploadFileParams; file: File } & UploadOptions
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: ({
      params,
      file,
      ...options
    }: { params: UploadFileParams; file: File } & UploadOptions) =>
      api.files.upload(params, file, options),
  });
}

/**
 * A document read into the page for a lesson's editor (DECISIONS 305). Not
 * an authoring mutation: nothing about the course changes until the editor
 * saves, so there is nothing to refresh.
 */
export function useImportLessonDocument(): UseMutationResult<
  ImportedLesson,
  Error,
  { file: File } & UploadOptions
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: ({ file, ...options }: { file: File } & UploadOptions) =>
      api.units.importDocument(file, options),
  });
}

/**
 * What an address in a form points at, when it is a file uploaded here:
 * "handbook.pdf", 240KB. Idle for any other address — a link somebody
 * pasted has nothing to look up. A file's details never change, so once is
 * enough.
 */
export function useFileDetails(url: string | null | undefined) {
  const api = useApiClient();
  const fileId = fileIdFromUrl(url);
  return useQuery({
    queryKey: queryKeys.files.details(fileId ?? ""),
    queryFn: () => api.files.details(fileId ?? ""),
    enabled: fileId !== null,
    staleTime: Infinity,
    retry: false,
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

/** A report as the CSV the API builds; DECISIONS 316. */
export function useExportReport(): UseMutationResult<
  { fileName: string; data: Blob },
  Error,
  { report: ExportableReport; range: ReportRange }
> {
  const api = useApiClient();
  return useMutation({
    mutationFn: ({ report, range }) => api.reports.exportCsv(report, range),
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
