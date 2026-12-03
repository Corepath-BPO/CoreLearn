import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import {
  CreateSectionRequestSchema,
  CreateUnitRequestSchema,
  PlanOutlineRequestSchema,
  ReorderSectionsRequestSchema,
  ReorderUnitsRequestSchema,
  UpdateAssignmentBriefRequestSchema,
  UpdateUnitRequestSchema,
  type CourseDetail,
  type CreateSectionRequest,
  type CreateUnitRequest,
  type PlanOutlineRequest,
  type ReorderSectionsRequest,
  type ReorderUnitsRequest,
  type UpdateAssignmentBriefRequest,
  type UpdateUnitRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { AuthoringService } from "./authoring.service.js";

const RenameSchema = z.object({ title: z.string().min(1, "Give the module a title") });
type Rename = z.infer<typeof RenameSchema>;

/**
 * Every one of these returns the whole CourseDetail.
 *
 * The permission is subject-level — "may this person edit courses at all" —
 * and the service makes the per-course check, because whether an instructor
 * may edit *this* one is a question about the object rather than the role.
 */
@Controller({ version: "1" })
export class AuthoringController {
  constructor(private readonly authoring: AuthoringService) {}

  /* ---- sections -------------------------------------------------------- */

  @RequirePermission("course:edit", "course:create")
  @Post("sections")
  @HttpCode(HttpStatus.CREATED)
  createSection(
    @Body(zodBody(CreateSectionRequestSchema)) body: CreateSectionRequest,
  ): Promise<CourseDetail> {
    return this.authoring.createSection(body);
  }

  /*
   * `reorder` is declared before `:sectionId`, so a POST to /sections/reorder
   * is not read as an action on a section whose id is "reorder".
   */
  @RequirePermission("course:edit", "course:create")
  @Post("sections/reorder")
  @HttpCode(HttpStatus.OK)
  reorderSections(
    @Body(zodBody(ReorderSectionsRequestSchema)) body: ReorderSectionsRequest,
  ): Promise<CourseDetail> {
    return this.authoring.reorderSections(body);
  }

  /** The whole outline in one call: made, renamed, moved, removed. DECISIONS 276. */
  @RequirePermission("course:edit", "course:create")
  @Post("sections/outline")
  @HttpCode(HttpStatus.OK)
  planOutline(
    @Body(zodBody(PlanOutlineRequestSchema)) body: PlanOutlineRequest,
  ): Promise<CourseDetail> {
    return this.authoring.planOutline(body);
  }

  @RequirePermission("course:edit", "course:create")
  @Patch("sections/:sectionId")
  renameSection(
    @Param("sectionId") sectionId: string,
    @Body(zodBody(RenameSchema)) body: Rename,
  ): Promise<CourseDetail> {
    return this.authoring.renameSection(sectionId, body.title);
  }

  /**
   * Deleting a section deletes the lessons in it, by cascade. That is the
   * behaviour the builder's confirmation dialog describes, and it is why there
   * is a dialog.
   */
  @RequirePermission("course:edit", "course:create")
  @Delete("sections/:sectionId")
  @HttpCode(HttpStatus.OK)
  removeSection(@Param("sectionId") sectionId: string): Promise<CourseDetail> {
    return this.authoring.removeSection(sectionId);
  }

  /* ---- units ----------------------------------------------------------- */

  @RequirePermission("course:edit", "course:create")
  @Post("units")
  @HttpCode(HttpStatus.CREATED)
  createUnit(
    @Body(zodBody(CreateUnitRequestSchema)) body: CreateUnitRequest,
  ): Promise<CourseDetail> {
    return this.authoring.createUnit(body);
  }

  /** Also how a unit moves between sections. */
  @RequirePermission("course:edit", "course:create")
  @Post("units/reorder")
  @HttpCode(HttpStatus.OK)
  reorderUnits(
    @Body(zodBody(ReorderUnitsRequestSchema)) body: ReorderUnitsRequest,
  ): Promise<CourseDetail> {
    return this.authoring.reorderUnits(body);
  }

  @RequirePermission("course:edit", "course:create")
  @Patch("units/:unitId")
  updateUnit(
    @Param("unitId") unitId: string,
    @Body(zodBody(UpdateUnitRequestSchema)) body: UpdateUnitRequest,
  ): Promise<CourseDetail> {
    return this.authoring.updateUnit(unitId, body);
  }

  /** An assignment lesson's brief and what may be handed in. DECISIONS 235. */
  @RequirePermission("course:edit", "course:create")
  @Patch("units/:unitId/assignment")
  updateAssignmentBrief(
    @Param("unitId") unitId: string,
    @Body(zodBody(UpdateAssignmentBriefRequestSchema)) body: UpdateAssignmentBriefRequest,
  ): Promise<CourseDetail> {
    return this.authoring.updateAssignmentBrief(unitId, body);
  }

  @RequirePermission("course:edit", "course:create")
  @Delete("units/:unitId")
  @HttpCode(HttpStatus.OK)
  removeUnit(@Param("unitId") unitId: string): Promise<CourseDetail> {
    return this.authoring.removeUnit(unitId);
  }
}
