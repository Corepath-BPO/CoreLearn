import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from "@nestjs/common";
import {
  SavePathRequestSchema,
  type LearningPath,
  type PathDetail,
  type SavePathRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { PathsService } from "./paths.service.js";

@Controller({ path: "paths", version: "1" })
export class PathsController {
  constructor(private readonly paths: PathsService) {}

  @Get()
  list(): Promise<LearningPath[]> {
    return this.paths.list();
  }

  @RequirePermission("path:manage")
  @Post()
  @HttpCode(HttpStatus.OK)
  save(
    @Body(zodBody(SavePathRequestSchema)) body: SavePathRequest,
  ): Promise<LearningPath> {
    return this.paths.save(body);
  }

  // `id/:pathId` before `:slug`, so an id route is not read as a slug.
  @Get("id/:pathId")
  byId(@Param("pathId") pathId: string): Promise<PathDetail> {
    return this.paths.byId(pathId);
  }

  @RequirePermission("path:manage")
  @Delete("id/:pathId")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("pathId") pathId: string): Promise<void> {
    return this.paths.remove(pathId);
  }

  @Get(":slug")
  bySlug(@Param("slug") slug: string): Promise<PathDetail> {
    return this.paths.bySlug(slug);
  }
}
