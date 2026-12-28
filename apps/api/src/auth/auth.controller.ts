import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { type Request, type Response } from "express";
import {
  AcceptInviteRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RedeemHandoffRequestSchema,
  ResetPasswordRequestSchema,
  type AcceptInviteRequest,
  type ForgotPasswordRequest,
  type InvitePreview,
  type LoginRequest,
  type RedeemHandoffRequest,
  type ResetPasswordRequest,
  type Session,
} from "@corelearn/contracts";

import { zodBody } from "../common/zod.pipe.js";
import { AuthService } from "./auth.service.js";
import { Public } from "./auth.decorators.js";
import { OFFICE_PER_MINUTE } from "./sign-in-limits.js";

/**
 * The body parameters are typed as the contract, and the pipe is what makes
 * that true — it parses and returns the validated value, so the annotation
 * describes what actually arrives rather than what we hope arrives.
 *
 * `passthrough: true` on every handler that takes a Response. Without it,
 * injecting @Res() tells Nest the handler will send the response itself and a
 * returned value is silently discarded — the request hangs until it times out.
 * These handlers want the response object only to set a cookie.
 */
@Controller({ path: "auth", version: "1" })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * A whole office signs in from one address, so the per-address limit here
   * is about load, not guessing (DECISIONS 310). Wrong passwords are what is
   * counted tightly: ten per email and seventy-five per client address in
   * fifteen minutes, in SignInFailures, before any password is checked.
   */
  @Public()
  @Throttle(OFFICE_PER_MINUTE)
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(
    @Body(zodBody(LoginRequestSchema)) body: LoginRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    return this.auth.login(body, request, response);
  }

  /**
   * The far end of signing in on the bare domain: a one-time token from there,
   * traded here, at the organisation's own address, for a session. The token
   * is 256 random bits, so the limit is about load rather than guessing, and
   * as high as signing in's: every front-door sign-in ends in one.
   */
  @Public()
  @Throttle(OFFICE_PER_MINUTE)
  @Post("handoff")
  @HttpCode(HttpStatus.OK)
  redeemHandoff(
    @Body(zodBody(RedeemHandoffRequestSchema)) body: RedeemHandoffRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    return this.auth.redeemHandoff(body.token, request, response);
  }

  /**
   * Public, so signing out works even when the session has already expired.
   * Behind the guard it would answer 401 to somebody trying to sign out, which
   * is unhelpful and would leave the cookie in place.
   */
  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) response: Response): Promise<void> {
    return this.auth.logout(response);
  }

  /**
   * Public in the routing sense only. It throws UNAUTHENTICATED when there is
   * no session — which is what the contract promises and what the client uses
   * to decide whether to show the app or the sign-in page, so it has to be
   * reachable without one in order to say so.
   */
  @Public()
  @Get("me")
  me(): Promise<Session> {
    return this.auth.me();
  }

  /**
   * Still three a minute from one address: every call may send an email, and
   * somebody refused here waits a minute, not a shift — knowing your
   * password, you never come this way (DECISIONS 310).
   */
  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("forgot-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(
    @Body(zodBody(ForgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<void> {
    return this.auth.forgotPassword(body);
  }

  /**
   * The link carries 256 random bits and is looked up before the password is
   * hashed, so a made-up one costs a database read. Office-sized, like the
   * rest of signing in.
   */
  @Public()
  @Throttle(OFFICE_PER_MINUTE)
  @Post("reset-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(
    @Body(zodBody(ResetPasswordRequestSchema)) body: ResetPasswordRequest,
  ): Promise<void> {
    return this.auth.resetPassword(body);
  }

  /**
   * Invitations go out to a whole intake at once, and a training room opens
   * them together, from one address. As for a reset link, the token is not
   * guessable and is checked before any password is hashed.
   */
  @Public()
  @Throttle(OFFICE_PER_MINUTE)
  @Get("invite/:token")
  invitePreview(@Param("token") token: string): Promise<InvitePreview> {
    return this.auth.invitePreview(token);
  }

  @Public()
  @Throttle(OFFICE_PER_MINUTE)
  @Post("invite/accept")
  @HttpCode(HttpStatus.OK)
  acceptInvite(
    @Body(zodBody(AcceptInviteRequestSchema)) body: AcceptInviteRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    return this.auth.acceptInvite(body, request, response);
  }
}
