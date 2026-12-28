import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { type Request } from "express";
import {
  ForgotPasswordRequestSchema,
  FrontDoorSignInRequestSchema,
  type ForgotPasswordRequest,
  type FrontDoorSignIn,
  type FrontDoorSignInRequest,
} from "@corelearn/contracts";

import { zodBody } from "../common/zod.pipe.js";
import { Public } from "./auth.decorators.js";
import { FrontDoorService } from "./front-door.service.js";
import { OFFICE_PER_MINUTE } from "./sign-in-limits.js";

/**
 * The bare domain's sign-in, which belongs to no organisation: excluded from
 * the tenant middleware in AppModule, like signing up, and public.
 */
@Public()
@Controller({ path: "front-door", version: "1" })
export class FrontDoorController {
  constructor(private readonly frontDoor: FrontDoorService) {}

  /**
   * The same limits as signing in at an organisation's address, and the same
   * count of wrong passwords, shared with it: one guess here is a guess at
   * every organisation the address is at, so it must not be extra guesses
   * (DECISIONS 290, 310).
   */
  @Throttle(OFFICE_PER_MINUTE)
  @Post("sign-in")
  @HttpCode(HttpStatus.OK)
  signIn(
    @Body(zodBody(FrontDoorSignInRequestSchema)) body: FrontDoorSignInRequest,
    @Req() request: Request,
  ): Promise<FrontDoorSignIn> {
    return this.frontDoor.signIn(body, request);
  }

  /** Every call may send several emails, so as few as asking at one address. */
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("forgot-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(
    @Body(zodBody(ForgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<void> {
    return this.frontDoor.forgotPassword(body);
  }
}
