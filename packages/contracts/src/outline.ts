/**
 * What an outline plan may name, for the API's `planOutline` and the mock's
 * `sections.plan` alike (DECISIONS 276, 288): only this course's modules and
 * lessons, and each of them once. Making the changes is the caller's — one
 * writes rows in a transaction, the other edits its store.
 */

export type OutlinePlan = {
  modules: readonly {
    id: string | null;
    lessons: readonly { id: string | null }[];
  }[];
};

export type OutlinePlanCheck = {
  /** The existing modules the plan keeps, in its order. */
  keptSectionIds: string[];
  /** The existing lessons the plan keeps, in its order. */
  keptUnitIds: string[];
  /**
   * What is wrong with the plan, or null. An unknown module or lesson is
   * reported as not found, a repeated one as not allowed.
   */
  problem: "UNKNOWN_MODULE" | "UNKNOWN_LESSON" | "REPEATED" | null;
};

export const OUTLINE_REPEATED_MESSAGE = "The outline names a module or a lesson twice.";

export function checkOutlinePlan(
  plan: OutlinePlan,
  existing: { sectionIds: ReadonlySet<string>; unitIds: ReadonlySet<string> },
): OutlinePlanCheck {
  const keptSectionIds = plan.modules.flatMap((module) =>
    module.id === null ? [] : [module.id],
  );
  const keptUnitIds = plan.modules.flatMap((module) =>
    module.lessons.flatMap((lesson) => (lesson.id === null ? [] : [lesson.id])),
  );

  const problem = keptSectionIds.some((id) => !existing.sectionIds.has(id))
    ? "UNKNOWN_MODULE"
    : keptUnitIds.some((id) => !existing.unitIds.has(id))
      ? "UNKNOWN_LESSON"
      : new Set(keptSectionIds).size !== keptSectionIds.length ||
          new Set(keptUnitIds).size !== keptUnitIds.length
        ? "REPEATED"
        : null;

  return { keptSectionIds, keptUnitIds, problem };
}
