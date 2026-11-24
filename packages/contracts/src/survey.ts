import { z } from "zod";

import { UserSummarySchema } from "./org";
import { IdSchema, IsoDateTimeSchema } from "./primitives";

/**
 * Surveys: a lesson of questions with no right answers, whose responses are
 * read as totals by the people running the course. DECISIONS 217.
 *
 * The questions live in the lesson itself, as a page's blocks do, so they
 * are edited and saved with it. The responses are rows of their own.
 */

export const SurveyOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1, "Give the choice some words"),
});
export type SurveyOption = z.infer<typeof SurveyOptionSchema>;

const questionBase = {
  id: z.string().min(1),
  prompt: z.string().trim().min(1, "Ask something"),
  /** Optional questions can be skipped; required ones hold back Submit. */
  required: z.boolean(),
};

export const SurveyQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    ...questionBase,
    type: z.literal("SINGLE"),
    options: z.array(SurveyOptionSchema).min(2, "Give at least two choices"),
  }),
  z.object({
    ...questionBase,
    type: z.literal("MULTIPLE"),
    options: z.array(SurveyOptionSchema).min(2, "Give at least two choices"),
  }),
  /** One to five, with words for the two ends. */
  z.object({
    ...questionBase,
    type: z.literal("RATING"),
    lowLabel: z.string().trim(),
    highLabel: z.string().trim(),
  }),
  z.object({ ...questionBase, type: z.literal("TEXT") }),
]);
export type SurveyQuestion = z.infer<typeof SurveyQuestionSchema>;
export type SurveyQuestionType = SurveyQuestion["type"];

export const SurveyContentSchema = z
  .object({
    type: z.literal("SURVEY"),
    /**
     * Anonymous: a response is kept without who gave it, and the results
     * show totals and unnamed comments. Otherwise the course's admins and
     * instructors see who answered what.
     */
    anonymous: z.boolean(),
    questions: z.array(SurveyQuestionSchema),
  })
  .superRefine((survey, context) => {
    const ids = new Set<string>();
    survey.questions.forEach((question, index) => {
      if (ids.has(question.id)) {
        context.addIssue({
          code: "custom",
          path: ["questions", index, "id"],
          message: "Two questions share an id.",
        });
      }
      ids.add(question.id);
      if (question.type === "SINGLE" || question.type === "MULTIPLE") {
        const optionIds = new Set(question.options.map((option) => option.id));
        if (optionIds.size !== question.options.length) {
          context.addIssue({
            code: "custom",
            path: ["questions", index, "options"],
            message: "Two choices share an id.",
          });
        }
      }
    });
  });
export type SurveyContent = z.infer<typeof SurveyContentSchema>;

export const SurveyAnswerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("SINGLE"), questionId: z.string(), optionId: z.string() }),
  z.object({
    type: z.literal("MULTIPLE"),
    questionId: z.string(),
    optionIds: z.array(z.string()).min(1),
  }),
  z.object({
    type: z.literal("RATING"),
    questionId: z.string(),
    value: z.number().int().min(1).max(5),
  }),
  z.object({
    type: z.literal("TEXT"),
    questionId: z.string(),
    text: z.string().trim().min(1),
  }),
]);
export type SurveyAnswer = z.infer<typeof SurveyAnswerSchema>;

export const SubmitSurveyRequestSchema = z.object({
  unitId: IdSchema,
  /** Skipped optional questions are simply left out. */
  answers: z.array(SurveyAnswerSchema),
});
export type SubmitSurveyRequest = z.infer<typeof SubmitSurveyRequestSchema>;

/** One question's results. Who gave an answer is null on an anonymous survey. */
export const SurveyQuestionResultSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("SINGLE"),
    questionId: z.string(),
    prompt: z.string(),
    answered: z.number().int().nonnegative(),
    options: z.array(
      z.object({ optionId: z.string(), text: z.string(), count: z.number().int() }),
    ),
  }),
  z.object({
    type: z.literal("MULTIPLE"),
    questionId: z.string(),
    prompt: z.string(),
    answered: z.number().int().nonnegative(),
    options: z.array(
      z.object({ optionId: z.string(), text: z.string(), count: z.number().int() }),
    ),
  }),
  z.object({
    type: z.literal("RATING"),
    questionId: z.string(),
    prompt: z.string(),
    answered: z.number().int().nonnegative(),
    lowLabel: z.string(),
    highLabel: z.string(),
    /** How many gave 1, 2, 3, 4 and 5. */
    counts: z.array(z.number().int().nonnegative()).length(5),
    average: z.number().nullable(),
  }),
  z.object({
    type: z.literal("TEXT"),
    questionId: z.string(),
    prompt: z.string(),
    answered: z.number().int().nonnegative(),
    answers: z.array(
      z.object({
        text: z.string(),
        by: UserSummarySchema.nullable(),
        submittedAt: IsoDateTimeSchema,
      }),
    ),
  }),
]);
export type SurveyQuestionResult = z.infer<typeof SurveyQuestionResultSchema>;

export const SurveyResultsSchema = z.object({
  unitId: IdSchema,
  anonymous: z.boolean(),
  responseCount: z.number().int().nonnegative(),
  questions: z.array(SurveyQuestionResultSchema),
  /** Who has answered, newest first — null on an anonymous survey. */
  respondents: z
    .array(z.object({ user: UserSummarySchema, submittedAt: IsoDateTimeSchema }))
    .nullable(),
});
export type SurveyResults = z.infer<typeof SurveyResultsSchema>;

/** What a new survey lesson starts with: one question worth keeping. */
export function newSurvey(questionId: string): SurveyContent {
  return {
    type: "SURVEY",
    anonymous: false,
    questions: [
      {
        id: questionId,
        type: "RATING",
        prompt: "How useful was this course?",
        required: true,
        lowLabel: "Not useful",
        highLabel: "Very useful",
      },
    ],
  };
}

/**
 * Totals from a set of responses. Shared by the API and the mock so the two
 * cannot count differently; `who` is null for an anonymous survey.
 */
export function tallySurvey(
  survey: SurveyContent,
  responses: readonly {
    answers: readonly SurveyAnswer[];
    who: z.infer<typeof UserSummarySchema> | null;
    submittedAt: string;
  }[],
): SurveyQuestionResult[] {
  return survey.questions.map((question): SurveyQuestionResult => {
    const given = responses.flatMap((response) => {
      const answer = response.answers.find((a) => a.questionId === question.id);
      return answer ? [{ answer, response }] : [];
    });
    const base = {
      questionId: question.id,
      prompt: question.prompt,
      answered: given.length,
    };

    switch (question.type) {
      case "SINGLE":
      case "MULTIPLE":
        return {
          ...base,
          type: question.type,
          options: question.options.map((option) => ({
            optionId: option.id,
            text: option.text,
            count: given.filter(({ answer }) =>
              answer.type === "SINGLE"
                ? answer.optionId === option.id
                : answer.type === "MULTIPLE" && answer.optionIds.includes(option.id),
            ).length,
          })),
        };
      case "RATING": {
        const values = given.flatMap(({ answer }) =>
          answer.type === "RATING" ? [answer.value] : [],
        );
        return {
          ...base,
          type: "RATING",
          lowLabel: question.lowLabel,
          highLabel: question.highLabel,
          counts: [1, 2, 3, 4, 5].map(
            (value) => values.filter((v) => v === value).length,
          ),
          average:
            values.length === 0
              ? null
              : Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) /
                10,
        };
      }
      case "TEXT":
        return {
          ...base,
          type: "TEXT",
          answers: given.flatMap(({ answer, response }) =>
            answer.type === "TEXT"
              ? [
                  {
                    text: answer.text,
                    by: response.who,
                    submittedAt: response.submittedAt,
                  },
                ]
              : [],
          ),
        };
    }
  });
}

/**
 * Why a set of answers cannot be sent, or null when it can: a required
 * question left out, or an answer to a question the survey does not ask in
 * the shape it asks it. The API checks the same as the screen.
 */
export function surveyAnswersProblem(
  survey: SurveyContent,
  answers: readonly SurveyAnswer[],
): string | null {
  for (const answer of answers) {
    const question = survey.questions.find((q) => q.id === answer.questionId);
    if (question?.type !== answer.type) {
      return "One of those answers is to a question this survey does not ask.";
    }
    if (answer.type === "SINGLE" || answer.type === "MULTIPLE") {
      const known = new Set(
        question.type === "SINGLE" || question.type === "MULTIPLE"
          ? question.options.map((option) => option.id)
          : [],
      );
      const chosen = answer.type === "SINGLE" ? [answer.optionId] : answer.optionIds;
      if (!chosen.every((id) => known.has(id))) {
        return "One of those answers picks a choice the question does not offer.";
      }
    }
  }
  const missing = survey.questions.find(
    (question) =>
      question.required && !answers.some((answer) => answer.questionId === question.id),
  );
  return missing ? `Answer “${missing.prompt}” — it is needed.` : null;
}
