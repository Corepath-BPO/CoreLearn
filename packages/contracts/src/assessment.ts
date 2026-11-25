import { z } from "zod";

import { AssetPathSchema, IdSchema, IsoDateTimeSchema } from "./primitives";
import { FeedbackModeSchema, SubmissionStatusSchema } from "./enums";

/**
 * Quizzes, questions, attempts, assignments and submissions.
 *
 * Question is a discriminated union on `type`. A single shared `correctAnswer`
 * field would have to be `unknown` and every grader would re-narrow it; this
 * way each question type carries exactly the answer shape it can be graded
 * against, and the quiz builder gets exhaustiveness for free.
 */

export const QuestionOptionSchema = z.object({
  id: IdSchema,
  text: z.string().min(1),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

const questionBase = {
  id: IdSchema,
  prompt: z.string().min(1),
  /** Shown after answering when the quiz allows instant feedback. */
  explanation: z.string().nullable(),
  points: z.number().int().positive(),
};

export const SingleChoiceQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("SINGLE"),
  options: z.array(QuestionOptionSchema).min(2),
  correctOptionId: IdSchema,
});

export const MultipleChoiceQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("MULTIPLE"),
  options: z.array(QuestionOptionSchema).min(2),
  correctOptionIds: z.array(IdSchema).min(1),
});

export const TrueFalseQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("TRUE_FALSE"),
  correctAnswer: z.boolean(),
});

export const FillBlankQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("FILL_BLANK"),
  /** Any of these counts as correct; compared case-insensitively. */
  acceptedAnswers: z.array(z.string().min(1)).min(1),
});

export const MatchingQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("MATCHING"),
  pairs: z
    .array(z.object({ id: IdSchema, left: z.string().min(1), right: z.string().min(1) }))
    .min(2),
});

export const OrderingQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("ORDERING"),
  /** Stored in the correct order; shuffled for the learner. */
  items: z.array(z.object({ id: IdSchema, text: z.string().min(1) })).min(2),
});

export const FreeTextQuestionSchema = z.object({
  ...questionBase,
  type: z.literal("FREE_TEXT"),
  /** Free text is graded by a person, so there is no key — only guidance. */
  sampleAnswer: z.string().nullable(),
});

export const QuestionSchema = z.discriminatedUnion("type", [
  SingleChoiceQuestionSchema,
  MultipleChoiceQuestionSchema,
  TrueFalseQuestionSchema,
  FillBlankQuestionSchema,
  MatchingQuestionSchema,
  OrderingQuestionSchema,
  FreeTextQuestionSchema,
]);
export type Question = z.infer<typeof QuestionSchema>;

export const QuizSchema = z.object({
  id: IdSchema,
  unitId: IdSchema,
  title: z.string().min(1),
  /** Percentage needed to pass. */
  passMark: z.number().int().min(1).max(100),
  timeLimitSeconds: z.number().int().positive().nullable(),
  /** Null means unlimited attempts. */
  attemptsAllowed: z.number().int().positive().nullable(),
  shuffleQuestions: z.boolean(),
  feedbackMode: FeedbackModeSchema,
  questions: z.array(QuestionSchema),
});
export type Quiz = z.infer<typeof QuizSchema>;

/**
 * What the learner is shown. The answer keys are stripped, because a quiz the
 * browser can read the answers out of is not a quiz.
 */
export const QuizForLearnerSchema = QuizSchema.omit({ questions: true }).extend({
  questionCount: z.number().int().nonnegative(),
  totalPoints: z.number().int().nonnegative(),
  questions: z.array(
    z.discriminatedUnion("type", [
      SingleChoiceQuestionSchema.omit({ correctOptionId: true, explanation: true }),
      MultipleChoiceQuestionSchema.omit({ correctOptionIds: true, explanation: true }),
      TrueFalseQuestionSchema.omit({ correctAnswer: true, explanation: true }),
      FillBlankQuestionSchema.omit({ acceptedAnswers: true, explanation: true }),
      MatchingQuestionSchema.omit({ explanation: true }),
      OrderingQuestionSchema.omit({ explanation: true }),
      FreeTextQuestionSchema.omit({ sampleAnswer: true, explanation: true }),
    ]),
  ),
});
export type QuizForLearner = z.infer<typeof QuizForLearnerSchema>;

/** One learner answer, shaped by the question it answers. */
export const QuizAnswerSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("SINGLE"),
    questionId: IdSchema,
    optionId: IdSchema.nullable(),
  }),
  z.object({
    type: z.literal("MULTIPLE"),
    questionId: IdSchema,
    optionIds: z.array(IdSchema),
  }),
  z.object({
    type: z.literal("TRUE_FALSE"),
    questionId: IdSchema,
    value: z.boolean().nullable(),
  }),
  z.object({ type: z.literal("FILL_BLANK"), questionId: IdSchema, text: z.string() }),
  z.object({
    type: z.literal("MATCHING"),
    questionId: IdSchema,
    matches: z.array(z.object({ leftId: IdSchema, rightId: IdSchema })),
  }),
  z.object({
    type: z.literal("ORDERING"),
    questionId: IdSchema,
    itemIds: z.array(IdSchema),
  }),
  z.object({ type: z.literal("FREE_TEXT"), questionId: IdSchema, text: z.string() }),
]);
export type QuizAnswer = z.infer<typeof QuizAnswerSchema>;

/** Per-question outcome, used by the results screen and "retry the ones I missed". */
export const QuestionResultSchema = z.object({
  questionId: IdSchema,
  correct: z.boolean(),
  pointsAwarded: z.number().int().nonnegative(),
  explanation: z.string().nullable(),
  /**
   * True while a person still has to read this answer.
   *
   * Only a written answer is ever true, and only when something was actually
   * written — a blank one has nothing to read and is a miss like any other.
   * `correct` and `pointsAwarded` mean nothing until this turns false.
   */
  needsMarking: z.boolean(),
  /** What the marker said about this one answer. Null until marked. */
  markerComment: z.string().nullable(),
});
export type QuestionResult = z.infer<typeof QuestionResultSchema>;

export const QuizAttemptSchema = z.object({
  id: IdSchema,
  quizId: IdSchema,
  userId: IdSchema,
  attemptNumber: z.number().int().positive(),
  answers: z.array(QuizAnswerSchema),
  results: z.array(QuestionResultSchema),
  /**
   * Percentage.
   *
   * While `awaitingMarking` is true this is the automatically marked part
   * only, out of the points those questions were worth. It is recalculated
   * over everything once the last written answer has been read.
   */
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  /** True while any written answer is still waiting for a person. */
  awaitingMarking: z.boolean(),
  startedAt: IsoDateTimeSchema,
  submittedAt: IsoDateTimeSchema.nullable(),
});
export type QuizAttempt = z.infer<typeof QuizAttemptSchema>;

/**
 * One written answer waiting to be read.
 *
 * Carries the prompt, the sample answer and who wrote it, so the marking
 * queue is a list somebody can work through without opening each quiz to
 * find out what was being asked.
 */
export const PendingAnswerSchema = z.object({
  attemptId: IdSchema,
  questionId: IdSchema,
  userId: IdSchema,
  quizTitle: z.string().min(1),
  courseTitle: z.string().min(1),
  prompt: z.string().min(1),
  /** What the author said a good answer looks like. Learners never see it. */
  sampleAnswer: z.string().nullable(),
  answerText: z.string().min(1),
  pointsAvailable: z.number().int().positive(),
  submittedAt: IsoDateTimeSchema,
});
export type PendingAnswer = z.infer<typeof PendingAnswerSchema>;

export const AssignmentSchema = z.object({
  id: IdSchema,
  unitId: IdSchema,
  title: z.string().min(1),
  instructions: z.string().min(1),
  dueAt: IsoDateTimeSchema.nullable(),
  allowFiles: z.boolean(),
  allowText: z.boolean(),
  acceptedFileTypes: z.array(z.string()),
  maxFileSizeBytes: z.number().int().positive(),
});
export type Assignment = z.infer<typeof AssignmentSchema>;

/**
 * A new assignment's brief, addressed to the author. Written to be obviously
 * unfinished: the publish check refuses it, and a learner never sees a lesson
 * still holding it. DECISIONS 233, 235.
 */
export const ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER =
  "Describe what you want people to hand in, and what a good answer looks like.";

/**
 * The kinds of file an assignment can take, as the brief editor offers them.
 * Each is a set of extensions the file service already knows how to check and
 * serve. DECISIONS 235.
 */
export const ASSIGNMENT_FILE_KINDS = [
  { label: "PDF", extensions: [".pdf"] },
  { label: "Word", extensions: [".docx", ".doc"] },
  { label: "Plain text", extensions: [".txt"] },
  { label: "Excel or CSV", extensions: [".xlsx", ".csv"] },
  { label: "PowerPoint", extensions: [".pptx"] },
  { label: "Images", extensions: [".png", ".jpg", ".jpeg"] },
] as const;

export const ASSIGNMENT_FILE_EXTENSIONS: readonly string[] =
  ASSIGNMENT_FILE_KINDS.flatMap((kind) => kind.extensions);

export const SubmissionFileSchema = z.object({
  id: IdSchema,
  fileName: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  /**
   * A signed URL from object storage in phase 2, a bundled path today — an
   * AssetPath covers both. It was UrlSchema, which meant the mock's own
   * `/media/...` download threw the moment anyone attached a file.
   */
  url: AssetPathSchema,
});
export type SubmissionFile = z.infer<typeof SubmissionFileSchema>;

/**
 * One event in a submission's life.
 *
 * A submission that can be sent back and redone is a conversation, not a
 * single row, and the learner needs to see what was said the last time round
 * — the top-level `feedback` only ever holds the most recent note. The current
 * state stays on the submission itself; this is the record of how it got there.
 */
export const SubmissionEventSchema = z.object({
  id: IdSchema,
  kind: z.enum(["SUBMITTED", "GRADED", "RETURNED"]),
  at: IsoDateTimeSchema,
  /** Who did it — the learner's own name, or the person marking. */
  actorName: z.string().min(1),
  grade: z.number().int().min(0).max(100).nullable(),
  note: z.string().nullable(),
});
export type SubmissionEvent = z.infer<typeof SubmissionEventSchema>;

export const SubmissionSchema = z.object({
  id: IdSchema,
  assignmentId: IdSchema,
  userId: IdSchema,
  files: z.array(SubmissionFileSchema),
  text: z.string().nullable(),
  status: SubmissionStatusSchema,
  /** Percentage, once marked. */
  grade: z.number().int().min(0).max(100).nullable(),
  feedback: z.string().nullable(),
  gradedById: IdSchema.nullable(),
  submittedAt: IsoDateTimeSchema,
  gradedAt: IsoDateTimeSchema.nullable(),
  /** Oldest first. Always holds at least the first SUBMITTED event. */
  history: z.array(SubmissionEventSchema),
});
export type Submission = z.infer<typeof SubmissionSchema>;

/**
 * A row of the marking queue: a submission, and what it was for. The queue
 * said only "Assignment · handed in Today", so a marker with several courses
 * could not tell what they were about to read. DECISIONS 244.
 */
export const GradingQueueItemSchema = SubmissionSchema.extend({
  assignmentTitle: z.string().min(1),
  courseId: IdSchema,
  courseTitle: z.string().min(1),
});
export type GradingQueueItem = z.infer<typeof GradingQueueItemSchema>;
