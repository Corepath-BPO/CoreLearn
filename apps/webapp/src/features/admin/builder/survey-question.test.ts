import { describe, expect, it } from "vitest";
import { SurveyContentSchema } from "@corelearn/contracts";

import { newSurveyQuestion, ratingRowLabel } from "./survey-question";

/** DECISIONS 282: a new rating's ends are suggested, not stored. */

describe("a new rating question", () => {
  it("stores no words for its ends", () => {
    const question = newSurveyQuestion("RATING");
    expect(question).toMatchObject({ type: "RATING", lowLabel: "", highLabel: "" });
  });

  it("is a question the survey can save once it asks something", () => {
    const question = { ...newSurveyQuestion("RATING"), prompt: "How clear was it?" };
    const survey = { type: "SURVEY", anonymous: false, questions: [question] };
    expect(SurveyContentSchema.safeParse(survey).success).toBe(true);
  });
});

describe("ratingRowLabel", () => {
  const ends = { lowLabel: "Not useful", highLabel: "Very useful" };

  it("puts the words beside 1 and 5", () => {
    expect(ratingRowLabel(1, ends)).toBe("1 — Not useful");
    expect(ratingRowLabel(3, ends)).toBe("3");
    expect(ratingRowLabel(5, ends)).toBe("5 — Very useful");
  });

  it("leaves the dash off an end with no words", () => {
    expect(ratingRowLabel(1, { lowLabel: "", highLabel: "" })).toBe("1");
  });
});
