import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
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

/**
 * The bare domain's sign-in, which belongs to no organisation: excluded from
 * the tenant middleware in AppModule, like signing up, and public.
 */
@Public()
@Controller({ path: "front-door", version: "1" })
export class FrontDoorController {
  constructor(private readonly frontDoor: FrontDoorService) {}

  /**
   * As tight as signing in at an organisation's address, and more worth it:
   * one guess here is a guess at every organisation the address is at.
   */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("sign-in")
  @HttpCode(HttpStatus.OK)
  signIn(
    @Body(zodBody(FrontDoorSignInRequestSchema)) body: FrontDoorSignInRequest,
  ): Promise<FrontDoorSignIn> {
    return this.frontDoor.signIn(body);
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
