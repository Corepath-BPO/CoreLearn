import { Body, Controller, Get, HttpCode, HttpStatus, Patch } from "@nestjs/common";
import {
  UpdateTenantRequestSchema,
  type Tenant,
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
}
