import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
} from "@nestjs/common";
import { type Response } from "express";
import {
  DeleteOrganisationRequestSchema,
  TransferOwnershipRequestSchema,
  UpdateOrganisationSettingsRequestSchema,
  UpdateTenantRequestSchema,
  type DeleteOrganisationRequest,
  type OrganisationSettings,
  type Tenant,
  type TransferOwnershipRequest,
  type UpdateOrganisationSettingsRequest,
  type UpdateTenantRequest,
} from "@corelearn/contracts";

import { Public, RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { SettingsService } from "./settings.service.js";

@Controller({ path: "settings", version: "1" })
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /**
   * Readable without a session at all.
   *
   * The tenant carries the branding every screen draws itself with — the
   * logo, the colour, the product name — and the screen that needs it most
   * is the one nobody is signed in to. A sign-in page showing the vendor's
   * name and the vendor's mark to somebody arriving at their employer's
   * learning platform is the white-labelling failing at precisely the moment
   * it matters.
   *
   * Nothing in Tenant is a secret. The name, logo and colour are on every
   * page the organisation shows the public; the five settings are its own
   * preferences about goals and leaderboards. The tenant is resolved from the
   * hostname, so this tells a caller only what the address they already typed
   * would have told them.
   */
  @Public()
  @Get()
  tenant(): Promise<Tenant> {
    return this.settings.tenant();
  }

  @RequirePermission("settings:manage")
  @Patch()
  @HttpCode(HttpStatus.OK)
  updateTenant(
    @Body(zodBody(UpdateTenantRequestSchema)) body: UpdateTenantRequest,
  ): Promise<Tenant> {
    return this.settings.updateTenant(body);
  }

  /** The settings only administrators see; ownership, export and deletion below. */
  @RequirePermission("settings:manage")
  @Get("organisation")
  organisation(): Promise<OrganisationSettings> {
    return this.settings.organisationSettings();
  }

  @RequirePermission("settings:manage")
  @Patch("organisation")
  @HttpCode(HttpStatus.OK)
  updateOrganisation(
    @Body(zodBody(UpdateOrganisationSettingsRequestSchema))
    body: UpdateOrganisationSettingsRequest,
  ): Promise<OrganisationSettings> {
    return this.settings.updateOrganisationSettings(body);
  }

  /* The owner's own: the service refuses anybody else with a 403. */

  @RequirePermission("settings:manage")
  @Post("organisation/owner")
  @HttpCode(HttpStatus.OK)
  transferOwnership(
    @Body(zodBody(TransferOwnershipRequestSchema)) body: TransferOwnershipRequest,
  ): Promise<OrganisationSettings> {
    return this.settings.transferOwnership(body.userId);
  }

  @RequirePermission("settings:manage")
  @Get("organisation/export")
  async exportData(@Res() response: Response): Promise<void> {
    const { fileName, body } = await this.settings.exportData();
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    response.setHeader("Cache-Control", "no-store");
    response.send(body);
  }

  @RequirePermission("settings:manage")
  @Delete("organisation")
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteOrganisation(
    @Body(zodBody(DeleteOrganisationRequestSchema)) body: DeleteOrganisationRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.settings.deleteOrganisation(body, response);
  }
}
