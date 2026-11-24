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
   * Rate limited hard, and by design the tightest limit in the API.
   *
   * Five attempts a minute is generous for a person who has forgotten which
   * password they used, and useless for anybody working through a list. The
   * limits on the others are the same concern from the other end: each one
   * sends or consumes a credential.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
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
   * is 256 random bits, so the limit is about load rather than guessing.
   */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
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

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("forgot-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(
    @Body(zodBody(ForgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<void> {
    return this.auth.forgotPassword(body);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("reset-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(
    @Body(zodBody(ResetPasswordRequestSchema)) body: ResetPasswordRequest,
  ): Promise<void> {
    return this.auth.resetPassword(body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get("invite/:token")
  invitePreview(@Param("token") token: string): Promise<InvitePreview> {
    return this.auth.invitePreview(token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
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
