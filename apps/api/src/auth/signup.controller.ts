import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import {
  ConfirmSignupRequestSchema,
  SignupRequestSchema,
  type ConfirmSignupRequest,
  type SignupConfirmed,
  type SignupRequest,
  type SignupStarted,
  type SlugAvailability,
} from "@corelearn/contracts";

import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { Public } from "./auth.decorators.js";
import { SignupService } from "./signup.service.js";

const AvailabilityQuerySchema = z.object({ slug: z.string().trim().toLowerCase() });

/**
 * Outside every organisation: excluded from the tenant middleware in
 * AppModule, and public, because the person using them has no account yet.
 */
@Public()
@Controller({ path: "signup", version: "1" })
export class SignupController {
  constructor(private readonly signup: SignupService) {}

  /** Asked as somebody types, so generous — it reads one indexed row. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get("availability")
  availability(
    @Query(zodQuery(AvailabilityQuerySchema)) query: { slug: string },
  ): Promise<SlugAvailability> {
    return this.signup.availability(query.slug);
  }

  /** Every call sends an email, so few. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  request(
    @Body(zodBody(SignupRequestSchema)) body: SignupRequest,
  ): Promise<SignupStarted> {
    return this.signup.request(body);
  }

  /**
   * Creates the organisation and answers with a handoff to its own address,
   * which sets the session there. Opened on the front door (DECISIONS 227).
   */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("confirm")
  @HttpCode(HttpStatus.OK)
  confirm(
    @Body(zodBody(ConfirmSignupRequestSchema)) body: ConfirmSignupRequest,
  ): Promise<SignupConfirmed> {
    return this.signup.confirm(body.token);
  }
}
