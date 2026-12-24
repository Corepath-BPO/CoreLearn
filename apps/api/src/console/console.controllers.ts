import {
  Body,
  Delete,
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
import { z } from "zod";
import {
  AddOrganisationNoteRequestSchema,
  AuditListParamsSchema,
  ChangeOrganisationAddressRequestSchema,
  ConsoleDeleteOrganisationRequestSchema,
  ConsolePeopleListParamsSchema,
  ConsoleTransferOwnershipRequestSchema,
  InviteAdministratorRequestSchema,
  ReasonRequestSchema,
  SetOrganisationLimitsRequestSchema,
  SetOrganisationTagsRequestSchema,
  UpdateOrganisationRequestSchema,
  type AddOrganisationNoteRequest,
  type AddressAvailability,
  type ChangeOrganisationAddressRequest,
  type ConsoleDeleteOrganisationRequest,
  type ConsolePeopleListParams,
  type ConsolePeoplePage,
  type ConsolePersonDetail,
  type ConsoleTransferOwnershipRequest,
  type InviteAdministratorRequest,
  type ReasonRequest,
  type SetOrganisationLimitsRequest,
  type SetOrganisationTagsRequest,
  type UpdateOrganisationRequest,
  ChangeOwnPasswordRequestSchema,
  ConfirmIdentityRequestSchema,
  ConsoleForgotPasswordRequestSchema,
  ConsoleOrganisationListParamsSchema,
  ConsoleSignInRequestSchema,
  ConsoleSignupListParamsSchema,
  CreateOrganisationRequestSchema,
  InviteStaffRequestSchema,
  RejectSignupRequestSchema,
  SaveRoleRequestSchema,
  StaffSetPasswordRequestSchema,
  SuspendOrganisationRequestSchema,
  TwoFactorCodeRequestSchema,
  UpdateStaffRequestSchema,
  UpdateWebsitePricingRequestSchema,
  type AuditListParams,
  type AuditPage,
  type ChangeOwnPasswordRequest,
  type ConfirmIdentityRequest,
  type ConsoleAuthStep,
  type ConsoleForgotPasswordRequest,
  type ConsoleOrganisationDetail,
  type ConsoleOrganisationListParams,
  type ConsoleOrganisationPage,
  type ConsoleOverview,
  type ConsolePricing,
  type ConsoleRole,
  type ConsoleSession,
  type ConsoleSignInRequest,
  type ConsoleSignup,
  type ConsoleSignupListParams,
  type CreateOrganisationRequest,
  type InviteStaffRequest,
  type RecoveryCodes,
  type RejectSignupRequest,
  type SaveRoleRequest,
  type SignupDecisionResult,
  type StaffDetail,
  type StaffInviteResult,
  type StaffMember,
  type StaffSecurity,
  type StaffSetPasswordRequest,
  type StaffTokenPreview,
  type SuspendOrganisationRequest,
  type TwoFactorCodeRequest,
  type TwoFactorSetup,
  type UpdateStaffRequest,
  type UpdateWebsitePricingRequest,
} from "@corelearn/contracts";

import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { AuditService } from "./audit.service.js";

/**
 * `?slug=a&slug=b` reaches a raw `@Query("slug")` as an array, which the
 * check then tried to lower-case and answered with a 500. Read through a
 * schema, it is a 422 like any other bad input (DECISIONS 293).
 */
const AddressAvailableQuerySchema = z.object({ slug: z.string().default("") });
import {
  AllowPendingStaff,
  ConsoleController,
  CurrentStaff,
  OptionalStaff,
  RequireStaffPermission,
  StaffPublic,
  type StaffContext,
} from "./console.decorators.js";
import { OrganisationManagementService } from "./organisation-management.service.js";
import { OrganisationsService } from "./organisations.service.js";
import { PeopleService } from "./people.service.js";
import { WebsitePricingService } from "./pricing.service.js";
import { RolesService } from "./roles.service.js";
import { SignupsService } from "./signups.service.js";
import { StaffSecurityService } from "./staff-security.service.js";
import { StaffService } from "./staff.service.js";

/*
 * Every route the console has. All of them are under /api/v1/console, all
 * answer only at the console's own address, and all but the few marked
 * @StaffPublic() need a member of staff signed in — with their second factor
 * proved, unless the route is the step that proves it. See ConsoleAccess.
 */

/**
 * Sent rather than returned: a returned string goes through the interceptor
 * that makes every body JSON, and a CSV file in quotes is no CSV file.
 */
function sendCsv(response: Response, file: { fileName: string; csv: string }): void {
  response.setHeader("Content-Type", "text/csv; charset=utf-8");
  response.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
  response.setHeader("Cache-Control", "no-store");
  // A byte order mark, so Excel reads the file as UTF-8 rather than guessing.
  response.send(`\uFEFF${file.csv}`);
}

@ConsoleController("auth")
export class ConsoleAuthController {
  constructor(
    private readonly staff: StaffService,
    private readonly security: StaffSecurityService,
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
  ): Promise<ConsoleAuthStep> {
    return this.staff.signIn(body, request, response);
  }

  /** How far this browser has got: signed out, part-way, or in. */
  @StaffPublic()
  @Get("state")
  async state(@OptionalStaff() staff: StaffContext | null): Promise<ConsoleAuthStep> {
    return { state: await this.security.state(staff) };
  }

  @AllowPendingStaff()
  @Post("sign-out")
  @HttpCode(HttpStatus.NO_CONTENT)
  signOut(
    @CurrentStaff() staff: StaffContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.security.signOut(staff, response);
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
  ): Promise<ConsoleAuthStep> {
    return this.staff.setPassword(body, request, response);
  }

  /** The secret for an authenticator app, for somebody setting two-factor up. */
  @AllowPendingStaff()
  @Get("two-factor/setup")
  setup(@CurrentStaff() staff: StaffContext): Promise<TwoFactorSetup> {
    return this.security.setup(staff);
  }

  @AllowPendingStaff()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("two-factor/enable")
  @HttpCode(HttpStatus.OK)
  enable(
    @Body(zodBody(TwoFactorCodeRequestSchema)) body: TwoFactorCodeRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<RecoveryCodes> {
    return this.security.enable(staff, body.code);
  }

  /** The second step of signing in. Tight, and the account itself locks after five wrong codes. */
  @AllowPendingStaff()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("two-factor/verify")
  @HttpCode(HttpStatus.NO_CONTENT)
  verify(
    @Body(zodBody(TwoFactorCodeRequestSchema)) body: TwoFactorCodeRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<void> {
    return this.security.verifyCode(staff, body.code);
  }
}

/** A member of staff's own security: needs no permission, only being signed in. */
@ConsoleController("account")
export class ConsoleAccountController {
  constructor(private readonly security: StaffSecurityService) {}

  @Get("security")
  security_(@CurrentStaff() staff: StaffContext): Promise<StaffSecurity> {
    return this.security.mine(staff);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("password")
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(
    @Body(zodBody(ChangeOwnPasswordRequestSchema)) body: ChangeOwnPasswordRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<void> {
    return this.security.changePassword(staff, body);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("two-factor/recovery-codes")
  @HttpCode(HttpStatus.OK)
  recoveryCodes(
    @Body(zodBody(ConfirmIdentityRequestSchema)) body: ConfirmIdentityRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<RecoveryCodes> {
    return this.security.newRecoveryCodes(staff, body);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("two-factor/restart")
  @HttpCode(HttpStatus.NO_CONTENT)
  restart(
    @Body(zodBody(ConfirmIdentityRequestSchema)) body: ConfirmIdentityRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<void> {
    return this.security.restart(staff, body);
  }

  @Post("sessions/sign-out-others")
  @HttpCode(HttpStatus.NO_CONTENT)
  signOutOthers(@CurrentStaff() staff: StaffContext): Promise<void> {
    return this.security.signOutOthers(staff);
  }

  @Delete("sessions/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeSession(
    @Param("id") id: string,
    @CurrentStaff() staff: StaffContext,
  ): Promise<void> {
    return this.security.revokeOwnSession(staff, id);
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
  constructor(private readonly audit: AuditService) {}

  @RequireStaffPermission("audit:view")
  @Get()
  list(
    @Query(zodQuery(AuditListParamsSchema)) params: AuditListParams,
  ): Promise<AuditPage> {
    return this.audit.list(params);
  }

  @RequireStaffPermission("audit:export")
  @Get("export")
  async export(
    @Query(zodQuery(AuditListParamsSchema)) params: AuditListParams,
    @CurrentStaff() staff: StaffContext,
    @Res() response: Response,
  ): Promise<void> {
    sendCsv(response, await this.audit.export(params, staff));
  }
}

@ConsoleController("organisations")
export class ConsoleOrganisationsController {
  constructor(
    private readonly organisations: OrganisationsService,
    private readonly management: OrganisationManagementService,
  ) {}

  @RequireStaffPermission("organisation:view")
  @Get()
  list(
    @Query(zodQuery(ConsoleOrganisationListParamsSchema))
    params: ConsoleOrganisationListParams,
  ): Promise<ConsoleOrganisationPage> {
    return this.organisations.list(params);
  }

  /** Before `:id`, or "export" would be read as an organisation's id. */
  @RequireStaffPermission("organisation:view")
  @Get("export")
  async export(
    @Query(zodQuery(ConsoleOrganisationListParamsSchema))
    params: ConsoleOrganisationListParams,
    @CurrentStaff() staff: StaffContext,
    @Res() response: Response,
  ): Promise<void> {
    sendCsv(response, await this.organisations.export(params, staff));
  }

  /** Every tag in use, for the list's filter. Before `:id`, like the export. */
  @RequireStaffPermission("organisation:view")
  @Get("tags")
  tags(): Promise<string[]> {
    return this.organisations.tags();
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

  @RequireStaffPermission("organisation:edit")
  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body(zodBody(UpdateOrganisationRequestSchema)) body: UpdateOrganisationRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.update(id, body, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Put(":id/tags")
  setTags(
    @Param("id") id: string,
    @Body(zodBody(SetOrganisationTagsRequestSchema)) body: SetOrganisationTagsRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.setTags(id, body.tags, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Post(":id/notes")
  @HttpCode(HttpStatus.OK)
  addNote(
    @Param("id") id: string,
    @Body(zodBody(AddOrganisationNoteRequestSchema)) body: AddOrganisationNoteRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.addNote(id, body, staff);
  }

  @RequireStaffPermission("organisation:limits")
  @Put(":id/limits")
  setLimits(
    @Param("id") id: string,
    @Body(zodBody(SetOrganisationLimitsRequestSchema)) body: SetOrganisationLimitsRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.setLimits(id, body, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Get(":id/address-available")
  addressAvailable(
    @Param("id") id: string,
    @Query(zodQuery(AddressAvailableQuerySchema)) { slug }: { slug: string },
  ): Promise<AddressAvailability> {
    return this.management.addressAvailable(id, slug);
  }

  @RequireStaffPermission("organisation:edit")
  @Post(":id/address")
  @HttpCode(HttpStatus.OK)
  changeAddress(
    @Param("id") id: string,
    @Body(zodBody(ChangeOrganisationAddressRequestSchema))
    body: ChangeOrganisationAddressRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail & { emailed: number }> {
    return this.management.changeAddress(id, body, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Post(":id/owner")
  @HttpCode(HttpStatus.OK)
  transferOwnership(
    @Param("id") id: string,
    @Body(zodBody(ConsoleTransferOwnershipRequestSchema))
    body: ConsoleTransferOwnershipRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.transferOwnership(id, body, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Post(":id/administrators")
  @HttpCode(HttpStatus.OK)
  inviteAdministrator(
    @Param("id") id: string,
    @Body(zodBody(InviteAdministratorRequestSchema)) body: InviteAdministratorRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.inviteAdministrator(id, body.email, staff);
  }

  @RequireStaffPermission("organisation:edit")
  @Post(":id/administrators/:userId/resend")
  @HttpCode(HttpStatus.OK)
  resendInvitation(
    @Param("id") id: string,
    @Param("userId") userId: string,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    return this.management.resendInvitation(id, userId, staff);
  }

  @RequireStaffPermission("organisation:view")
  @Get(":id/export")
  async exportRecord(
    @Param("id") id: string,
    @CurrentStaff() staff: StaffContext,
    @Res() response: Response,
  ): Promise<void> {
    sendCsv(response, await this.management.exportRecord(id, staff));
  }

  /** For good. A POST with a body rather than a DELETE: it carries a reason and a code. */
  @RequireStaffPermission("organisation:delete")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(":id/delete")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param("id") id: string,
    @Body(zodBody(ConsoleDeleteOrganisationRequestSchema))
    body: ConsoleDeleteOrganisationRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<void> {
    return this.management.remove(id, body, staff);
  }
}

/** Everybody with an account, in every organisation. */
@ConsoleController("people")
export class ConsolePeopleController {
  constructor(private readonly people: PeopleService) {}

  @RequireStaffPermission("people:view")
  @Get()
  list(
    @Query(zodQuery(ConsolePeopleListParamsSchema)) params: ConsolePeopleListParams,
  ): Promise<ConsolePeoplePage> {
    return this.people.list(params);
  }

  /** Before `:id`, or "export" would be read as a person's id. */
  @RequireStaffPermission("people:view")
  @Get("export")
  async export(
    @Query(zodQuery(ConsolePeopleListParamsSchema)) params: ConsolePeopleListParams,
    @CurrentStaff() staff: StaffContext,
    @Res() response: Response,
  ): Promise<void> {
    sendCsv(response, await this.people.export(params, staff));
  }

  @RequireStaffPermission("people:view")
  @Get(":id")
  detail(@Param("id") id: string): Promise<ConsolePersonDetail> {
    return this.people.detail(id);
  }

  @RequireStaffPermission("people:manage")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(":id/password-link")
  @HttpCode(HttpStatus.OK)
  passwordLink(
    @Param("id") id: string,
    @Body(zodBody(ReasonRequestSchema)) body: ReasonRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsolePersonDetail> {
    return this.people.sendPasswordLink(id, body.reason, staff);
  }

  @RequireStaffPermission("people:manage")
  @Post(":id/sign-out")
  @HttpCode(HttpStatus.OK)
  signOut(
    @Param("id") id: string,
    @Body(zodBody(ReasonRequestSchema)) body: ReasonRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsolePersonDetail> {
    return this.people.signOut(id, body.reason, staff);
  }

  @RequireStaffPermission("people:manage")
  @Post(":id/deactivate")
  @HttpCode(HttpStatus.OK)
  deactivate(
    @Param("id") id: string,
    @Body(zodBody(ReasonRequestSchema)) body: ReasonRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsolePersonDetail> {
    return this.people.deactivate(id, body.reason, staff);
  }

  @RequireStaffPermission("people:manage")
  @Post(":id/reactivate")
  @HttpCode(HttpStatus.OK)
  reactivate(
    @Param("id") id: string,
    @Body(zodBody(ReasonRequestSchema)) body: ReasonRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsolePersonDetail> {
    return this.people.reactivate(id, body.reason, staff);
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

/**
 * The roles staff can hold. Anybody who can see the staff can see the roles;
 * only a super admin makes or changes one.
 */
@ConsoleController("roles")
export class ConsoleRolesController {
  constructor(private readonly roles: RolesService) {}

  @RequireStaffPermission("staff:view", "role:manage")
  @Get()
  list(): Promise<ConsoleRole[]> {
    return this.roles.list();
  }

  @RequireStaffPermission("role:manage")
  @Post()
  create(
    @Body(zodBody(SaveRoleRequestSchema)) body: SaveRoleRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleRole> {
    return this.roles.create(body, staff);
  }

  @RequireStaffPermission("role:manage")
  @Put(":id")
  update(
    @Param("id") id: string,
    @Body(zodBody(SaveRoleRequestSchema)) body: SaveRoleRequest,
    @CurrentStaff() staff: StaffContext,
  ): Promise<ConsoleRole> {
    return this.roles.update(id, body, staff);
  }

  @RequireStaffPermission("role:manage")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("id") id: string, @CurrentStaff() staff: StaffContext): Promise<void> {
    return this.roles.remove(id, staff);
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

  /** Sessions and sign-in history are a person's own business, or a super admin's. */
  @RequireStaffPermission("staff:manage")
  @Get(":id")
  detail(
    @Param("id") id: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<StaffDetail> {
    return this.staff.detail(id, actor);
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

  @RequireStaffPermission("staff:manage")
  @Post(":id/two-factor/reset")
  @HttpCode(HttpStatus.NO_CONTENT)
  resetTwoFactor(
    @Param("id") id: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<void> {
    return this.staff.resetTwoFactor(id, actor);
  }

  @RequireStaffPermission("staff:manage")
  @Post(":id/password-link")
  @HttpCode(HttpStatus.OK)
  passwordLink(
    @Param("id") id: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<{ emailed: boolean }> {
    return this.staff.sendPasswordLink(id, actor);
  }

  @RequireStaffPermission("staff:manage")
  @Post(":id/sign-out")
  @HttpCode(HttpStatus.NO_CONTENT)
  signOutEverywhere(
    @Param("id") id: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<void> {
    return this.staff.signOut(id, null, actor);
  }

  @RequireStaffPermission("staff:manage")
  @Delete(":id/sessions/:sessionId")
  @HttpCode(HttpStatus.NO_CONTENT)
  signOutSession(
    @Param("id") id: string,
    @Param("sessionId") sessionId: string,
    @CurrentStaff() actor: StaffContext,
  ): Promise<void> {
    return this.staff.signOut(id, sessionId, actor);
  }
}
