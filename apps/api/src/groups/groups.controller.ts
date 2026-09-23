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
  SaveGroupRequestSchema,
  SetGroupMembersRequestSchema,
  type Group,
  type SaveGroupRequest,
  type SetGroupMembersRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { GroupsService } from "./groups.service.js";

/**
 * Reading groups needs no permission beyond a session: the enrolment wizard
 * and the leaderboard's group scope both need the list, and neither is an
 * administrative screen. Changing one does.
 */
@Controller({ path: "groups", version: "1" })
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(): Promise<Group[]> {
    return this.groups.list();
  }

  @RequirePermission("group:manage")
  @Post()
  @HttpCode(HttpStatus.OK)
  save(@Body(zodBody(SaveGroupRequestSchema)) body: SaveGroupRequest): Promise<Group> {
    return this.groups.save(body);
  }

  @RequirePermission("group:manage")
  @Post("members")
  @HttpCode(HttpStatus.OK)
  setMembers(
    @Body(zodBody(SetGroupMembersRequestSchema)) body: SetGroupMembersRequest,
  ): Promise<Group> {
    return this.groups.setMembers(body);
  }

  @Get(":groupId")
  get(@Param("groupId") groupId: string): Promise<Group> {
    return this.groups.get(groupId);
  }

  @RequirePermission("group:manage")
  @Delete(":groupId")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("groupId") groupId: string): Promise<void> {
    return this.groups.remove(groupId);
  }
}
