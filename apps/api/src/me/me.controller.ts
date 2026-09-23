import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  MyLearningParamsSchema,
  UserPreferencesSchema,
  type EnrolledCourse,
  type LearnerHome,
  type MyLearningParams,
  type Paginated,
  type User,
  type UserPreferences,
} from "@corelearn/contracts";

import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { MeService } from "./me.service.js";

const MyLearningQuerySchema = MyLearningParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

/**
 * Everything here is about the person asking, so nothing here takes a
 * permission. "May I see my own learning" is not a question a role answers.
 */
@Controller({ path: "me", version: "1" })
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get("home")
  home(): Promise<LearnerHome> {
    return this.me.home();
  }

  @Get("learning")
  learning(
    @Query(zodQuery(MyLearningQuerySchema)) params: MyLearningParams,
  ): Promise<Paginated<EnrolledCourse>> {
    return this.me.learning(params);
  }

  @Patch("preferences")
  @HttpCode(HttpStatus.OK)
  updatePreferences(
    @Body(zodBody(UserPreferencesSchema)) body: UserPreferences,
  ): Promise<User> {
    return this.me.updatePreferences(body);
  }
}
