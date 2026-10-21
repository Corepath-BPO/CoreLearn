import { Global, Module } from "@nestjs/common";

import { DeliveryService } from "./delivery.service.js";
import { JobsRunner } from "./jobs.runner.js";
import { NotifyService } from "./notify.service.js";
import { RemindersService } from "./reminders.service.js";

/**
 * Notifications and email: what gets said, to whom, and when.
 *
 * Global because the events it is told about happen all over the API —
 * invitations in users, resets in auth, enrolments, marking, certificates —
 * and every one of those modules would otherwise import it.
 */
@Global()
@Module({
  providers: [DeliveryService, NotifyService, RemindersService, JobsRunner],
  exports: [DeliveryService, NotifyService, RemindersService],
})
export class NotifyModule {}
