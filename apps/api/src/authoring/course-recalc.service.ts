import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";

import { EnrollmentRollup } from "../progress/rollup.service.js";

/**
 * Keeping a course's stored totals true after the outline changes.
 *
 * `Course.estimatedMinutes` and `Course.unitCount` are sums over the outline,
 * stored because every catalogue card needs them and walking sections and
 * units to render a card is absurd. The contract says they are never entered
 * by hand; this is what makes that true.
 *
 * The second half matters more and is easier to forget: every enrolment on the
 * course also holds rolled-up totals, and adding a unit changes how many are
 * left for everybody already enrolled. An authoring change that updated the
 * course but not the enrolments would leave a learner's "2 lessons left"
 * pointing at a course that now has three.
 */
@Injectable()
export class CourseRecalc {
  constructor(private readonly rollup: EnrollmentRollup) {}

  async recompute(tx: Prisma.TransactionClient, courseId: string): Promise<void> {
    const units = await tx.unit.findMany({
      where: { section: { courseId } },
      select: { estimatedMinutes: true },
    });

    await tx.course.update({
      where: { id: courseId },
      data: {
        unitCount: units.length,
        estimatedMinutes: units.reduce((sum, unit) => sum + unit.estimatedMinutes, 0),
      },
    });

    /*
     * Then everybody on it.
     *
     * Sequential rather than parallel: they share one transaction, and Prisma
     * runs a transaction's statements on a single connection — firing them at
     * once would only queue them while making the failure harder to read.
     *
     * This is O(enrolments) on every outline edit, which is fine while a
     * course has tens of learners and would want a background job at
     * thousands. Noted rather than solved: the cost is real but the
     * alternative — letting the numbers drift — is worse, and the honest fix
     * is a queue rather than a cleverer query.
     */
    const enrollments = await tx.enrollment.findMany({
      where: { courseId },
      select: { id: true },
    });

    for (const enrollment of enrollments) {
      await this.rollup.recompute(tx, enrollment.id);
    }
  }
}
