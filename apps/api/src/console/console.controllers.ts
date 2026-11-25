import {
  Body,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { type Request, type Response } from "express";
import {
  ConsoleForgotPasswordRequestSchema,
  ConsoleOrganisationListParamsSchema,
  ConsoleSignInRequestSchema,
  ConsoleSignupListParamsSchema,
  CreateOrganisationRequestSchema,
  InviteStaffRequestSchema,
  RejectSignupRequestSchema,
  StaffSetPasswordRequestSchema,
  SuspendOrganisationRequestSchema,
  UpdateStaffRequestSchema,
  UpdateWebsitePricingRequestSchema,
  type ConsoleForgotPasswordRequest,
  type ConsoleOrganisation,
  type ConsoleOrganisationDetail,
  type ConsoleOrganisationListParams,
  type ConsoleOverview,
  type ConsolePricing,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type ConsoleSignup,
  type ConsoleSignupListParams,
  type CreateOrganisationRequest,
  type InviteStaffRequest,
  type RejectSignupRequest,
  type SignupDecisionResult,
  type StaffAuditEvent,
  type StaffInviteResult,
  type StaffMember,
  type StaffSetPasswordRequest,
  type StaffTokenPreview,
  type SuspendOrganisationRequest,
  type UpdateStaffRequest,
  type UpdateWebsitePricingRequest,
} from "@corelearn/contracts";

import { zodBody, zodQuery } from "../common/zod.pipe.js";
import {
  ConsoleController,
  CurrentStaff,
  RequireStaffPermission,
  StaffPublic,
  type StaffContext,
} from "./console.decorators.js";
import { OrganisationsService } from "./organisations.service.js";
import { WebsitePricingService } from "./pricing.service.js";
import { SignupsService } from "./signups.service.js";
import { StaffSessionService } from "./staff-session.service.js";
import { StaffService } from "./staff.service.js";

/*
 * Every route the console has. All of them are under /api/v1/console, all
 * answer only at the console's own address, and all but the few marked
 * @StaffPublic() need a member of staff signed in. See ConsoleAccess.
 */

@ConsoleController("auth")
export class ConsoleAuthController {
  constructor(
    private readonly staff: StaffService,
    private readonly sessions: StaffSessionService,
  ) {}

  /** As tight as any sign-in here, and worth more: this one opens every organisation. */
  @StaffPublic()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("sign-in")
  @HttpCode(HttpStatus.OK)
  signIn(
    @Body(zodBody(ConsoleSignInRequestSchema)) body: ConsoleSignInRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ConsoleSession> {
    return this.staff.signIn(body, request, response);
  }

  @Post("sign-out")
  @HttpCode(HttpStatus.NO_CONTENT)
  signOut(
    @CurrentStaff() staff: StaffContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.sessions.revoke(staff.sessionId, response);
  }

  @Get("me")
  me(@CurrentStaff() staff: StaffContext): Promise<ConsoleSession> {
    return this.staff.sessionFor(staff.staffId);
  }

  @StaffPublic()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post("forgot-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(
    @Body(zodBody(ConsoleForgotPasswordRequestSchema)) body: ConsoleForgotPasswordRequest,
  ): Promise<void> {
    return this.staff.forgotPassword(body.email);
  }

  @StaffPublic()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get("set-password/:token")
  tokenPreview(@Param("token") token: string): Promise<StaffTokenPreview> {
    return this.staff.tokenPreview(token);
  }

  @StaffPublic()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("set-password")
  @HttpCode(HttpStatus.OK)
  setPassword(
    @Body(zodBody(StaffSetPasswordRequestSchema)) body: StaffSetPasswordRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ConsoleSession> {
    return this.staff.setPassword(body, request, response);
  }
}

@ConsoleController("overview")
export class ConsoleOverviewController {
  constructor(private readonly organisations: OrganisationsService) {}

  @RequireStaffPermission("organisation:view")
  @Get()
  overview(): Promise<ConsoleOverview> {
    return this.organisations.overview();
  }
}

@ConsoleController("audit")
export class ConsoleAuditController {
  constructor(private readonly organisations: OrganisationsService) {}

  @RequireStaffPermission("audit:view")
  @Get()
  list(): Promise<StaffAuditEvent[]> {
    return this.organisations.audit();
  }
}

@ConsoleController("organisations")
export class ConsoleOrganisationsController {
  constructor(private readonly organisations: OrganisationsService) {}

  @RequireStaffPermission("organisation:view")
  @Get()
  list(
    @Query(zodQuery(ConsoleOrganisationListParamsSchema))
    params: ConsoleOrganisationListParams,
  ): Promise<ConsoleOrganisation[]> {
    return this.organisations.list(params);
  }

  @RequireStaffPermission("organisation:create")
  @Post()
  create(
    @Body(zodBody(CreateOrganisationRequestSchema)) body: CreateOrganisationRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.organisations.create(body, staff);
  }

  @RequireStaffPermission("organisation:view")
  @Get(":id")
  detail(@Param("id") id: string): Promise<ConsoleOrganisationDetail> {
    return this.organisations.detail(id);
  }

  @RequireStaffPermission("organisation:suspend")
  @Post(":id/suspend")
  @HttpCode(HttpStatus.OK)
  suspend(
    @Param("id") id: string,
    @Body(zodBody(SuspendOrganisationRequestSchema)) body: SuspendOrganisationRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.organisations.suspend(id, body.reason, staff);
  }

  @RequireStaffPermission("organisation:suspend")
  @Post(":id/reactivate")
  @HttpCode(HttpStatus.OK)
  reactivate(
    @Param("id") id: string,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.organisations.reactivate(id, staff);
  }
}

@ConsoleController("signups")
export class ConsoleSignupsController {
  constructor(private readonly signups: SignupsService) {}

  @RequireStaffPermission("signup:view")
  @Get()
  list(
    @Query(zodQuery(ConsoleSignupListParamsSchema)) params: ConsoleSignupListParams,
  ): Promise<ConsoleSignup[]> {
    return this.signups.list(params);
  }

  @RequireStaffPermission("signup:review")
  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  approve(
    @Param("id") id: string,
    @CurrentStaff() staff: StaffContext,
  ): Promise<SignupDecisionResult> {
    return this.signups.approve(id, staff);
  }

  @RequireStaffPermission("signup:review")
  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  reject(
    @Param("id") id: string,
    @Body(zodBody(RejectSignupRequestSchema)) body: RejectSignupRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<SignupDecisionResult> {
    return this.signups.reject(id, body.note, staff);
  }
}

/** The website's prices. Every role sees them; managers and super admins set them. */
@ConsoleController("pricing")
export class ConsolePricingController {
  constructor(private readonly pricing: WebsitePricingService) {}

  @RequireStaffPermission("pricing:view")
  @Get()
  get(): Promise<ConsolePricing> {
    return this.pricing.get();
  }

  @RequireStaffPermission("pricing:edit")
  @Put()
  update(
    @Body(zodBody(UpdateWebsitePricingRequestSchema)) body: UpdateWebsitePricingRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsolePricing> {
    return this.pricing.update(body, staff);
  }
}

@ConsoleController("staff")
export class ConsoleStaffController {
  constructor(private readonly staff: StaffService) {}

  @RequireStaffPermission("staff:view")
  @Get()
  list(): Promise<StaffMember[]> {
    return this.staff.list();
  }

  @RequireStaffPermission("staff:manage")
  @Post()
  invite(
    @Body(zodBody(InviteStaffRequestSchema)) body: InviteStaffRequest,
    @CurrentStaff() actor: StaffContext,
  ): Promise<StaffInviteResult> {
    return this.staff.invite(body, actor);
  }

  @RequireStaffPermission("staff:manage")
  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body(zodBody(UpdateStaffRequestSchema)) body: UpdateStaffRequest,
    @CurrentStaff() actor: StaffContext,
  ): Promise<StaffMember> {
    return this.staff.update(id, body, actor);
  }

  @RequireStaffPermission("staff:manage")
  @Post(":id/resend")
  @HttpCode(HttpStatus.OK)
  resend(
    @Param("id") id: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<{ emailed: boolean }> {
    return this.staff.resend(id, actor);
  }
}
