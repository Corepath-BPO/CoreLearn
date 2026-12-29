import {
  Controller,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  ChangeRoleRequestSchema,
  InviteUsersRequestSchema,
  UserListParamsSchema,
  type ChangeRoleRequest,
  type InviteUsersRequest,
  type Paginated,
  type Seats,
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

  /** For `report:view` alone, a directory without records. See the service. */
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

  /** Before `:userId`, or "seats" would be read as somebody's id. */
  @RequirePermission("user:invite", "user:edit")
  @Get("seats")
  seats(): Promise<Seats> {
    return this.users.seats();
  }

  /**
   * Somebody's whole record, every course they are on included. People
   * management only: an instructor's view of their learners is the reports,
   * which are limited to the courses they teach (DECISIONS 216, 283).
   */
  @RequirePermission("user:edit")
  @Get(":userId")
  get(@Param("userId") userId: string): Promise<UserDetail> {
    return this.users.get(userId);
  }

  /**
   * A fresh invitation for somebody who has not accepted theirs. The Users
   * page's bulk action calls this once per person ticked, so it keeps the
   * API's general rate limit; the service's five-minute wait per person is
   * what keeps an inbox from being flooded (DECISIONS 266).
   */
  @RequirePermission("user:invite")
  @Post(":userId/resend-invitation")
  @HttpCode(HttpStatus.OK)
  resendInvitation(@Param("userId") userId: string): Promise<User> {
    return this.users.resendInvitation(userId);
  }

  /** Learner, instructor or administrator. Who may change whose: see the service. */
  @RequirePermission("user:edit")
  @Patch(":userId/role")
  changeRole(
    @Param("userId") userId: string,
    @Body(zodBody(ChangeRoleRequestSchema)) body: ChangeRoleRequest,
  ): Promise<User> {
    return this.users.changeRole(userId, body.role);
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
