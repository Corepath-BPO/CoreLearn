import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { type Request } from "express";
import {
  CreateCourseFromTemplateRequestSchema,
  CreateCourseRequestSchema,
  ImportCourseParamsSchema,
  PublishCourseRequestSchema,
  UpdateCourseRequestSchema,
  type CatalogParams,
  type CourseDeleteCheck,
  type CourseDetail,
  type CourseListParams,
  type CourseOutline,
  type CourseStagesAndLevels,
  type CourseSummary,
  type CreateCourseFromTemplateRequest,
  type CreateCourseRequest,
  type CreatedFromTemplate,
  type PublishCourseRequest,
  type PublishResult,
  type ImportCourseParams,
  type ImportedCourse,
  type Paginated,
  type PublishCheck,
  type UpdateCourseRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { AuthoringService } from "../authoring/authoring.service.js";
import { CourseImportService } from "../authoring/import/course-import.service.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { CatalogQuerySchema, CourseListQuerySchema } from "./course.queries.js";
import { CoursesService } from "./courses.service.js";

@Controller({ path: "courses", version: "1" })
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly authoring: AuthoringService,
    private readonly imports: CourseImportService,
  ) {}

  /**
   * The admin table. Behind a permission because it returns drafts and
   * archived courses — the things a learner is not meant to know exist yet.
   *
   * Any of the four course permissions gets you in: somebody who can only
   * publish still needs to see the list to find what to publish.
   */
  @RequirePermission("course:create", "course:edit", "course:publish", "course:delete")
  @Get()
  list(
    @Query(zodQuery(CourseListQuerySchema)) params: CourseListParams,
  ): Promise<Paginated<CourseSummary>> {
    return this.courses.list(params);
  }

  /** What a learner browses. Published and catalogue-visible only. */
  @Get("catalog")
  catalog(
    @Query(zodQuery(CatalogQuerySchema)) params: CatalogParams,
  ): Promise<Paginated<CourseSummary>> {
    return this.courses.catalog(params);
  }

  /**
   * The levels the catalogue's courses use, for its Level filter. Two
   * segments, so no course's slug can be shadowed by it. DECISIONS 277.
   */
  @Get("catalog/levels")
  catalogLevels(): Promise<string[]> {
    return this.courses.catalogLevels();
  }

  @Get("categories")
  categories(): Promise<string[]> {
    return this.courses.categories();
  }

  /** Every category in use, drafts included, so behind the same permissions as the admin list. */
  @RequirePermission("course:create", "course:edit", "course:publish", "course:delete")
  @Get("categories/all")
  allCategories(): Promise<string[]> {
    return this.courses.allCategories();
  }

  /** Every stage and level in use, drafts included, behind the same permissions. DECISIONS 272. */
  @RequirePermission("course:create", "course:edit", "course:publish", "course:delete")
  @Get("stages-and-levels")
  stagesAndLevels(): Promise<CourseStagesAndLevels> {
    return this.courses.stagesAndLevels();
  }

  /*
   * `categories` and `catalog` are declared before `:slug`, and that ordering
   * matters: Express matches in registration order, so a `:slug` route
   * declared first would swallow /courses/catalog as a course whose slug is
   * "catalog".
   */

  /**
   * The builder's copy: every lesson with its content, drafts and all. For
   * somebody who may edit this course — not any signed-in member, who could
   * otherwise read a draft, or a lesson not open to them yet, by its id.
   */
  @RequirePermission("course:create", "course:edit", "course:publish", "course:delete")
  @Get("id/:courseId")
  byId(@Param("courseId") courseId: string): Promise<CourseDetail> {
    return this.courses.byId(courseId);
  }

  /**
   * The lesson rail, which learners use, so no course permission. Titles and
   * statuses only; a draft's is the builders', as on the course page.
   */
  @Get("id/:courseId/outline")
  outline(@Param("courseId") courseId: string): Promise<CourseOutline> {
    return this.courses.outline(courseId);
  }

  /** The checklist the builder shows before the Publish button is pressed. */
  @RequirePermission("course:publish", "course:edit")
  @Get("id/:courseId/publish-check")
  publishCheck(@Param("courseId") courseId: string): Promise<PublishCheck> {
    return this.authoring.publishCheck(courseId);
  }

  @Get(":slug")
  bySlug(@Param("slug") slug: string): Promise<CourseDetail> {
    return this.courses.bySlug(slug);
  }

  /* ---- authoring ------------------------------------------------------- */

  @RequirePermission("course:create")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body(zodBody(CreateCourseRequestSchema)) body: CreateCourseRequest,
  ): Promise<CourseDetail> {
    return this.authoring.create(body);
  }

  /**
   * A course with its outline and settings, from a template, in one go; and
   * for onboarding, the learning path the builder hands over to. DECISIONS 302.
   */
  @RequirePermission("course:create")
  @Post("from-template")
  @HttpCode(HttpStatus.CREATED)
  createFromTemplate(
    @Body(zodBody(CreateCourseFromTemplateRequestSchema))
    body: CreateCourseFromTemplateRequest,
  ): Promise<CreatedFromTemplate> {
    return this.authoring.createFromTemplate(body);
  }

  /**
   * A draft course from a Word document or a PDF, sent as `multipart/form-data`
   * with the part named `file`. The title and category are optional, in the
   * query, like an upload's purpose. DECISIONS 303.
   *
   * Throttled harder than uploads: each one reads a whole document and
   * builds a course from it.
   */
  @RequirePermission("course:create")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("import")
  @HttpCode(HttpStatus.CREATED)
  importDocument(
    @Req() request: Request,
    @Query(zodQuery(ImportCourseParamsSchema)) params: ImportCourseParams,
  ): Promise<ImportedCourse> {
    return this.imports.importDocument(request, params);
  }

  @RequirePermission("course:edit", "course:create")
  @Patch("id/:courseId")
  update(
    @Param("courseId") courseId: string,
    @Body(zodBody(UpdateCourseRequestSchema)) body: UpdateCourseRequest,
  ): Promise<CourseDetail> {
    return this.authoring.update(courseId, body);
  }

  @RequirePermission("course:publish")
  @Post("id/:courseId/publish")
  @HttpCode(HttpStatus.OK)
  /**
   * With `assign`, also enrols those people and groups in the same
   * transaction, which needs `enrollment:manage` as the wizard does; the
   * service checks that. DECISIONS 302.
   */
  publish(
    @Param("courseId") courseId: string,
    // Optional: the builder's plain Publish sends no body at all.
    @Body(zodBody(PublishCourseRequestSchema.optional()))
    body: PublishCourseRequest | undefined,
  ): Promise<PublishResult> {
    return this.authoring.publish(courseId, body ?? {});
  }

  /**
   * Archived, not deleted. People who took this course still took it, and
   * their certificates still refer to it — archiving takes it out of the
   * catalogue rather than rewriting anybody's history.
   */
  @RequirePermission("course:delete", "course:publish")
  @Post("id/:courseId/archive")
  @HttpCode(HttpStatus.OK)
  archive(@Param("courseId") courseId: string): Promise<CourseDetail> {
    return this.authoring.archive(courseId);
  }

  /** What deleting would take with it, or why it cannot be deleted. */
  @RequirePermission("course:delete")
  @Get("id/:courseId/delete-check")
  deleteCheck(@Param("courseId") courseId: string): Promise<CourseDeleteCheck> {
    return this.authoring.deleteCheck(courseId);
  }

  /** Only a course nobody has been enrolled on; the rest are archived. */
  @RequirePermission("course:delete")
  @Delete("id/:courseId")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("courseId") courseId: string): Promise<void> {
    return this.authoring.remove(courseId);
  }
}
