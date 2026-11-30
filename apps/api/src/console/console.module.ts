import { Global, Module } from "@nestjs/common";

import { AuditService } from "./audit.service.js";
import { ConsoleAccess } from "./console-access.js";
import { ConsoleMailer } from "./console-support.js";
import {
  ConsoleAccountController,
  ConsoleAuditController,
  ConsoleAuthController,
  ConsoleOrganisationsController,
  ConsoleOverviewController,
  ConsolePeopleController,
  ConsolePricingController,
  ConsoleRolesController,
  ConsoleSignupsController,
  ConsoleStaffController,
} from "./console.controllers.js";
import { OrganisationManagementService } from "./organisation-management.service.js";
import { OrganisationsService } from "./organisations.service.js";
import { PeopleService } from "./people.service.js";
import { WebsitePricingService } from "./pricing.service.js";
import { RolesService } from "./roles.service.js";
import { SignupsService } from "./signups.service.js";
import { StaffSecurityService } from "./staff-security.service.js";
import { StaffSessionService } from "./staff-session.service.js";
import { StaffService } from "./staff.service.js";

/**
 * The console: CoreLearn's own staff, and what they do across organisations.
 *
 * Global for its exports. ConsoleAccess, because the SessionGuard that calls
 * it is registered with APP_GUARD and so resolved from the root injector;
 * SignupsService, because confirming a sign-up — which happens outside the
 * console — tells the staff who review them; and StaffService, for the
 * command that creates the first member of staff. See docs/DECISIONS.md 228.
 */
@Global()
@Module({
  controllers: [
    ConsoleAuthController,
    ConsoleAccountController,
    ConsoleOverviewController,
    ConsoleAuditController,
    ConsoleOrganisationsController,
    ConsolePeopleController,
    ConsoleSignupsController,
    ConsolePricingController,
    ConsoleRolesController,
    ConsoleStaffController,
  ],
  providers: [
    ConsoleAccess,
    ConsoleMailer,
    StaffSessionService,
    StaffSecurityService,
    StaffService,
    RolesService,
    AuditService,
    OrganisationsService,
    OrganisationManagementService,
    PeopleService,
    SignupsService,
    WebsitePricingService,
  ],
  exports: [ConsoleAccess, SignupsService, StaffService],
})
export class ConsoleModule {}
