import {
  Controller,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  InviteUsersRequestSchema,
  UserListParamsSchema,
  type InviteUsersRequest,
  type Paginated,
  type User,
  type UserDetail,
  type UserListParams,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { UsersService } from "./users.service.js";

const UserListQuerySchema = UserListParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

@Controller({ path: "users", version: "1" })
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermission("user:edit", "user:invite", "report:view")
  @Get()
  list(
    @Query(zodQuery(UserListQuerySchema)) params: UserListParams,
  ): Promise<Paginated<User>> {
    return this.users.list(params);
  }

  @RequirePermission("user:invite")
  @Post("invite")
  @HttpCode(HttpStatus.OK)
  invite(
    @Body(zodBody(InviteUsersRequestSchema)) body: InviteUsersRequest,
  ): Promise<{ invited: number }> {
    return this.users.invite(body);
  }

  @RequirePermission("user:edit", "report:view")
  @Get(":userId")
  get(@Param("userId") userId: string): Promise<UserDetail> {
    return this.users.get(userId);
  }

  @RequirePermission("user:deactivate")
  @Post(":userId/deactivate")
  @HttpCode(HttpStatus.OK)
  deactivate(@Param("userId") userId: string): Promise<User> {
    return this.users.deactivate(userId);
  }

  @RequirePermission("user:deactivate")
  @Post(":userId/reactivate")
  @HttpCode(HttpStatus.OK)
  reactivate(@Param("userId") userId: string): Promise<User> {
    return this.users.reactivate(userId);
  }
}
