// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId, type SurveyContent } from "@corelearn/contracts";

import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";

/** Surveys on the mock, as the API has them. DECISIONS 217. */

const SAFETY = "crs_workplace-safety-essentials";

function client() {
  const config = new MockConfigStore({
    persona: "ADMIN",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  const as = (persona: Persona) => {
    config.set({ persona });
    return api;
  };
  return { api, as };
}

/** A survey lesson on the safety course, which the seeded learner is on. */
async function surveyLesson(anonymous: boolean) {
  const { api, as } = client();
  const course = await as("ADMIN").courses.byId(SAFETY);
  const before = new Set(course.sections.flatMap((s) => s.units.map((u) => u.id)));
  const after = await api.units.create({
    sectionId: toId(course.sections[0]!.id),
    title: "What did you think?",
    type: "SURVEY",
  });
  const unit = after.sections.flatMap((s) => s.units).find((u) => !before.has(u.id))!;
  const content = unit.content as SurveyContent;
  await api.units.update(unit.id, { content: { ...content, anonymous } });
  return { api, as, unitId: unit.id, questionId: content.questions[0]!.id };
}

describe("a survey", () => {
  it("is answered once, which finishes the lesson", async () => {
    const { as, unitId, questionId } = await surveyLesson(false);
    const learner = as("LEARNER");

    await learner.surveys.submit({
      unitId: toId(unitId),
      answers: [{ type: "RATING", questionId, value: 4 }],
    });
    await expect(
      learner.surveys.submit({
        unitId: toId(unitId),
        answers: [{ type: "RATING", questionId, value: 1 }],
      }),
    ).rejects.toThrow(/already answered/);
  });

  it("refuses a missing required answer", async () => {
    const { as, unitId } = await surveyLesson(false);
    await expect(
      as("LEARNER").surveys.submit({ unitId: toId(unitId), answers: [] }),
    ).rejects.toThrow(/needed/);
  });

  it("names who answered, unless it is anonymous", async () => {
    const named = await surveyLesson(false);
    await named.as("LEARNER").surveys.submit({
      unitId: toId(named.unitId),
      answers: [{ type: "RATING", questionId: named.questionId, value: 5 }],
    });
    const namedResults = await named.as("ADMIN").surveys.results(named.unitId);
    expect(namedResults.responseCount).toBe(1);
    expect(namedResults.respondents).toHaveLength(1);

    const hidden = await surveyLesson(true);
    await hidden.as("LEARNER").surveys.submit({
      unitId: toId(hidden.unitId),
      answers: [{ type: "RATING", questionId: hidden.questionId, value: 3 }],
    });
    const hiddenResults = await hidden.as("ADMIN").surveys.results(hidden.unitId);
    expect(hiddenResults.responseCount).toBe(1);
    expect(hiddenResults.respondents).toBeNull();
    expect(hiddenResults.questions[0]).toMatchObject({ type: "RATING", average: 3 });
  });
});
