import { Body, Controller, Get, HttpCode, HttpStatus, Patch } from "@nestjs/common";
import {
  UpdateTenantRequestSchema,
  type Tenant,
  type UpdateTenantRequest,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodBody } from "../common/zod.pipe.js";
import { SettingsService } from "./settings.service.js";

@Controller({ path: "settings", version: "1" })
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /**
   * Readable by anybody signed in. The tenant carries the branding every
   * screen draws itself with — the logo, the colour, the product name — so a
   * permission here would hide the organisation's own identity from its
   * learners.
   */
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
}
