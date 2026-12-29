import type {
  AcceptInviteRequest,
  AdminDashboard,
  Badge,
  Assignment,
  CatalogParams,
  Certificate,
  CertificateListParams,
  CertificateRow,
  CertificateTemplateSummary,
  CertificateVerification,
  ConfirmSignupRequest,
  Course,
  CourseCompletion,
  CourseCompletionRow,
  CourseDeleteCheck,
  CourseDetail,
  SubmitSurveyRequest,
  SurveyResults,
  CourseListParams,
  CourseOutline,
  CourseStagesAndLevels,
  CourseSummary,
  CreateCourseFromTemplateRequest,
  CreateCourseRequest,
  CreatedFromTemplate,
  PublishCourseRequest,
  PublishResult,
  ImportCourseParams,
  ImportedCourse,
  ImportedLesson,
  CursorParams,
  DeleteOrganisationRequest,
  CreateNoteRequest,
  CreateSectionRequest,
  CreateUnitRequest,
  EnrolPreview,
  EnrolRequest,
  EnrolledCourse,
  Enrollment,
  EnrollmentListParams,
  ForgotPasswordRequest,
  FrontDoorSignIn,
  FrontDoorSignInRequest,
  GamificationSummary,
  GradeSubmissionRequest,
  GradingQueueItem,
  GradingQueueParams,
  Group,
  InvitePreview,
  ChangeRoleRequest,
  InviteUsersRequest,
  Leaderboard,
  LeaderboardPeriod,
  LeaderboardScope,
  Level,
  LearnerHome,
  LearnerProgressRow,
  LearningPath,
  LoginRequest,
  MarkQuizAnswerRequest,
  MyLearningParams,
  Note,
  NoteWithContext,
  Notification,
  OrganisationSettings,
  Paginated,
  PendingAnswer,
  PathDetail,
  PlayerUnit,
  PublishCheck,
  Quiz,
  QuizAnswer,
  QuestionResult,
  QuizAttempt,
  QuizForLearner,
  PlanOutlineRequest,
  ReorderSectionsRequest,
  ReorderUnitsRequest,
  SaveQuizRequest,
  RecordProgressRequest,
  RedeemHandoffRequest,
  ReportRange,
  ExportableReport,
  SaveBadgeRequest,
  SaveCertificateTemplateRequest,
  SaveGroupRequest,
  SavePathRequest,
  SetGroupMembersRequest,
  SignupConfirmed,
  SignupRequest,
  SignupStarted,
  SlugAvailability,
  StoredFile,
  ResetPasswordRequest,
  Seats,
  Session,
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

/**
 * The seam between screens and data.
 *
 * Screens never import a client directly — they call the TanStack Query hooks,
 * which call whichever client the ApiClientProvider supplied. Phase 1 supplies
 * MockApiClient; phase 2 supplies HttpApiClient against the NestJS API at
 * `/api/v1`. Both implement this interface, which is what makes "no screen
 * changes when the real API lands" a structural guarantee rather than a hope.
 *
 * Methods are grouped by resource, matching the API modules in phase 2.
 */
/**
 * Which area a client serves. "teaching" is the instructor area, whose
 * requests see the courses the viewer teaches; see docs/DECISIONS.md 216.
 */
export type ClientView = "teaching";

/** How an upload reports progress, and how it is called off. */
export type UploadOptions = {
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

export interface ApiClient {
  readonly auth: {
    login(input: LoginRequest): Promise<Session>;
    logout(): Promise<void>;
    /** Throws UNAUTHENTICATED when there is no session. */
    me(): Promise<Session>;
    forgotPassword(input: ForgotPasswordRequest): Promise<void>;
    resetPassword(input: ResetPasswordRequest): Promise<void>;
    invitePreview(token: string): Promise<InvitePreview>;
    acceptInvite(input: AcceptInviteRequest): Promise<Session>;
    /** At an organisation's address: trades a handoff from the bare domain for a session. */
    redeemHandoff(input: RedeemHandoffRequest): Promise<Session>;
  };

  /**
   * The bare domain, which belongs to no organisation: signing in there names
   * the organisations the password opens and hands off to one of them, and a
   * forgotten password is reset at each. See docs/DECISIONS.md 212.
   */
  readonly frontDoor: {
    signIn(input: FrontDoorSignInRequest): Promise<FrontDoorSignIn>;
    forgotPassword(input: ForgotPasswordRequest): Promise<void>;
  };

  readonly me: {
    home(): Promise<LearnerHome>;
    learning(params?: MyLearningParams): Promise<Paginated<EnrolledCourse>>;
    updatePreferences(preferences: UserPreferences): Promise<User>;
  };

  readonly courses: {
    list(params?: CourseListParams): Promise<Paginated<CourseSummary>>;
    catalog(params?: CatalogParams): Promise<Paginated<CourseSummary>>;
    /** The levels the catalogue's courses use, for its Level filter. DECISIONS 277. */
    catalogLevels(): Promise<string[]>;
    /** The catalogue's: published, catalogue-visible courses only. */
    categories(): Promise<string[]>;
    /** Every category any course uses, drafts and hidden ones included. Admin. */
    allCategories(): Promise<string[]>;
    /** Every stage and level any course uses, drafts included. Admin. DECISIONS 272. */
    stagesAndLevels(): Promise<CourseStagesAndLevels>;
    bySlug(slug: string): Promise<CourseDetail>;
    /** The admin side works in ids; slugs are a learner-facing thing. */
    byId(courseId: string): Promise<CourseDetail>;
    outline(courseId: string): Promise<CourseOutline>;
    create(input: CreateCourseRequest): Promise<Course>;
    /**
     * A draft course from a Word document (split at its headings into
     * modules and lessons) or a PDF (one lesson showing it), with no AI.
     * The title and category are optional. DECISIONS 303.
     */
    importDocument(
      params: ImportCourseParams,
      file: File,
      options?: UploadOptions,
    ): Promise<ImportedCourse>;
    update(courseId: string, input: UpdateCourseRequest): Promise<Course>;
    publishCheck(courseId: string): Promise<PublishCheck>;
    /**
     * A course, its outline and its settings from a template; for onboarding,
     * the learning path the builder hands over to. DECISIONS 302.
     */
    createFromTemplate(
      input: CreateCourseFromTemplateRequest,
    ): Promise<CreatedFromTemplate>;
    /**
     * Publishing an archived course is what restores it. With `assign`, the
     * people and groups are enrolled in the same step, and the result says how
     * many will be emailed; on a course already published it only enrols.
     * DECISIONS 302.
     */
    publish(courseId: string, input?: PublishCourseRequest): Promise<PublishResult>;
    archive(courseId: string): Promise<Course>;
    deleteCheck(courseId: string): Promise<CourseDeleteCheck>;
    /** Refused for a course anybody has been enrolled on; archive that instead. */
    remove(courseId: string): Promise<void>;
  };

  /**
   * Section authoring.
   *
   * Every mutation returns the whole `CourseDetail` rather than the thing it
   * touched. The builder's state is the outline, and a rename that shifted a
   * unit's numbering while returning only the section would leave the screen
   * subtly wrong until the next refetch.
   */
  readonly sections: {
    create(input: CreateSectionRequest): Promise<CourseDetail>;
    rename(sectionId: string, title: string): Promise<CourseDetail>;
    remove(sectionId: string): Promise<CourseDetail>;
    reorder(input: ReorderSectionsRequest): Promise<CourseDetail>;
    /**
     * The whole outline in one call: modules and lessons made, renamed,
     * moved and removed to match the list. DECISIONS 276.
     */
    plan(input: PlanOutlineRequest): Promise<CourseDetail>;
  };

  readonly units: {
    /** Seeded with placeholder content — the content union has no empty case. */
    create(input: CreateUnitRequest): Promise<CourseDetail>;
    update(unitId: string, input: UpdateUnitRequest): Promise<CourseDetail>;
    /** An assignment lesson's brief and what may be handed in. */
    updateAssignmentBrief(
      unitId: string,
      input: UpdateAssignmentBriefRequest,
    ): Promise<CourseDetail>;
    remove(unitId: string): Promise<CourseDetail>;
    /** Also how a unit moves between sections. */
    reorder(input: ReorderUnitsRequest): Promise<CourseDetail>;
    /**
     * A Word document (its text, a block to each section) or a PDF (one block
     * showing it) as the page for a lesson's editor, with no AI. Nothing is
     * saved to any lesson; the editor saves it. DECISIONS 305.
     */
    importDocument(file: File, options?: UploadOptions): Promise<ImportedLesson>;
  };

  readonly enrollments: {
    list(params?: EnrollmentListParams): Promise<Paginated<Enrollment>>;
    forCourse(courseSlug: string): Promise<EnrolledCourse | null>;
    selfEnrol(courseId: string): Promise<EnrolledCourse>;
    preview(input: EnrolRequest): Promise<EnrolPreview>;
    create(input: EnrolRequest): Promise<{ created: number }>;
    resetProgress(enrollmentId: string): Promise<Enrollment>;
  };

  readonly progress: {
    unit(courseSlug: string, unitId: string): Promise<PlayerUnit>;
    record(input: RecordProgressRequest): Promise<Enrollment>;
    /** Returns the celebration payload when this completed the course. */
    completeUnit(input: RecordProgressRequest): Promise<{
      enrollment: Enrollment;
      completion: CourseCompletion | null;
    }>;
  };

  readonly quizzes: {
    forLearner(quizId: string): Promise<QuizForLearner>;
    attempts(quizId: string): Promise<QuizAttempt[]>;
    start(quizId: string): Promise<QuizAttempt>;
    /**
     * Grades a single answer, for quizzes with INSTANT feedback.
     *
     * The learner's copy of a quiz has the answer key stripped, so the client
     * cannot mark its own work — which is the point. Instant feedback
     * therefore costs a round trip per question rather than being free.
     *
     * Within the learner's open attempt, which keeps the first answer checked
     * for each question: that is the answer submitted for it, and checking
     * again returns the verdict on it rather than on the new one.
     */
    checkAnswer(
      quizId: string,
      attemptId: string,
      answer: QuizAnswer,
    ): Promise<QuestionResult>;
    submit(attemptId: string, answers: QuizAnswer[]): Promise<QuizAttempt>;
    /** The authoring side: the quiz with its answer key, for an instructor. */
    forAuthor(quizId: string): Promise<Quiz>;
    save(input: SaveQuizRequest): Promise<Quiz>;
    /**
     * Written answers nobody has read yet, oldest first.
     *
     * One row per answer rather than per attempt: a marker works through
     * answers, and an attempt with two written questions is two decisions.
     */
    markingQueue(params?: CursorParams): Promise<Paginated<PendingAnswer>>;
    /** Marks one written answer and rescores the attempt it belongs to. */
    markAnswer(input: MarkQuizAnswerRequest): Promise<QuizAttempt>;
  };

  /** A survey lesson's answers, and its results. DECISIONS 217. */
  readonly surveys: {
    /** Completes the lesson. Refused a second time. */
    submit(input: SubmitSurveyRequest): Promise<void>;
    results(unitId: string): Promise<SurveyResults>;
  };

  readonly assignments: {
    get(assignmentId: string): Promise<Assignment>;
    mySubmission(assignmentId: string): Promise<Submission | null>;
    submit(input: SubmitAssignmentRequest): Promise<Submission>;
    gradingQueue(params?: GradingQueueParams): Promise<Paginated<GradingQueueItem>>;
    grade(input: GradeSubmissionRequest): Promise<Submission>;
  };

  readonly paths: {
    list(): Promise<LearningPath[]>;
    bySlug(slug: string): Promise<PathDetail>;
    byId(pathId: string): Promise<PathDetail>;
    save(input: SavePathRequest): Promise<LearningPath>;
    remove(pathId: string): Promise<void>;
  };

  readonly certificates: {
    mine(): Promise<Certificate[]>;
    get(certificateId: string): Promise<Certificate>;
    verify(code: string): Promise<CertificateVerification>;
    /** Every certificate the organisation has issued, for admins. */
    list(params?: CertificateListParams): Promise<Paginated<CertificateRow>>;
    /**
     * Withdraws one. There is no undo: a revoked certificate stops verifying,
     * which is the whole point of revoking it.
     */
    revoke(certificateId: string): Promise<void>;
    /** The organisation's templates, for choosing one on a course or path. */
    templates(): Promise<CertificateTemplateSummary[]>;
    createTemplate(
      input: SaveCertificateTemplateRequest,
    ): Promise<CertificateTemplateSummary>;
    updateTemplate(
      templateId: string,
      input: SaveCertificateTemplateRequest,
    ): Promise<CertificateTemplateSummary>;
  };

  readonly gamification: {
    summary(): Promise<GamificationSummary>;
    leaderboard(scope: LeaderboardScope, period: LeaderboardPeriod): Promise<Leaderboard>;
    badges(): Promise<Badge[]>;
    saveBadge(input: SaveBadgeRequest): Promise<Badge>;
    removeBadge(badgeId: string): Promise<void>;
    levels(): Promise<Level[]>;
  };

  readonly notes: {
    list(): Promise<NoteWithContext[]>;
    forUnit(unitId: string): Promise<Note[]>;
    create(input: CreateNoteRequest): Promise<Note>;
    update(noteId: string, body: string): Promise<Note>;
    remove(noteId: string): Promise<void>;
  };

  readonly notifications: {
    list(): Promise<Notification[]>;
    unreadCount(): Promise<number>;
    markRead(notificationId: string): Promise<Notification>;
    markAllRead(): Promise<void>;
  };

  readonly users: {
    list(params?: UserListParams): Promise<Paginated<User>>;
    get(userId: string): Promise<UserDetail>;
    invite(input: InviteUsersRequest): Promise<{ invited: number }>;
    /** How many people the organisation has room for, and how many places are taken. */
    seats(): Promise<Seats>;
    /** Learner, instructor or administrator. Never your own, nor the owner's. */
    changeRole(userId: string, input: ChangeRoleRequest): Promise<User>;
    deactivate(userId: string): Promise<User>;
    reactivate(userId: string): Promise<User>;
    /** A fresh link for somebody who has not accepted yet; their older links stop working. */
    resendInvitation(userId: string): Promise<User>;
  };

  readonly groups: {
    list(): Promise<Group[]>;
    get(groupId: string): Promise<Group>;
    save(input: SaveGroupRequest): Promise<Group>;
    /** Sets the whole membership rather than adding to it. */
    setMembers(input: SetGroupMembersRequest): Promise<Group>;
    remove(groupId: string): Promise<void>;
  };

  readonly reports: {
    dashboard(): Promise<AdminDashboard>;
    courseCompletion(range: ReportRange): Promise<CourseCompletionRow[]>;
    learnerProgress(range: ReportRange): Promise<LearnerProgressRow[]>;
    /**
     * A report as a CSV the API builds. Refused without `report:export`, and
     * with FEATURE_OFF when the organisation's plan has no export. DECISIONS 316.
     */
    exportCsv(
      report: ExportableReport,
      range: ReportRange,
    ): Promise<{ fileName: string; data: Blob }>;
  };

  readonly settings: {
    tenant(): Promise<Tenant>;
    updateTenant(input: UpdateTenantRequest): Promise<Tenant>;
    /** What only administrators see: allowed domains, email, default certificate, owner. */
    organisation(): Promise<OrganisationSettings>;
    updateOrganisation(
      input: UpdateOrganisationSettingsRequest,
    ): Promise<OrganisationSettings>;
    /** Owner only. To an active administrator. */
    transferOwnership(input: TransferOwnershipRequest): Promise<OrganisationSettings>;
    /** Owner only. Everything, as one JSON file. */
    exportData(): Promise<{ fileName: string; data: Blob }>;
    /** Owner only, with the address typed out. Signs the owner out. */
    deleteOrganisation(input: DeleteOrganisationRequest): Promise<void>;
  };

  /**
   * Uploads. A file goes up on its own, the moment it is chosen, and comes
   * back as an address; the form it was for then saves that address like any
   * other — a logo field, a cover, a lesson, the files of a hand-in.
   */
  readonly files: {
    /**
     * `onProgress` is told how much has been sent, 0 to 1 — worth having for
     * a video, where an upload can take minutes. `signal` cancels it.
     */
    upload(
      params: UploadFileParams,
      file: File,
      options?: UploadOptions,
    ): Promise<StoredFile>;
    /** An uploaded file's name, type and size, by its id. */
    details(fileId: string): Promise<StoredFile>;
  };

  /**
   * Creating an organisation. Asking sends an email; its link, on the front
   * door, confirms, which creates the organisation and answers with a handoff
   * that its own address trades for its first administrator's session.
   */
  readonly signup: {
    availability(slug: string): Promise<SlugAvailability>;
    request(input: SignupRequest): Promise<SignupStarted>;
    confirm(input: ConfirmSignupRequest): Promise<SignupConfirmed>;
  };
}
