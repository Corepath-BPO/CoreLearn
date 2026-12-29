import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  COURSE_TEMPLATES,
  CourseDeleteCheckSchema,
  CreatedFromTemplateSchema,
  EnrolRequestSchema,
  PublishResultSchema,
  type CourseTemplate,
  type CreateCourseFromTemplateRequest,
  type CreatedFromTemplate,
  type PublishCourseRequest,
  type PublishResult,
  OUTLINE_REPEATED_MESSAGE,
  PublishCheckSchema,
  checkOutlinePlan,
  findPageProblem,
  isPageUnitType,
  leadTypeOf,
  newSurvey,
  publishIssues,
  type CourseDeleteCheck,
  type CourseDetail,
  type CreateCourseRequest,
  type CreateSectionRequest,
  type CreateUnitRequest,
  type PlanOutlineRequest,
  type PublishCheck,
  type ReorderSectionsRequest,
  type PageBlock,
  type PageContent,
  type ReorderUnitsRequest,
  type UnitContent,
  type UnitType,
  type UpdateCourseRequest,
  type UpdateAssignmentBriefRequest,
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
import { slugBase } from "../common/slug.js";
import { logActivity } from "../reports/activity-log.js";
import {
  COURSE_SELECT,
  SECTION_SELECT,
  toCourseDetail,
} from "../courses/course.mappers.js";
import { assertCanEditCourse } from "../auth/course-access.js";
import { assertOwnTemplate } from "../certificates/certificates.service.js";
import { EnrollmentsService } from "../enrollments/enrollments.service.js";
import { FilesService } from "../files/files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertCanPublish } from "../tenancy/limits.js";
import { assertOwn } from "../tenancy/own-records.js";
import { RequestContext } from "../tenancy/request-context.js";
import { CourseRecalc } from "./course-recalc.service.js";
import {
  ASSIGNMENT_UNIT_MINUTES,
  NEW_ASSIGNMENT,
  NEW_QUIZ,
  PLACEHOLDER_SUMMARY,
  QUIZ_UNIT_MINUTES,
  SURVEY_UNIT_MINUTES,
  placeholderFor,
} from "./placeholders.js";

/** A course made from a document: its name, and its modules of pages. DECISIONS 303. */
export type ImportedCourseInput = {
  title: string;
  category: string;
  modules: {
    title: string;
    lessons: { title: string; content: PageContent; estimatedMinutes: number }[];
  }[];
};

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
    private readonly enrollments: EnrollmentsService,
  ) {}

  async create(input: CreateCourseRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const course = await this.insertCourse(tx, input);

      // `templateId` on the request is the old field for starting from a
      // template, which `createFromTemplate` now does; ignored here.
      return this.load(tx, course.id);
    });
  }

  /**
   * A course made from a document: the draft, its modules and its lessons,
   * all in one transaction, so a document either arrives whole or not at
   * all. The pages are checked and cleaned exactly as a saved lesson's are.
   * DECISIONS 303.
   */
  async createImported(input: ImportedCourseInput): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const { id: courseId } = await this.insertCourse(tx, input);
      const tenantId = this.context.tenantId();

      for (const [moduleOrder, module] of input.modules.entries()) {
        const section = await tx.section.create({
          data: { courseId, tenantId, title: module.title, order: moduleOrder },
          select: { id: true },
        });

        for (const [order, lesson] of module.lessons.entries()) {
          await this.checkPage(tx, lesson.content);
          const content = cleanContent(lesson.content);
          if (content.type !== "PAGE") throw new Error("An imported lesson is a page.");

          await tx.unit.create({
            data: {
              sectionId: section.id,
              tenantId,
              title: lesson.title,
              order,
              type: leadTypeOf(content),
              estimatedMinutes: lesson.estimatedMinutes,
              content,
              completionCriteria: { kind: "REACHED_END" },
            },
          });
        }
      }

      await this.recalc.recompute(tx, courseId);
      return this.load(tx, courseId);
    });
  }

  /** A blank draft, taught by whoever made it. */
  private async insertCourse(
    tx: Prisma.TransactionClient,
    input: Pick<CreateCourseRequest, "title" | "category" | "stage" | "level">,
    settings: CourseTemplate["settings"] = {
      completionRule: "ALL_UNITS",
      dueInDays: null,
      lessonsInOrder: false,
    },
  ): Promise<{ id: string }> {
    const session = this.context.requireSession();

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
        stage: input.stage ?? null,
        level: input.level ?? null,
        // Always a draft. A course that appeared in the catalogue the moment
        // somebody typed a title would be a course published by accident.
        status: "DRAFT",
        // And assigned-only until somebody decides otherwise, matching the
        // builder: a half-written course belongs to whoever was sent it,
        // not to the catalogue.
        visibility: "ASSIGNED_ONLY",
        estimatedMinutes: 0,
        unitCount: 0,
        completionRule: settings.completionRule,
        certificateTemplateId: defaultCertificateTemplateId,
        dueInDays: settings.dueInDays,
        lessonsInOrder: settings.lessonsInOrder,
        /*
         * Whoever created it teaches it. Without this an instructor makes a
         * course and immediately cannot edit it, because the ownership rule
         * would find them absent from their own course.
         */
        instructors: { create: { userId: session.userId, tenantId: session.tenantId } },
      },
      select: { id: true },
    });

    return course;
  }

  /**
   * A course, its outline and its settings, from one of the templates, in one
   * transaction. DECISIONS 302.
   *
   * It is an ordinary draft afterwards: `create` makes it, `planOutline`'s
   * lesson-making fills it with the usual unfinished stand-ins, and the
   * settings are the ones the builder's settings would have saved. Onboarding
   * also makes a learning path with it as the first step, for the path
   * builder to take on from — when the author may make paths.
   */
  async createFromTemplate(
    input: CreateCourseFromTemplateRequest,
  ): Promise<CreatedFromTemplate> {
    const session = this.context.requireSession();
    const template = COURSE_TEMPLATES[input.template];

    return this.prisma.transaction(async (tx) => {
      const course = await this.insertCourse(
        tx,
        {
          title: input.title,
          category: input.category ?? template.category,
          stage: input.stage ?? null,
          level: input.level ?? null,
        },
        template.settings,
      );

      const tenantId = session.tenantId;
      for (const [moduleOrder, module] of template.modules.entries()) {
        const section = await tx.section.create({
          data: {
            courseId: course.id,
            tenantId,
            title: module.title,
            order: moduleOrder,
          },
          select: { id: true },
        });
        for (const [order, lesson] of module.lessons.entries()) {
          await this.insertUnit(tx, {
            sectionId: section.id,
            title: lesson.title,
            type: lesson.type,
            order,
          });
        }
      }

      await this.recalc.recompute(tx, course.id);

      let pathId: string | null = null;
      if (template.makesPath && session.permissions.includes("path:manage")) {
        pathId = await this.insertPath(tx, course.id, input.title);
      }

      return CreatedFromTemplateSchema.parse({
        course: await this.load(tx, course.id),
        pathId,
      });
    });
  }

  /** A draft path whose first step is this course, as the path builder saves one. */
  private async insertPath(
    tx: Prisma.TransactionClient,
    courseId: string,
    title: string,
  ): Promise<string> {
    const session = this.context.requireSession();
    const slug = await this.uniqueSlug(tx, title, "path");

    const { defaultCertificateTemplateId } = await tx.tenant.findUniqueOrThrow({
      where: { id: session.tenantId },
      select: { defaultCertificateTemplateId: true },
    });

    const path = await tx.learningPath.create({
      data: {
        tenantId: session.tenantId,
        title,
        slug,
        description: "",
        coverImageUrl: null,
        // An onboarding programme is taken in order.
        enforceOrder: true,
        certificateTemplateId: defaultCertificateTemplateId,
        createdById: session.userId,
      },
      select: { id: true },
    });
    await tx.pathCourse.create({
      data: { pathId: path.id, courseId, tenantId: session.tenantId, order: 0 },
    });
    return path.id;
  }

  async update(courseId: string, input: UpdateCourseRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);
      await this.files.checkReference(
        input.coverImageUrl,
        "COURSE_COVER",
        "coverImageUrl",
        tx,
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
          // Null clears either. DECISIONS 272.
          ...(input.stage === undefined ? {} : { stage: input.stage }),
          ...(input.level === undefined ? {} : { level: input.level }),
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
          // Read, not stored per learner: switching it on locks what each
          // learner has not reached the moment it is saved, and switching it
          // off opens everything again. DECISIONS 267.
          ...(input.lessonsInOrder === undefined
            ? {}
            : { lessonsInOrder: input.lessonsInOrder }),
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
                assignment: { select: { instructions: true } },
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
     * below is for. The rules are shared with the mock. DECISIONS 288.
     */
    const issues = publishIssues(course);

    return PublishCheckSchema.parse({
      issues,
      canPublish: !issues.some((issue) => issue.blocking),
    });
  }

  /**
   * Publishing, and with `assign`, giving the course to people in the same
   * transaction: the course is live and they are enrolled, or neither.
   * DECISIONS 302.
   *
   * Giving a course that is already published to people publishes nothing —
   * edits go live as they save — so it only enrols, and the checklist is not
   * asked again: a lesson being written is hidden from learners until it is ready
   * (DECISIONS 233), and should not stop anybody being given the rest.
   */
  async publish(
    courseId: string,
    input: PublishCourseRequest = {},
  ): Promise<PublishResult> {
    const session = this.context.requireSession();
    const assign = input.assign ?? null;

    // Giving people a course is enrolling them, whoever's button it is.
    if (assign && !session.permissions.includes("enrollment:manage")) throw forbidden();

    const current = await this.prisma.scoped.course.findUnique({
      where: { id: courseId },
      select: { status: true },
    });
    if (!current) throw notFound("That course");
    // Giving a live course to more people publishes nothing. A plain publish
    // of a live course is what it always was.
    const enrolOnly = assign !== null && current.status === "PUBLISHED";

    if (!enrolOnly) {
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
    }

    return this.prisma.transaction(
      async (tx) => {
        await this.assertCanEdit(tx, courseId);

        if (!enrolOnly) {
          await assertCanPublish(tx, session.tenantId, courseId);
          const published = await tx.course.update({
            where: { id: courseId },
            data: { status: "PUBLISHED" },
            select: { title: true },
          });
          await logActivity(tx, {
            tenantId: session.tenantId,
            actorId: session.userId,
            action: "COURSE_PUBLISHED",
            targetType: "COURSE",
            targetId: courseId,
            summary: `published ${published.title}`,
          });
        }

        // The wizard's own enrolment, so its rules, its activity feed and its
        // "you have been assigned" email are the same ones.
        const assigned = assign
          ? await this.enrollments.enrolIn(
              tx,
              EnrolRequestSchema.parse({
                courseIds: [courseId],
                pathIds: [],
                userIds: assign.userIds,
                groupIds: assign.groupIds,
                dueAt: assign.dueAt,
              }),
            )
          : { created: 0, emailed: 0 };

        return PublishResultSchema.parse({
          course: await this.load(tx, courseId),
          enrolledCount: assigned.created,
          emailCount: assigned.emailed,
        });
      },
      // A group of a few hundred is a rollup each; as the wizard allows.
      { timeoutMs: 60_000, maxWaitMs: 10_000 },
    );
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

  async deleteCheck(courseId: string): Promise<CourseDeleteCheck> {
    return this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);
      return this.whatDeletingTakes(tx, courseId);
    });
  }

  /**
   * Gone, with its sections, lessons, quizzes and assignments — but only while
   * nobody has been enrolled on it. Once somebody has, the way out is
   * archiving, for the reason `archive` gives. Its uploads are left to the
   * daily sweep, which finds them no longer used.
   */
  async remove(courseId: string): Promise<void> {
    await this.prisma.transaction(async (tx) => {
      await this.assertCanEdit(tx, courseId);

      // Checked here as well as in the question the screen asked: somebody
      // could have been enrolled in between.
      const check = await this.whatDeletingTakes(tx, courseId);
      if (!check.canDelete) {
        throw conflict(
          "People have been enrolled on this course, so it cannot be deleted. Archive it instead.",
        );
      }

      await tx.course.delete({ where: { id: courseId } });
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

      await this.insertUnit(tx, {
        sectionId: input.sectionId,
        title: input.title,
        type: input.type,
        order: last === null ? 0 : last.order + 1,
      });

      await this.recalc.recompute(tx, section.courseId);
      return this.load(tx, section.courseId);
    });
  }

  /**
   * The whole outline in one go: modules and lessons made, renamed, moved and
   * removed so the course holds what the list says, in its order. DECISIONS 276.
   *
   * One transaction, so a planner's "Build 9 lessons" either builds all nine
   * or none — nine separate calls could stop at five and leave the author to
   * work out which.
   */
  async planOutline(input: PlanOutlineRequest): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const { courseId } = input;
      await this.assertCanEdit(tx, courseId);

      const sections = await tx.section.findMany({
        where: { courseId },
        orderBy: { order: "asc" },
        select: { id: true },
      });
      const units = await tx.unit.findMany({
        where: { section: { courseId } },
        select: { id: true, type: true },
      });

      const sectionIds = new Set(sections.map((row) => row.id));
      const unitTypes = new Map(units.map((row) => [row.id, row.type]));
      // Only this course's modules and lessons, and each of them once.
      const plan = checkOutlinePlan(input, {
        sectionIds,
        unitIds: new Set(unitTypes.keys()),
      });
      if (plan.problem === "UNKNOWN_MODULE") throw notFound("One of those modules");
      if (plan.problem === "UNKNOWN_LESSON") throw notFound("One of those lessons");
      if (plan.problem === "REPEATED") throw notAllowed(OUTLINE_REPEATED_MESSAGE);
      const keptSections = plan.keptSectionIds;
      const keptUnits = plan.keptUnitIds;

      // Lessons left out go first, with everyone's progress on them.
      const keptUnitSet = new Set(keptUnits);
      const goneUnits = units
        .filter((row) => !keptUnitSet.has(row.id))
        .map((row) => row.id);
      if (goneUnits.length > 0) {
        await tx.unit.deleteMany({ where: { id: { in: goneUnits } } });
      }

      /*
       * Every position is moved out of the way before any is written, as the
       * reorders do: `@@unique([courseId, order])` and `@@unique([sectionId,
       * order])` would otherwise trip over a module or lesson that has not
       * moved yet. Negative numbers are outside anything else in use.
       */
      for (const [index, row] of sections.entries()) {
        await tx.section.update({ where: { id: row.id }, data: { order: -(index + 1) } });
      }

      const tenantId = this.context.tenantId();
      const moduleIds: string[] = [];
      for (const [index, module] of input.modules.entries()) {
        if (module.id !== null) {
          moduleIds.push(module.id);
          continue;
        }
        const created = await tx.section.create({
          data: {
            courseId,
            tenantId,
            title: module.title,
            order: -(sections.length + index + 1),
          },
          select: { id: true },
        });
        moduleIds.push(created.id);
      }

      // Lessons that stay are moved to their module, still out of the way.
      let parked = 0;
      for (const [moduleIndex, module] of input.modules.entries()) {
        for (const lesson of module.lessons) {
          if (lesson.id === null) continue;
          parked += 1;
          await tx.unit.update({
            where: { id: lesson.id },
            data: { sectionId: moduleIds[moduleIndex], order: -parked },
          });
        }
      }

      // Modules left out are empty of anything kept by now.
      const keptSectionSet = new Set(keptSections);
      const goneSections = sections
        .filter((row) => !keptSectionSet.has(row.id))
        .map((row) => row.id);
      if (goneSections.length > 0) {
        await tx.section.deleteMany({ where: { id: { in: goneSections } } });
      }

      for (const [moduleIndex, module] of input.modules.entries()) {
        // One id was pushed per module above, in order.
        const sectionId = moduleIds[moduleIndex]!;
        await tx.section.update({
          where: { id: sectionId },
          data: { order: moduleIndex, title: module.title },
        });

        for (const [order, lesson] of module.lessons.entries()) {
          if (lesson.id === null) {
            await this.insertUnit(tx, {
              sectionId,
              title: lesson.title,
              type: lesson.type,
              order,
            });
            continue;
          }

          await tx.unit.update({
            where: { id: lesson.id },
            data: { order, title: lesson.title },
          });
          // A quiz's or an assignment's title is its lesson's. DECISIONS 235, 237.
          const type = unitTypes.get(lesson.id);
          if (type === "QUIZ") {
            await tx.quiz.updateMany({
              where: { unitId: lesson.id },
              data: { title: lesson.title },
            });
          }
          if (type === "ASSIGNMENT") {
            await tx.assignment.updateMany({
              where: { unitId: lesson.id },
              data: { title: lesson.title },
            });
          }
        }
      }

      await this.recalc.recompute(tx, courseId);
      return this.load(tx, courseId);
    });
  }

  /**
   * One lesson, made with what its type starts with. The caller has checked
   * the section and picked a free position in it.
   */
  private async insertUnit(
    tx: Prisma.TransactionClient,
    input: { sectionId: string; title: string; type: UnitType; order: number },
  ): Promise<void> {
    const { order } = input;
    const tenantId = this.context.tenantId();

    if (input.type === "SURVEY") {
      // Its questions are its content, as a page's blocks are. DECISIONS 217.
      await tx.unit.create({
        data: {
          sectionId: input.sectionId,
          tenantId,
          title: input.title,
          order,
          type: "SURVEY",
          estimatedMinutes: SURVEY_UNIT_MINUTES,
          content: newSurvey(randomUUID()),
          completionCriteria: { kind: "SUBMITTED" },
        },
      });
    } else if (input.type === "QUIZ" || input.type === "ASSIGNMENT") {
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

      // Titled as the lesson is, from the start: the two are one name.
      // DECISIONS 235, 237.
      if (input.type === "QUIZ") {
        await tx.quiz.create({
          data: {
            ...NEW_QUIZ,
            title: input.title,
            id: referencedId,
            unitId: unit.id,
            tenantId,
          },
        });
      } else {
        await tx.assignment.create({
          data: {
            ...NEW_ASSIGNMENT,
            title: input.title,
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
       * A page stays a page, and a quiz or an assignment stays what it is: the
       * two point at rows of their own, which a page cannot stand in for.
       * Between pages anything goes — a page's type is read off its blocks.
       */
      if (input.content) {
        const expected = isPageUnitType(unit.type) ? "PAGE" : unit.type;
        if (input.content.type !== expected) {
          throw conflict(
            `This lesson is a ${expected === "PAGE" ? "page" : expected.toLowerCase()}, so its content cannot be replaced with a ${input.content.type.toLowerCase()}. Delete it and add the kind you want.`,
          );
        }
      }

      if (input.content?.type === "PAGE") {
        await this.checkPage(tx, input.content);
      }

      const content = input.content && cleanContent(input.content);

      await tx.unit.update({
        where: { id: unitId },
        data: {
          // A page reads as its first video, audio, PDF or embed.
          ...(content?.type === "PAGE" ? { type: leadTypeOf(content) } : {}),
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.estimatedMinutes === undefined
            ? {}
            : { estimatedMinutes: input.estimatedMinutes }),
          ...(content === undefined ? {} : { content }),
          ...(input.completionCriteria === undefined
            ? {}
            : { completionCriteria: input.completionCriteria }),
          // Read only under the chosen-lessons rule; the recompute below is
          // what finishes anybody it now lets finish. DECISIONS 302.
          ...(input.countsTowardCompletion === undefined
            ? {}
            : { countsTowardCompletion: input.countsTowardCompletion }),
        },
      });

      /*
       * An assignment's title is its lesson's. The two were separate fields, and
       * renaming the lesson left the assignment "New assignment" — which is the
       * name the "your work has been marked" email used. DECISIONS 235.
       */
      if (input.title !== undefined && unit.type === "ASSIGNMENT") {
        await tx.assignment.updateMany({
          where: { unitId },
          data: { title: input.title },
        });
      }
      // And a quiz's, the same way. DECISIONS 237.
      if (input.title !== undefined && unit.type === "QUIZ") {
        await tx.quiz.updateMany({ where: { unitId }, data: { title: input.title } });
      }

      await this.recalc.recompute(tx, unit.section.courseId);
      return this.load(tx, unit.section.courseId);
    });
  }

  /**
   * What the shape alone cannot say about a page: that each block's video can
   * be played, that each uploaded file is this organisation's and of the
   * right kind, that block ids are not repeated, and that a practice
   * question's right answer is one of its options.
   */
  private async checkPage(
    tx: Prisma.TransactionClient,
    page: PageContent,
  ): Promise<void> {
    // The rules are shared with the mock; the file check needs the database.
    // DECISIONS 288.
    const problem = await findPageProblem(page, (reference) =>
      this.files.checkReference(reference.url, reference.purpose, reference.field, tx),
    );
    if (problem) throw validationFailed({ [problem.field]: [problem.message] });
  }

  /**
   * An assignment lesson's brief, and what may be handed in for it.
   *
   * There was no way to write one: the lesson editor said "there is no editor
   * for them yet — what is seeded is what learners see", and what was seeded
   * was the stand-in addressed to the author. DECISIONS 235.
   */
  async updateAssignmentBrief(
    unitId: string,
    input: UpdateAssignmentBriefRequest,
  ): Promise<CourseDetail> {
    return this.prisma.transaction(async (tx) => {
      const unit = await tx.unit.findUnique({
        where: { id: unitId },
        select: {
          id: true,
          section: { select: { courseId: true } },
          assignment: { select: { id: true } },
        },
      });

      if (!unit) throw notFound("That lesson");
      await this.assertCanEdit(tx, unit.section.courseId);
      if (!unit.assignment) throw conflict("This lesson is not an assignment.");

      await tx.assignment.update({
        where: { id: unit.assignment.id },
        data: {
          instructions: input.instructions,
          allowText: input.allowText,
          allowFiles: input.allowFiles,
          acceptedFileTypes: [...new Set(input.acceptedFileTypes)],
          maxFileSizeBytes: input.maxFileSizeBytes,
        },
      });

      // A brief written is a lesson learners can now see (DECISIONS 233), so
      // what everybody on the course has left changes with it.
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
    await assertCanEditCourse(tx, this.context.requireSession(), courseId);
  }

  private async whatDeletingTakes(
    tx: Prisma.TransactionClient,
    courseId: string,
  ): Promise<CourseDeleteCheck> {
    // One after another: a transaction is one connection, which runs one
    // query at a time whatever is asked of it.
    const where = { courseId };
    const enrolments = await tx.enrollment.count({ where });
    const certificates = await tx.certificate.count({ where });
    const paths = await tx.pathCourse.count({ where });
    const groups = await tx.groupAutoEnrollCourse.count({ where });
    const dependents = await tx.coursePrerequisite.count({
      where: { prerequisiteId: courseId },
    });

    return CourseDeleteCheckSchema.parse({
      enrolments,
      certificates,
      paths,
      groups,
      dependents,
      canDelete: enrolments === 0 && certificates === 0,
    });
  }

  private async findSection(tx: Prisma.TransactionClient, sectionId: string) {
    const section = await tx.section.findUnique({
      where: { id: sectionId },
      select: { id: true, courseId: true },
    });

    if (!section) throw notFound("That module");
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

    // A prerequisite has to be a course of this organisation's. F-23.
    await assertOwn(tx, "course", "prerequisiteCourseIds", prerequisiteIds);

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

  /**
   * Who teaches the course: an administrator's decision, not an
   * instructor's, so nobody can take a course from a colleague or lock
   * themselves out of their own — and only somebody who can teach, so a
   * learner is never handed the builder. DECISIONS 217.
   *
   * Somebody already on the list may stay whatever their role is now: an
   * instructor made a learner keeps their place, without any rights from it,
   * and refusing it would stop every other change to the list. DECISIONS 313.
   */
  private async setInstructors(
    tx: Prisma.TransactionClient,
    courseId: string,
    instructorIds: string[],
  ): Promise<void> {
    const session = this.context.requireSession();
    if (session.role !== "ADMIN" && session.role !== "SUPER_ADMIN") throw forbidden();

    const unique = [...new Set(instructorIds)];
    const teachers = await tx.user.count({
      where: {
        id: { in: unique },
        OR: [
          { role: { in: ["INSTRUCTOR", "ADMIN", "SUPER_ADMIN"] } },
          { instructorOn: { some: { courseId } } },
        ],
      },
    });
    if (teachers !== unique.length) {
      throw validationFailed({
        instructorIds: ["Only instructors and administrators can teach a course."],
      });
    }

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
  private async uniqueSlug(
    tx: Prisma.TransactionClient,
    title: string,
    kind: "course" | "path" = "course",
  ): Promise<string> {
    const base = slugBase(title, kind);

    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : `${base}-${String(suffix + 1)}`;

      const where = { where: { slug: candidate }, select: { id: true } } as const;
      const taken =
        kind === "course"
          ? await tx.course.findFirst(where)
          : await tx.learningPath.findFirst(where);

      if (!taken) return candidate;
    }

    throw conflict(
      `There are already fifty ${kind}s with names like that one. Try something more specific.`,
    );
  }
}

/** Rich text, cleaned; refused if nothing is left of it, on the field it came from. */
function cleanHtml(html: string, field: string): string {
  const clean = sanitizeRichText(html);
  if (clean.trim().length === 0) {
    throw validationFailed({
      [field]: ["Nothing is left of this text once unsupported markup is removed."],
    });
  }
  return clean;
}

/**
 * A unit's content as it may be stored.
 *
 * Text blocks, an image block's text, and the tabs' and a process's parts
 * carry markup, cleaned the way a Reading lesson's always was. Text that was nothing *but* markup the editor
 * cannot write cleans down to an empty string, which the contract rejects on
 * the way back out — so it is refused here, on the field, rather than saved
 * and left to break the course outline for everybody who opens it.
 */
function cleanContent(content: UnitContent): UnitContent {
  if (content.type !== "PAGE") return content;

  return {
    ...content,
    blocks: content.blocks.map((block, index): PageBlock => {
      const at = `content.blocks.${String(index)}`;
      if (block.kind === "TEXT") {
        return { ...block, html: cleanHtml(block.html, `${at}.html`) };
      }
      if (block.kind === "IMAGE" && block.html !== null) {
        return { ...block, html: cleanHtml(block.html, `${at}.html`) };
      }
      if (block.kind === "TABS") {
        return {
          ...block,
          items: block.items.map((item, index) => ({
            ...item,
            html: cleanHtml(item.html, `${at}.items.${String(index)}.html`),
          })),
        };
      }
      if (block.kind === "PROCESS") {
        return {
          ...block,
          intro: {
            ...block.intro,
            html: cleanHtml(block.intro.html, `${at}.intro.html`),
          },
          steps: block.steps.map((step, index) => ({
            ...step,
            html: cleanHtml(step.html, `${at}.steps.${String(index)}.html`),
          })),
        };
      }
      return block;
    }),
  };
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
