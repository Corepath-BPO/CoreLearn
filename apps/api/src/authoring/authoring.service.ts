import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  PublishCheckSchema,
  QuestionSchema,
  UNPLAYABLE_VIDEO_MESSAGE,
  UnitContentSchema,
  VIDEO_PLACEHOLDER_URL,
  videoSourceOf,
  type CourseDetail,
  type CreateCourseRequest,
  type CreateSectionRequest,
  type CreateUnitRequest,
  type PublishCheck,
  type PublishIssue,
  type ReorderSectionsRequest,
  type ReorderUnitsRequest,
  type UnitContent,
  type UpdateCourseRequest,
  type UpdateUnitRequest,
} from "@corelearn/contracts";

import {
  conflict,
  forbidden,
  notAllowed,
  notFound,
  validationFailed,
} from "../common/api-error.js";
import { sanitizeRichText } from "../common/rich-text.js";
import {
  COURSE_SELECT,
  SECTION_SELECT,
  toCourseDetail,
} from "../courses/course.mappers.js";
import { abilityFor, asCourse } from "../auth/permissions.js";
import { assertOwnTemplate } from "../certificates/certificates.service.js";
import { FilesService } from "../files/files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { CourseRecalc } from "./course-recalc.service.js";
import {
  ASSIGNMENT_UNIT_MINUTES,
  NEW_ASSIGNMENT,
  NEW_QUIZ,
  PLACEHOLDER_SUMMARY,
  QUIZ_UNIT_MINUTES,
  placeholderFor,
} from "./placeholders.js";

/**
 * Building a course.
 *
 * Every mutation returns the whole `CourseDetail` rather than the thing it
 * touched, as the contract asks. The builder's state *is* the outline, and a
 * rename that shifted a unit's numbering while returning only the section
 * would leave the screen holding a view that is quietly wrong.
 *
 * Every mutation also goes through `assertCanEdit`, which is where the CASL
 * ability finally earns its keep: an instructor may edit a course, which is
 * what the flat permission list tells the UI, but only one they teach — and
 * that is a question only the object can answer.
 */
@Injectable()
export class AuthoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly recalc: CourseRecalc,
    private readonly files: FilesService,
  ) {}

  async create(input: CreateCourseRequest): Promise<CourseDetail> {
    const session = this.context.requireSession();

    return this.prisma.transaction(async (tx) => {
      const slug = await this.uniqueSlug(tx, input.title);
      // What the organisation awards by default, chosen under Settings.
      const { defaultCertificateTemplateId } = await tx.tenant.findUniqueOrThrow({
        where: { id: session.tenantId },
        select: { defaultCertificateTemplateId: true },
      });

      const course = await tx.course.create({
        data: {
          tenantId: session.tenantId,
          title: input.title,
          slug,
          summary: PLACEHOLDER_SUMMARY,
          description: "",
          coverImageUrl: null,
          category: input.category,
          // Always a draft. A course that appeared in the catalogue the moment
          // somebody typed a title would be a course published by accident.
          status: "DRAFT",
          // And assigned-only until somebody decides otherwise, matching the
          // builder: a half-written course belongs to whoever was sent it,
          // not to the catalogue.
          visibility: "ASSIGNED_ONLY",
          estimatedMinutes: 0,
          unitCount: 0,
          completionRule: "ALL_UNITS",
          certificateTemplateId: defaultCertificateTemplateId,
          dueInDays: null,
          /*
           * Whoever created it teaches it. Without this an instructor makes a
           * course and immediately cannot edit it, because the ownership rule
           * would find them absent from their own course.
           */
          instructors: { create: { userId: session.userId, tenantId: session.tenantId } },
        },
        select: { id: true },
      });

      // `templateId` on the request is for starting from a template, which is
      // not built. Ignored rather than half-honoured; see the known gaps.
      return this.load(tx, course.id);
    });
  }

  async update(courseId: string, input: UpdateCourseRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);
      await this.files.checkReference(
        input.coverImageUrl,
        "COURSE_COVER",
        "coverImageUrl",
      );
      await assertOwnTemplate(tx, input.certificateTemplateId);

      if (input.prerequisiteCourseIds) {
        await this.setPrerequisites(tx, courseId, input.prerequisiteCourseIds);
      }

      if (input.instructorIds) {
        await this.setInstructors(tx, courseId, input.instructorIds);
      }

      await tx.course.update({
        where: { id: courseId },
        data: {
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.summary === undefined ? {} : { summary: input.summary }),
          ...(input.description === undefined
            ? {}
            : { description: sanitizeRichText(input.description) }),
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.coverImageUrl === undefined
            ? {}
            : { coverImageUrl: input.coverImageUrl }),
          ...(input.visibility === undefined ? {} : { visibility: input.visibility }),
          ...(input.completionRule === undefined
            ? {}
            : { completionRule: input.completionRule }),
          ...(input.certificateTemplateId === undefined
            ? {}
            : { certificateTemplateId: input.certificateTemplateId }),
          ...(input.dueInDays === undefined ? {} : { dueInDays: input.dueInDays }),
        },
      });

      /*
       * The completion rule can change whether a course counts as finished —
       * turning off "and pass the quizzes" completes it for everybody who had
       * done the units — so the enrolments are rolled up rather than left.
       */
      await this.recalc.recompute(tx, courseId);

      return this.load(tx, courseId);
    });
  }

  /**
   * The pre-publish checklist.
   *
   * Two kinds of issue. A blocking one stops publication — an empty section or
   * a quiz whose question has no right answer is a course that cannot be
   * taken. A non-blocking one is a nag: no cover image is untidy, not broken,
   * and refusing to publish over it would be the tool getting in the way.
   */
  async publishCheck(courseId: string): Promise<PublishCheck> {
    const course = await this.prisma.scoped.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        summary: true,
        coverImageUrl: true,
        sections: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            title: true,
            units: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                title: true,
                type: true,
                content: true,
                quiz: {
                  select: {
                    questions: {
                      select: {
                        id: true,
                        type: true,
                        body: true,
                        prompt: true,
                        points: true,
                        explanation: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!course) throw notFound("That course");

    /*
     * Collected as plain values and branded by the parse at the end. The
     * contract ids are branded strings, and a row id read from the database
     * is not one until something has validated it — which is what the parse
     * below is for.
     */
    type DraftIssue = {
      code: PublishIssue["code"];
      message: string;
      unitId: string | null;
      sectionId?: string;
      blocking: boolean;
    };

    const issues: DraftIssue[] = [];

    /*
     * Empty or still the placeholder. The column cannot actually be empty —
     * the contract requires a character — so in practice this catches a
     * course nobody has written a summary for yet.
     */
    if (
      course.summary.trim().length === 0 ||
      course.summary.trim() === PLACEHOLDER_SUMMARY
    ) {
      issues.push({
        code: "NO_SUMMARY",
        message: "Write a summary — it is what people read in the catalogue.",
        unitId: null,
        blocking: true,
      });
    }

    if (course.coverImageUrl === null) {
      issues.push({
        code: "NO_COVER_IMAGE",
        message: "Add a cover image. The catalogue card looks bare without one.",
        unitId: null,
        blocking: false,
      });
    }

    if (course.sections.length === 0) {
      issues.push({
        code: "EMPTY_SECTION",
        message: "This course has no sections yet.",
        unitId: null,
        blocking: true,
      });
    }

    for (const section of course.sections) {
      if (section.units.length === 0) {
        issues.push({
          code: "EMPTY_SECTION",
          message: `"${section.title}" has no lessons in it.`,
          unitId: null,
          sectionId: section.id,
          blocking: true,
        });
      }

      for (const unit of section.units) {
        if (isEmptyUnit(unit.content)) {
          issues.push({
            code: "EMPTY_UNIT",
            message: `"${unit.title}" is still the placeholder it was created with.`,
            unitId: unit.id,
            blocking: true,
          });
        }

        if (unit.quiz) {
          for (const question of unit.quiz.questions) {
            if (lacksAnswer(question)) {
              issues.push({
                code: "QUIZ_WITHOUT_CORRECT_ANSWER",
                message: `A question in "${unit.title}" has no right answer set.`,
                unitId: unit.id,
                blocking: true,
              });
            }
          }

          if (unit.quiz.questions.length === 0) {
            issues.push({
              code: "EMPTY_UNIT",
              message: `"${unit.title}" is a quiz with no questions.`,
              unitId: unit.id,
              blocking: true,
            });
          }
        }
      }
    }

    return PublishCheckSchema.parse({
      issues,
      canPublish: !issues.some((issue) => issue.blocking),
    });
  }

  async publish(courseId: string): Promise<CourseDetail> {
    const check = await this.publishCheck(courseId);

    if (!check.canPublish) {
      /*
       * Checked again here, not only on the screen that showed the checklist.
       * The check is a request of its own, so anything could have changed
       * between the two — and "the button was enabled" is not a guarantee.
       */
      throw notAllowed(
        "This course is not ready to publish yet. Work through the checklist first.",
      );
    }

    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);
      await tx.course.update({ where: { id: courseId }, data: { status: "PUBLISHED" } });
      return this.load(tx, courseId);
    });
  }

  async archive(courseId: string): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);

      /*
       * Archived, not deleted, and the enrolments stay. People who took this
       * course still took it — their certificates and their records refer to
       * it. Archiving takes it out of the catalogue; it does not rewrite
       * anybody's history.
       */
      await tx.course.update({ where: { id: courseId }, data: { status: "ARCHIVED" } });
      return this.load(tx, courseId);
    });
  }

  /* ---- sections -------------------------------------------------------- */

  async createSection(input: CreateSectionRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, input.courseId);

      const last = await tx.section.findFirst({
        where: { courseId: input.courseId },
        orderBy: { order: "desc" },
        select: { order: true },
      });

      await tx.section.create({
        data: {
          courseId: input.courseId,
          tenantId: this.context.tenantId(),
          title: input.title,
          order: last === null ? 0 : last.order + 1,
        },
      });

      return this.load(tx, input.courseId);
    });
  }

  async renameSection(sectionId: string, title: string): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const section = await this.findSection(tx, sectionId);
      await this.assertCanEdit(tx, section.courseId);

      await tx.section.update({ where: { id: sectionId }, data: { title } });
      return this.load(tx, section.courseId);
    });
  }

  async removeSection(sectionId: string): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const section = await this.findSection(tx, sectionId);
      await this.assertCanEdit(tx, section.courseId);

      await tx.section.delete({ where: { id: sectionId } });
      await this.closeSectionGaps(tx, section.courseId);
      await this.recalc.recompute(tx, section.courseId);

      return this.load(tx, section.courseId);
    });
  }

  async reorderSections(input: ReorderSectionsRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, input.courseId);

      const existing = await tx.section.findMany({
        where: { courseId: input.courseId },
        select: { id: true },
      });

      /*
       * The list has to name every section exactly once. A partial list would
       * leave the ones it missed at whatever order they had, colliding with
       * the new numbers — and the unique constraint would reject it with a
       * message about a database index rather than about the drag that caused
       * it.
       */
      assertSameSet(
        input.sectionIds,
        existing.map((row) => row.id),
        "sections",
      );

      await this.renumber(tx, "section", input.sectionIds);
      return this.load(tx, input.courseId);
    });
  }

  /* ---- units ----------------------------------------------------------- */

  async createUnit(input: CreateUnitRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const section = await this.findSection(tx, input.sectionId);
      await this.assertCanEdit(tx, section.courseId);

      const last = await tx.unit.findFirst({
        where: { sectionId: input.sectionId },
        orderBy: { order: "desc" },
        select: { order: true },
      });

      const order = last === null ? 0 : last.order + 1;
      const tenantId = this.context.tenantId();

      if (input.type === "QUIZ" || input.type === "ASSIGNMENT") {
        /*
         * These two point at a row rather than carrying their content, so two
         * rows have to be created and each needs the other's id.
         *
         * The id is generated here rather than letting the database allocate
         * it, which breaks the circle: the unit can be written with its
         * content already correct, and the quiz or assignment is then created
         * with the id the unit is pointing at. The alternative — write the
         * unit with a placeholder and update it afterwards — would leave a row
         * that does not parse as UnitContent, briefly, and "briefly" is doing
         * a lot of work in a system with concurrent readers.
         */
        const referencedId = randomUUID();

        const unit = await tx.unit.create({
          data: {
            sectionId: input.sectionId,
            tenantId,
            title: input.title,
            order,
            type: input.type,
            estimatedMinutes:
              input.type === "QUIZ" ? QUIZ_UNIT_MINUTES : ASSIGNMENT_UNIT_MINUTES,
            content:
              input.type === "QUIZ"
                ? { type: "QUIZ", quizId: referencedId }
                : { type: "ASSIGNMENT", assignmentId: referencedId },
            completionCriteria:
              input.type === "QUIZ" ? { kind: "PASSED_QUIZ" } : { kind: "SUBMITTED" },
          },
          select: { id: true },
        });

        if (input.type === "QUIZ") {
          await tx.quiz.create({
            data: { ...NEW_QUIZ, id: referencedId, unitId: unit.id, tenantId },
          });
        } else {
          await tx.assignment.create({
            data: {
              ...NEW_ASSIGNMENT,
              acceptedFileTypes: [...NEW_ASSIGNMENT.acceptedFileTypes],
              id: referencedId,
              unitId: unit.id,
              tenantId,
            },
          });
        }
      } else {
        const seed = placeholderFor(input.type);

        await tx.unit.create({
          data: {
            sectionId: input.sectionId,
            tenantId,
            title: input.title,
            order,
            type: input.type,
            estimatedMinutes: seed.estimatedMinutes,
            content: seed.content,
            completionCriteria: seed.completionCriteria,
          },
        });
      }

      await this.recalc.recompute(tx, section.courseId);
      return this.load(tx, section.courseId);
    });
  }

  async updateUnit(unitId: string, input: UpdateUnitRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const unit = await tx.unit.findUnique({
        where: { id: unitId },
        select: { id: true, type: true, section: { select: { courseId: true } } },
      });

      if (!unit) throw notFound("That lesson");
      await this.assertCanEdit(tx, unit.section.courseId);

      /*
       * Content must stay the same variant as the unit's type. Changing a
       * VIDEO unit's content to TEXT would leave the discriminant column and
       * the jsonb disagreeing — and every reader of that row trusts the
       * column.
       */
      if (input.content && input.content.type !== unit.type) {
        throw conflict(
          `This is a ${unit.type} lesson, so its content cannot be replaced with ${input.content.type}. Delete it and add the kind you want.`,
        );
      }

      if (input.content?.type === "PDF") {
        await this.files.checkReference(
          input.content.fileUrl,
          "LESSON_PDF",
          "content.fileUrl",
        );
      }
      if (input.content?.type === "AUDIO") {
        await this.files.checkReference(
          input.content.fileUrl,
          "LESSON_AUDIO",
          "content.fileUrl",
        );
      }
      if (input.content?.type === "VIDEO") {
        // The address has to be something the player can play; see videoSourceOf.
        if (videoSourceOf(input.content.playbackUrl) === null) {
          throw validationFailed({ "content.playbackUrl": [UNPLAYABLE_VIDEO_MESSAGE] });
        }
        await this.files.checkReference(
          input.content.playbackUrl,
          "LESSON_VIDEO",
          "content.playbackUrl",
        );
        if (input.content.captionsUrl !== null) {
          await this.files.checkReference(
            input.content.captionsUrl,
            "LESSON_CAPTIONS",
            "content.captionsUrl",
          );
        }
      }

      const content = input.content && cleanContent(input.content);

      await tx.unit.update({
        where: { id: unitId },
        data: {
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.estimatedMinutes === undefined
            ? {}
            : { estimatedMinutes: input.estimatedMinutes }),
          ...(content === undefined ? {} : { content }),
          ...(input.completionCriteria === undefined
            ? {}
            : { completionCriteria: input.completionCriteria }),
        },
      });

      await this.recalc.recompute(tx, unit.section.courseId);
      return this.load(tx, unit.section.courseId);
    });
  }

  async removeUnit(unitId: string): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const unit = await tx.unit.findUnique({
        where: { id: unitId },
        select: { id: true, sectionId: true, section: { select: { courseId: true } } },
      });

      if (!unit) throw notFound("That lesson");
      await this.assertCanEdit(tx, unit.section.courseId);

      await tx.unit.delete({ where: { id: unitId } });
      await this.closeUnitGaps(tx, unit.sectionId);
      await this.recalc.recompute(tx, unit.section.courseId);

      return this.load(tx, unit.section.courseId);
    });
  }

  /**
   * Also how a unit moves between sections.
   *
   * The request names the units the section holds *afterwards*, in order — so
   * a drag within a section and a drag across two are the same call, and the
   * builder has one mutation to reason about instead of two plus a move.
   */
  async reorderUnits(input: ReorderUnitsRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const section = await this.findSection(tx, input.sectionId);
      await this.assertCanEdit(tx, section.courseId);

      const units = await tx.unit.findMany({
        where: { id: { in: input.unitIds } },
        select: { id: true, section: { select: { courseId: true } } },
      });

      if (units.length !== input.unitIds.length) {
        throw notFound("One of those lessons");
      }

      // A unit can move between sections, but not between courses — that
      // would be a different screen and a different decision.
      if (units.some((unit) => unit.section.courseId !== section.courseId)) {
        throw notAllowed("A lesson cannot be moved into a different course.");
      }

      /*
       * Cleared to negative positions first.
       *
       * `@@unique([sectionId, order])` means writing the new numbers directly
       * collides the moment two units swap — the first update lands on a
       * position the second still holds. Negative numbers are outside the
       * range anything else uses, so the two passes never meet.
       */
      await Promise.all(
        input.unitIds.map((id, index) =>
          tx.unit.update({
            where: { id },
            data: { sectionId: input.sectionId, order: -(index + 1) },
          }),
        ),
      );

      await this.renumber(tx, "unit", input.unitIds);

      /*
       * Then every section of the course, not only this one. A unit dragged
       * out of another section leaves a gap in the numbering there, and the
       * request does not say which section it came from — it only says what
       * this one holds now.
       */
      const sections = await tx.section.findMany({
        where: { courseId: section.courseId },
        select: { id: true },
      });

      for (const row of sections) {
        await this.closeUnitGaps(tx, row.id);
      }

      await this.recalc.recompute(tx, section.courseId);
      return this.load(tx, section.courseId);
    });
  }

  /* ---- shared ---------------------------------------------------------- */

  /**
   * The check the flat permission list cannot make.
   *
   * `course:edit` tells the UI an instructor has an Edit button. Whether they
   * may use it on *this* course is a question about the object, and this is
   * the only place it gets asked.
   */
  private async assertCanEdit(
    tx: Prisma.TransactionClient,
    courseId: string,
  ): Promise<void> {
    const session = this.context.requireSession();

    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructors: { select: { userId: true } } },
    });

    if (!course) throw notFound("That course");

    const ability = abilityFor({ id: session.userId, role: session.role });
    const subject = asCourse({
      instructorIds: course.instructors.map((link) => link.userId),
    });

    if (!ability.can("edit", subject)) throw forbidden();
  }

  private async findSection(tx: Prisma.TransactionClient, sectionId: string) {
    const section = await tx.section.findUnique({
      where: { id: sectionId },
      select: { id: true, courseId: true },
    });

    if (!section) throw notFound("That section");
    return section;
  }

  private async load(
    tx: Prisma.TransactionClient,
    courseId: string,
  ): Promise<CourseDetail> {
    const row = await tx.course.findUniqueOrThrow({
      where: { id: courseId },
      select: {
        ...COURSE_SELECT,
        sections: { orderBy: { order: "asc" }, select: SECTION_SELECT },
      },
    });

    return toCourseDetail(row);
  }

  /** Writes 0, 1, 2… in the order given. */
  private async renumber(
    tx: Prisma.TransactionClient,
    what: "section" | "unit",
    ids: string[],
  ): Promise<void> {
    for (const [index, id] of ids.entries()) {
      if (what === "section") {
        await tx.section.update({ where: { id }, data: { order: index } });
      } else {
        await tx.unit.update({ where: { id }, data: { order: index } });
      }
    }
  }

  /** After a delete, so positions stay 0..n-1 with nothing missing. */
  private async closeSectionGaps(
    tx: Prisma.TransactionClient,
    courseId: string,
  ): Promise<void> {
    const sections = await tx.section.findMany({
      where: { courseId },
      orderBy: { order: "asc" },
      select: { id: true },
    });

    await this.renumber(
      tx,
      "section",
      sections.map((row) => row.id),
    );
  }

  private async closeUnitGaps(
    tx: Prisma.TransactionClient,
    sectionId: string,
  ): Promise<void> {
    const units = await tx.unit.findMany({
      where: { sectionId },
      orderBy: { order: "asc" },
      select: { id: true },
    });

    await this.renumber(
      tx,
      "unit",
      units.map((row) => row.id),
    );
  }

  private async setPrerequisites(
    tx: Prisma.TransactionClient,
    courseId: string,
    prerequisiteIds: string[],
  ): Promise<void> {
    if (prerequisiteIds.includes(courseId)) {
      throw notAllowed("A course cannot be its own prerequisite.");
    }

    await tx.coursePrerequisite.deleteMany({ where: { courseId } });

    if (prerequisiteIds.length === 0) return;

    await tx.coursePrerequisite.createMany({
      data: prerequisiteIds.map((prerequisiteId) => ({
        courseId,
        prerequisiteId,
        tenantId: this.context.tenantId(),
      })),
      skipDuplicates: true,
    });
  }

  private async setInstructors(
    tx: Prisma.TransactionClient,
    courseId: string,
    instructorIds: string[],
  ): Promise<void> {
    await tx.courseInstructor.deleteMany({ where: { courseId } });

    if (instructorIds.length === 0) return;

    await tx.courseInstructor.createMany({
      data: instructorIds.map((userId) => ({
        courseId,
        userId,
        tenantId: this.context.tenantId(),
      })),
      skipDuplicates: true,
    });
  }

  /** `slugify(title)`, with a counter if that is taken in this organisation. */
  private async uniqueSlug(tx: Prisma.TransactionClient, title: string): Promise<string> {
    const base =
      title
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "course";

    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : `${base}-${String(suffix + 1)}`;

      const taken = await tx.course.findFirst({
        where: { slug: candidate },
        select: { id: true },
      });

      if (!taken) return candidate;
    }

    throw conflict(
      "There are already fifty courses with names like that one. Try something more specific.",
    );
  }
}

/**
 * A unit's content as it may be stored.
 *
 * Only TEXT carries markup. A lesson that was nothing *but* markup the editor
 * cannot write cleans down to an empty string, which the contract rejects on
 * the way back out — so it is refused here, on the field, rather than saved
 * and left to break the course outline for everybody who opens it.
 */
function cleanContent(content: UnitContent): UnitContent {
  if (content.type !== "TEXT") return content;

  const html = sanitizeRichText(content.html);
  if (html.trim().length === 0) {
    throw validationFailed({
      "content.html": [
        "Nothing is left of this lesson once unsupported markup is removed.",
      ],
    });
  }

  return { ...content, html };
}

/** Still carrying the text it was created with. */
function isEmptyUnit(content: unknown): boolean {
  const parsed = UnitContentSchema.safeParse(content);

  // A unit whose content does not parse is broken rather than empty, and the
  // publish check is not the place to say so.
  if (!parsed.success) return false;

  switch (parsed.data.type) {
    case "TEXT":
      return parsed.data.html.trim() === "<p>Write this lesson.</p>";
    case "VIDEO":
      return parsed.data.playbackUrl === VIDEO_PLACEHOLDER_URL;
    case "EMBED":
      return parsed.data.embedUrl === "https://example.com/replace-this";
    default:
      return false;
  }
}

function lacksAnswer(row: {
  id: string;
  type: string;
  prompt: string;
  points: number;
  explanation: string | null;
  body: unknown;
}): boolean {
  const parsed = QuestionSchema.safeParse({
    ...((row.body ?? {}) as Record<string, unknown>),
    id: row.id,
    type: row.type,
    prompt: row.prompt,
    points: row.points,
    explanation: row.explanation,
  });

  /*
   * A question that will not parse has no usable answer key by definition —
   * it is missing the field that makes it one — so it is reported rather than
   * skipped. This is the check that catches a half-finished question saved
   * from the builder.
   */
  if (!parsed.success) return true;

  switch (parsed.data.type) {
    case "SINGLE":
      return parsed.data.correctOptionId.length === 0;
    case "MULTIPLE":
      return parsed.data.correctOptionIds.length === 0;
    case "FILL_BLANK":
      return parsed.data.acceptedAnswers.length === 0;
    // True/false always has one, ordering and matching are their own answer,
    // and free text is marked by a person.
    default:
      return false;
  }
}

/** Both lists must name the same things, once each. */
function assertSameSet(given: string[], expected: string[], what: string): void {
  const givenSet = new Set(given);

  if (givenSet.size !== given.length) {
    throw notAllowed(`The same one of those ${what} was listed twice.`);
  }

  if (given.length !== expected.length || expected.some((id) => !givenSet.has(id))) {
    throw notAllowed(
      `That list has to name every one of the ${what}, exactly once. Reload and try again.`,
    );
  }
}
