import { z } from "zod";
import {
  AssignmentSchema,
  BadgeSchema,
  CertificateRowSchema,
  CertificateSchema,
  CertificateTemplateSummarySchema,
  CertificateVerificationSchema,
  CourseDeleteCheckSchema,
  CourseDetailSchema,
  SurveyResultsSchema,
  type SubmitSurveyRequest,
  CourseOutlineSchema,
  CourseSchema,
  CreatedFromTemplateSchema,
  PublishResultSchema,
  ImportedCourseSchema,
  ImportedLessonSchema,
  CourseStagesAndLevelsSchema,
  CourseSummarySchema,
  CourseCompletionSchema,
  AdminDashboardSchema,
  CourseCompletionRowSchema,
  EnrolPreviewSchema,
  EnrolledCourseSchema,
  EnrollmentSchema,
  FrontDoorSignInSchema,
  GamificationSummarySchema,
  GroupSchema,
  InvitePreviewSchema,
  LeaderboardSchema,
  LearnerHomeSchema,
  LearnerProgressRowSchema,
  LearningPathSchema,
  LevelSchema,
  NoteSchema,
  NoteWithContextSchema,
  NotificationSchema,
  PathDetailSchema,
  PendingAnswerSchema,
  PlayerUnitSchema,
  PublishCheckSchema,
  QuestionResultSchema,
  QuizAttemptSchema,
  QuizForLearnerSchema,
  QuizSchema,
  OrganisationSettingsSchema,
  SessionSchema,
  SignupConfirmedSchema,
  SignupStartedSchema,
  SlugAvailabilitySchema,
  StoredFileSchema,
  GradingQueueItemSchema,
  SubmissionSchema,
  TenantSchema,
  UserDetailSchema,
  SeatsSchema,
  UserSchema,
  paginated,
  type AcceptInviteRequest,
  type CatalogParams,
  type CertificateListParams,
  type CourseListParams,
  type CreateCourseFromTemplateRequest,
  type CreateCourseRequest,
  type PublishCourseRequest,
  type ImportCourseParams,
  type CreateNoteRequest,
  type CreateSectionRequest,
  type CreateUnitRequest,
  type CursorParams,
  type DeleteOrganisationRequest,
  type EnrolRequest,
  type EnrollmentListParams,
  type ForgotPasswordRequest,
  type FrontDoorSignInRequest,
  type GradeSubmissionRequest,
  type GradingQueueParams,
  type ChangeRoleRequest,
  type InviteUsersRequest,
  type LeaderboardPeriod,
  type LeaderboardScope,
  type LoginRequest,
  type MarkQuizAnswerRequest,
  type MyLearningParams,
  type QuizAnswer,
  type RecordProgressRequest,
  type RedeemHandoffRequest,
  type PlanOutlineRequest,
  type ReorderSectionsRequest,
  type ReorderUnitsRequest,
  type ReportRange,
  type ExportableReport,
  type ResetPasswordRequest,
  type SaveBadgeRequest,
  type SaveCertificateTemplateRequest,
  type SaveGroupRequest,
  type SavePathRequest,
  type SaveQuizRequest,
  type SetGroupMembersRequest,
  type SubmitAssignmentRequest,
  type TransferOwnershipRequest,
  type UpdateCourseRequest,
  type UpdateOrganisationSettingsRequest,
  type UpdateTenantRequest,
  type UpdateAssignmentBriefRequest,
  type UpdateUnitRequest,
  type UploadFileParams,
  type ConfirmSignupRequest,
  type SignupRequest,
  type UserListParams,
  type UserPreferences,
  TEACHING_VIEW,
  VIEW_HEADER,
} from "@corelearn/contracts";

import type { ApiClient, ClientView, UploadOptions } from "../client";
import { HttpTransport, type RequestOptions } from "./transport";

/**
 * The real client: the same eighteen resource groups, against /api/v1.
 *
 * Nothing above this file knows it exists. Screens call the hooks, the hooks
 * call whichever ApiClient the provider supplied, and this one implements the
 * same interface MockApiClient does — which is what makes the swap a provider
 * change rather than a rewrite, and what makes that claim checkable rather
 * than aspirational.
 *
 * Every response is parsed through the contract it promises. See transport.ts
 * for why that is worth the work.
 */
export class HttpApiClient implements ApiClient {
  readonly #http: HttpTransport;

  /**
   * `view: "teaching"` is the instructor area's client: every request says
   * so, and the API answers with the courses the viewer teaches rather than
   * everybody's. See docs/DECISIONS.md 216.
   */
  constructor(baseUrl: string, options: { view?: ClientView } = {}) {
    this.#http = new HttpTransport(
      baseUrl,
      options.view === "teaching" ? { [VIEW_HEADER]: TEACHING_VIEW } : {},
    );
  }

  /* ---- auth ------------------------------------------------------------ */

  readonly auth: ApiClient["auth"] = {
    login: (input: LoginRequest) =>
      this.#http.request(SessionSchema, "/auth/login", { method: "POST", body: input }),

    logout: () => this.#http.send("/auth/logout", { method: "POST" }),

    me: () => this.#http.request(SessionSchema, "/auth/me"),

    forgotPassword: (input: ForgotPasswordRequest) =>
      this.#http.send("/auth/forgot-password", { method: "POST", body: input }),

    resetPassword: (input: ResetPasswordRequest) =>
      this.#http.send("/auth/reset-password", { method: "POST", body: input }),

    invitePreview: (token: string) =>
      this.#http.request(InvitePreviewSchema, `/auth/invite/${encode(token)}`),

    acceptInvite: (input: AcceptInviteRequest) =>
      this.#http.request(SessionSchema, "/auth/invite/accept", {
        method: "POST",
        body: input,
      }),

    redeemHandoff: (input: RedeemHandoffRequest) =>
      this.#http.request(SessionSchema, "/auth/handoff", { method: "POST", body: input }),
  };

  readonly frontDoor: ApiClient["frontDoor"] = {
    signIn: (input: FrontDoorSignInRequest) =>
      this.#http.request(FrontDoorSignInSchema, "/front-door/sign-in", {
        method: "POST",
        body: input,
      }),

    forgotPassword: (input: ForgotPasswordRequest) =>
      this.#http.send("/front-door/forgot-password", { method: "POST", body: input }),
  };

  /* ---- me -------------------------------------------------------------- */

  readonly me: ApiClient["me"] = {
    home: () => this.#http.request(LearnerHomeSchema, "/me/home"),

    learning: (params?: MyLearningParams) =>
      this.#http.request(paginated(EnrolledCourseSchema), "/me/learning", {
        query: toQuery(params),
      }),

    updatePreferences: (preferences: UserPreferences) =>
      this.#http.request(UserSchema, "/me/preferences", {
        method: "PATCH",
        body: preferences,
      }),
  };

  /* ---- courses --------------------------------------------------------- */

  readonly courses: ApiClient["courses"] = {
    list: (params?: CourseListParams) =>
      this.#http.request(paginated(CourseSummarySchema), "/courses", {
        query: toQuery(params),
      }),

    catalog: (params?: CatalogParams) =>
      this.#http.request(paginated(CourseSummarySchema), "/courses/catalog", {
        query: toQuery(params),
      }),

    catalogLevels: () =>
      this.#http.request(z.array(z.string()), "/courses/catalog/levels"),

    categories: () => this.#http.request(z.array(z.string()), "/courses/categories"),
    allCategories: () =>
      this.#http.request(z.array(z.string()), "/courses/categories/all"),
    stagesAndLevels: () =>
      this.#http.request(CourseStagesAndLevelsSchema, "/courses/stages-and-levels"),

    bySlug: (slug: string) =>
      this.#http.request(CourseDetailSchema, `/courses/${encode(slug)}`),

    byId: (courseId: string) =>
      this.#http.request(CourseDetailSchema, `/courses/id/${encode(courseId)}`),

    outline: (courseId: string) =>
      this.#http.request(CourseOutlineSchema, `/courses/id/${encode(courseId)}/outline`),

    create: (input: CreateCourseRequest) =>
      /*
       * The contract says this returns a Course, and the endpoint returns the
       * whole CourseDetail — a superset, so it parses either way. Parsed as
       * Course so the client keeps its promise exactly rather than leaking a
       * field the interface does not offer.
       */
      this.#http.request(CourseSchema, "/courses", { method: "POST", body: input }),

    update: (courseId: string, input: UpdateCourseRequest) =>
      this.#http.request(CourseSchema, `/courses/id/${encode(courseId)}`, {
        method: "PATCH",
        body: input,
      }),

    importDocument: (params: ImportCourseParams, file: File, options?: UploadOptions) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const query = { title: params.title, category: params.category };

      if (options?.onProgress) {
        return this.#http.upload(ImportedCourseSchema, "/courses/import", {
          form,
          query,
          signal: options.signal,
          onProgress: options.onProgress,
        });
      }
      return this.#http.request(ImportedCourseSchema, "/courses/import", {
        method: "POST",
        query,
        form,
        signal: options?.signal,
      });
    },

    publishCheck: (courseId: string) =>
      this.#http.request(
        PublishCheckSchema,
        `/courses/id/${encode(courseId)}/publish-check`,
      ),

    createFromTemplate: (input: CreateCourseFromTemplateRequest) =>
      this.#http.request(CreatedFromTemplateSchema, "/courses/from-template", {
        method: "POST",
        body: input,
      }),

    publish: (courseId: string, input: PublishCourseRequest = {}) =>
      this.#http.request(PublishResultSchema, `/courses/id/${encode(courseId)}/publish`, {
        method: "POST",
        body: input,
      }),

    archive: (courseId: string) =>
      this.#http.request(CourseSchema, `/courses/id/${encode(courseId)}/archive`, {
        method: "POST",
      }),

    deleteCheck: (courseId: string) =>
      this.#http.request(
        CourseDeleteCheckSchema,
        `/courses/id/${encode(courseId)}/delete-check`,
      ),

    remove: (courseId: string) =>
      this.#http.send(`/courses/id/${encode(courseId)}`, { method: "DELETE" }),
  };

  readonly surveys: ApiClient["surveys"] = {
    submit: (input: SubmitSurveyRequest) =>
      this.#http.send("/surveys/responses", { method: "POST", body: input }),

    results: (unitId: string) =>
      this.#http.request(SurveyResultsSchema, `/surveys/${encode(unitId)}/results`),
  };

  /* ---- sections and units ---------------------------------------------- */

  readonly sections: ApiClient["sections"] = {
    create: (input: CreateSectionRequest) =>
      this.#http.request(CourseDetailSchema, "/sections", {
        method: "POST",
        body: input,
      }),

    rename: (sectionId: string, title: string) =>
      this.#http.request(CourseDetailSchema, `/sections/${encode(sectionId)}`, {
        method: "PATCH",
        body: { title },
      }),

    remove: (sectionId: string) =>
      this.#http.request(CourseDetailSchema, `/sections/${encode(sectionId)}`, {
        method: "DELETE",
      }),

    reorder: (input: ReorderSectionsRequest) =>
      this.#http.request(CourseDetailSchema, "/sections/reorder", {
        method: "POST",
        body: input,
      }),

    plan: (input: PlanOutlineRequest) =>
      this.#http.request(CourseDetailSchema, "/sections/outline", {
        method: "POST",
        body: input,
      }),
  };

  readonly units: ApiClient["units"] = {
    create: (input: CreateUnitRequest) =>
      this.#http.request(CourseDetailSchema, "/units", { method: "POST", body: input }),

    update: (unitId: string, input: UpdateUnitRequest) =>
      this.#http.request(CourseDetailSchema, `/units/${encode(unitId)}`, {
        method: "PATCH",
        body: input,
      }),

    updateAssignmentBrief: (unitId: string, input: UpdateAssignmentBriefRequest) =>
      this.#http.request(CourseDetailSchema, `/units/${encode(unitId)}/assignment`, {
        method: "PATCH",
        body: input,
      }),

    remove: (unitId: string) =>
      this.#http.request(CourseDetailSchema, `/units/${encode(unitId)}`, {
        method: "DELETE",
      }),

    reorder: (input: ReorderUnitsRequest) =>
      this.#http.request(CourseDetailSchema, "/units/reorder", {
        method: "POST",
        body: input,
      }),

    importDocument: (file: File, options?: UploadOptions) => {
      const form = new FormData();
      form.append("file", file, file.name);

      if (options?.onProgress) {
        return this.#http.upload(ImportedLessonSchema, "/units/import", {
          form,
          signal: options.signal,
          onProgress: options.onProgress,
        });
      }
      return this.#http.request(ImportedLessonSchema, "/units/import", {
        method: "POST",
        form,
        signal: options?.signal,
      });
    },
  };

  /* ---- enrolment and progress ------------------------------------------ */

  readonly enrollments: ApiClient["enrollments"] = {
    list: (params?: EnrollmentListParams) =>
      this.#http.request(paginated(EnrollmentSchema), "/enrollments", {
        query: toQuery(params),
      }),

    forCourse: (courseSlug: string) =>
      this.#http.request(
        EnrolledCourseSchema.nullable(),
        `/enrollments/course/${encode(courseSlug)}`,
      ),

    selfEnrol: (courseId: string) =>
      this.#http.request(EnrolledCourseSchema, `/enrollments/self/${encode(courseId)}`, {
        method: "POST",
      }),

    preview: (input: EnrolRequest) =>
      this.#http.request(EnrolPreviewSchema, "/enrollments/preview", {
        method: "POST",
        body: input,
      }),

    create: (input: EnrolRequest) =>
      this.#http.request(z.object({ created: z.number().int() }), "/enrollments", {
        method: "POST",
        body: input,
      }),

    resetProgress: (enrollmentId: string) =>
      this.#http.request(EnrollmentSchema, `/enrollments/${encode(enrollmentId)}/reset`, {
        method: "POST",
      }),
  };

  readonly progress: ApiClient["progress"] = {
    unit: (courseSlug: string, unitId: string) =>
      this.#http.request(
        PlayerUnitSchema,
        `/progress/course/${encode(courseSlug)}/unit/${encode(unitId)}`,
      ),

    record: (input: RecordProgressRequest) =>
      this.#http.request(EnrollmentSchema, "/progress", { method: "POST", body: input }),

    completeUnit: (input: RecordProgressRequest) =>
      this.#http.request(
        z.object({
          enrollment: EnrollmentSchema,
          completion: CourseCompletionSchema.nullable(),
        }),
        "/progress/complete",
        { method: "POST", body: input },
      ),
  };

  /* ---- assessment ------------------------------------------------------ */

  readonly quizzes: ApiClient["quizzes"] = {
    forLearner: (quizId: string) =>
      this.#http.request(QuizForLearnerSchema, `/quizzes/${encode(quizId)}/learner`),

    attempts: (quizId: string) =>
      this.#http.request(
        z.array(QuizAttemptSchema),
        `/quizzes/${encode(quizId)}/attempts`,
      ),

    start: (quizId: string) =>
      this.#http.request(QuizAttemptSchema, `/quizzes/${encode(quizId)}/attempts`, {
        method: "POST",
      }),

    checkAnswer: (quizId: string, attemptId: string, answer: QuizAnswer) =>
      this.#http.request(QuestionResultSchema, `/quizzes/${encode(quizId)}/check`, {
        method: "POST",
        body: { attemptId, answer },
      }),

    submit: (attemptId: string, answers: QuizAnswer[]) =>
      this.#http.request(
        QuizAttemptSchema,
        `/quizzes/attempts/${encode(attemptId)}/submit`,
        { method: "POST", body: { answers } },
      ),

    forAuthor: (quizId: string) =>
      this.#http.request(QuizSchema, `/quizzes/${encode(quizId)}/author`),

    save: (input: SaveQuizRequest) =>
      this.#http.request(QuizSchema, "/quizzes/save", { method: "POST", body: input }),

    markingQueue: (params?: CursorParams) =>
      this.#http.request(paginated(PendingAnswerSchema), "/quizzes/marking-queue", {
        query: toQuery(params),
      }),

    markAnswer: (input: MarkQuizAnswerRequest) =>
      this.#http.request(QuizAttemptSchema, "/quizzes/mark", {
        method: "POST",
        body: input,
      }),
  };

  readonly assignments: ApiClient["assignments"] = {
    get: (assignmentId: string) =>
      this.#http.request(AssignmentSchema, `/assignments/${encode(assignmentId)}`),

    mySubmission: (assignmentId: string) =>
      this.#http.request(
        SubmissionSchema.nullable(),
        `/assignments/${encode(assignmentId)}/submission`,
      ),

    submit: (input: SubmitAssignmentRequest) =>
      this.#http.request(SubmissionSchema, "/assignments/submit", {
        method: "POST",
        body: input,
      }),

    gradingQueue: (params?: GradingQueueParams) =>
      this.#http.request(
        paginated(GradingQueueItemSchema),
        "/assignments/grading-queue",
        {
          query: toQuery(params),
        },
      ),

    grade: (input: GradeSubmissionRequest) =>
      this.#http.request(SubmissionSchema, "/assignments/grade", {
        method: "POST",
        body: input,
      }),
  };

  /* ---- paths and certificates ------------------------------------------ */

  readonly paths: ApiClient["paths"] = {
    list: () => this.#http.request(z.array(LearningPathSchema), "/paths"),

    bySlug: (slug: string) =>
      this.#http.request(PathDetailSchema, `/paths/${encode(slug)}`),

    byId: (pathId: string) =>
      this.#http.request(PathDetailSchema, `/paths/id/${encode(pathId)}`),

    save: (input: SavePathRequest) =>
      this.#http.request(LearningPathSchema, "/paths", { method: "POST", body: input }),

    remove: (pathId: string) =>
      this.#http.send(`/paths/id/${encode(pathId)}`, { method: "DELETE" }),
  };

  readonly certificates: ApiClient["certificates"] = {
    mine: () => this.#http.request(z.array(CertificateSchema), "/certificates/mine"),

    get: (certificateId: string) =>
      this.#http.request(CertificateSchema, `/certificates/${encode(certificateId)}`),

    verify: (code: string) =>
      this.#http.request(
        CertificateVerificationSchema,
        `/certificates/verify/${encode(code)}`,
      ),

    list: (params?: CertificateListParams) =>
      this.#http.request(paginated(CertificateRowSchema), "/certificates", {
        query: toQuery(params),
      }),

    revoke: (certificateId: string) =>
      this.#http.send(`/certificates/${encode(certificateId)}`, { method: "DELETE" }),

    templates: () =>
      this.#http.request(
        z.array(CertificateTemplateSummarySchema),
        "/certificates/templates",
      ),

    createTemplate: (input: SaveCertificateTemplateRequest) =>
      this.#http.request(CertificateTemplateSummarySchema, "/certificates/templates", {
        method: "POST",
        body: input,
      }),

    updateTemplate: (templateId: string, input: SaveCertificateTemplateRequest) =>
      this.#http.request(
        CertificateTemplateSummarySchema,
        `/certificates/templates/${encode(templateId)}`,
        { method: "PATCH", body: input },
      ),
  };

  /* ---- engagement ------------------------------------------------------ */

  readonly gamification: ApiClient["gamification"] = {
    summary: () => this.#http.request(GamificationSummarySchema, "/gamification/summary"),

    leaderboard: (scope: LeaderboardScope, period: LeaderboardPeriod) =>
      this.#http.request(LeaderboardSchema, "/gamification/leaderboard", {
        query: { scope, period },
      }),

    badges: () => this.#http.request(z.array(BadgeSchema), "/gamification/badges"),

    saveBadge: (input: SaveBadgeRequest) =>
      this.#http.request(BadgeSchema, "/gamification/badges", {
        method: "POST",
        body: input,
      }),

    removeBadge: (badgeId: string) =>
      this.#http.send(`/gamification/badges/${encode(badgeId)}`, { method: "DELETE" }),

    levels: () => this.#http.request(z.array(LevelSchema), "/gamification/levels"),
  };

  readonly notes: ApiClient["notes"] = {
    list: () => this.#http.request(z.array(NoteWithContextSchema), "/notes"),

    forUnit: (unitId: string) =>
      this.#http.request(z.array(NoteSchema), `/notes/unit/${encode(unitId)}`),

    create: (input: CreateNoteRequest) =>
      this.#http.request(NoteSchema, "/notes", { method: "POST", body: input }),

    update: (noteId: string, body: string) =>
      this.#http.request(NoteSchema, `/notes/${encode(noteId)}`, {
        method: "PATCH",
        body: { body },
      }),

    remove: (noteId: string) =>
      this.#http.send(`/notes/${encode(noteId)}`, { method: "DELETE" }),
  };

  readonly notifications: ApiClient["notifications"] = {
    list: () => this.#http.request(z.array(NotificationSchema), "/notifications"),

    unreadCount: () =>
      this.#http.request(z.number().int().nonnegative(), "/notifications/unread-count"),

    markRead: (notificationId: string) =>
      this.#http.request(
        NotificationSchema,
        `/notifications/${encode(notificationId)}/read`,
        { method: "POST" },
      ),

    markAllRead: () => this.#http.send("/notifications/read-all", { method: "POST" }),
  };

  /* ---- administration -------------------------------------------------- */

  readonly users: ApiClient["users"] = {
    list: (params?: UserListParams) =>
      this.#http.request(paginated(UserSchema), "/users", { query: toQuery(params) }),

    get: (userId: string) =>
      this.#http.request(UserDetailSchema, `/users/${encode(userId)}`),

    invite: (input: InviteUsersRequest) =>
      this.#http.request(z.object({ invited: z.number().int() }), "/users/invite", {
        method: "POST",
        body: input,
      }),

    seats: () => this.#http.request(SeatsSchema, "/users/seats"),

    changeRole: (userId: string, input: ChangeRoleRequest) =>
      this.#http.request(UserSchema, `/users/${encode(userId)}/role`, {
        method: "PATCH",
        body: input,
      }),

    deactivate: (userId: string) =>
      this.#http.request(UserSchema, `/users/${encode(userId)}/deactivate`, {
        method: "POST",
      }),

    reactivate: (userId: string) =>
      this.#http.request(UserSchema, `/users/${encode(userId)}/reactivate`, {
        method: "POST",
      }),

    resendInvitation: (userId: string) =>
      this.#http.request(UserSchema, `/users/${encode(userId)}/resend-invitation`, {
        method: "POST",
      }),
  };

  readonly groups: ApiClient["groups"] = {
    list: () => this.#http.request(z.array(GroupSchema), "/groups"),

    get: (groupId: string) =>
      this.#http.request(GroupSchema, `/groups/${encode(groupId)}`),

    save: (input: SaveGroupRequest) =>
      this.#http.request(GroupSchema, "/groups", { method: "POST", body: input }),

    setMembers: (input: SetGroupMembersRequest) =>
      this.#http.request(GroupSchema, "/groups/members", { method: "POST", body: input }),

    remove: (groupId: string) =>
      this.#http.send(`/groups/${encode(groupId)}`, { method: "DELETE" }),
  };

  readonly reports: ApiClient["reports"] = {
    dashboard: () => this.#http.request(AdminDashboardSchema, "/reports/dashboard"),

    courseCompletion: (range: ReportRange) =>
      this.#http.request(
        z.array(CourseCompletionRowSchema),
        "/reports/course-completion",
        { query: { range } },
      ),

    learnerProgress: (range: ReportRange) =>
      this.#http.request(z.array(LearnerProgressRowSchema), "/reports/learner-progress", {
        query: { range },
      }),

    exportCsv: (report: ExportableReport, range: ReportRange) =>
      this.#http.download(`/reports/${report}/export`, { query: { range } }),
  };

  readonly settings: ApiClient["settings"] = {
    tenant: () => this.#http.request(TenantSchema, "/settings"),

    updateTenant: (input: UpdateTenantRequest) =>
      this.#http.request(TenantSchema, "/settings", { method: "PATCH", body: input }),

    organisation: () =>
      this.#http.request(OrganisationSettingsSchema, "/settings/organisation"),

    updateOrganisation: (input: UpdateOrganisationSettingsRequest) =>
      this.#http.request(OrganisationSettingsSchema, "/settings/organisation", {
        method: "PATCH",
        body: input,
      }),

    transferOwnership: (input: TransferOwnershipRequest) =>
      this.#http.request(OrganisationSettingsSchema, "/settings/organisation/owner", {
        method: "POST",
        body: input,
      }),

    exportData: () => this.#http.download("/settings/organisation/export"),

    deleteOrganisation: (input: DeleteOrganisationRequest) =>
      this.#http.send("/settings/organisation", { method: "DELETE", body: input }),
  };

  readonly files: ApiClient["files"] = {
    upload: (params: UploadFileParams, file: File, options?: UploadOptions) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const query = { purpose: params.purpose, assignmentId: params.assignmentId };

      // Through XMLHttpRequest only when somebody is watching the progress.
      if (options?.onProgress) {
        return this.#http.upload(StoredFileSchema, "/files", {
          form,
          query,
          signal: options.signal,
          onProgress: options.onProgress,
        });
      }
      return this.#http.request(StoredFileSchema, "/files", {
        method: "POST",
        query,
        form,
        signal: options?.signal,
      });
    },

    details: (fileId: string) =>
      this.#http.request(
        StoredFileSchema,
        `/files/${encodeURIComponent(fileId)}/details`,
      ),
  };

  readonly signup: ApiClient["signup"] = {
    availability: (slug: string) =>
      this.#http.request(SlugAvailabilitySchema, "/signup/availability", {
        query: { slug },
      }),

    request: (input: SignupRequest) =>
      this.#http.request(SignupStartedSchema, "/signup", { method: "POST", body: input }),

    confirm: (input: ConfirmSignupRequest) =>
      this.#http.request(SignupConfirmedSchema, "/signup/confirm", {
        method: "POST",
        body: input,
      }),
  };
}

/**
 * Path segments are escaped.
 *
 * A course slug is `[a-z0-9-]` and an id is a uuid, so in practice nothing
 * here needs escaping — but "in practice" is doing the work, and a
 * verification code typed into a URL by a member of the public is neither.
 */
function encode(segment: string): string {
  return encodeURIComponent(segment);
}

/**
 * Params objects to query strings.
 *
 * Every params type in the contracts is a flat record of optional strings,
 * numbers, booleans and a nullable cursor — so this is a widening rather than
 * a transformation, and the transport drops the empty entries.
 */
function toQuery(params: Record<string, unknown> | undefined): RequestOptions["query"] {
  if (!params) return undefined;

  const query: NonNullable<RequestOptions["query"]> = {};

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      query[key] = value;
    }
  }

  return query;
}
