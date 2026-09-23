import { Controller, Get, Param, Query } from "@nestjs/common";
import {
  type CatalogParams,
  type CourseDetail,
  type CourseListParams,
  type CourseOutline,
  type CourseSummary,
  type Paginated,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodQuery } from "../common/zod.pipe.js";
import { CatalogQuerySchema, CourseListQuerySchema } from "./course.queries.js";
import { CoursesService } from "./courses.service.js";

@Controller({ path: "courses", version: "1" })
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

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

  @Get("categories")
  categories(): Promise<string[]> {
    return this.courses.categories();
  }

  /*
   * `categories` and `catalog` are declared before `:slug`, and that ordering
   * matters: Express matches in registration order, so a `:slug` route
   * declared first would swallow /courses/catalog as a course whose slug is
   * "catalog".
   */

  @Get("id/:courseId")
  byId(@Param("courseId") courseId: string): Promise<CourseDetail> {
    return this.courses.byId(courseId);
  }

  @Get("id/:courseId/outline")
  outline(@Param("courseId") courseId: string): Promise<CourseOutline> {
    return this.courses.outline(courseId);
  }

  @Get(":slug")
  bySlug(@Param("slug") slug: string): Promise<CourseDetail> {
    return this.courses.bySlug(slug);
  }
}
