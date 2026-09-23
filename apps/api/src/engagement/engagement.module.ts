import { Module } from "@nestjs/common";

import { NotesController, NotificationsController } from "./engagement.controller.js";
import { NotesService } from "./notes.service.js";
import { NotificationsService } from "./notifications.service.js";

/**
 * Notes and notifications together: both are one person's own records,
 * neither is big enough to warrant a module of its own, and keeping them
 * apart would mean two files that say the same thing about scoping.
 */
@Module({
  controllers: [NotesController, NotificationsController],
  providers: [NotesService, NotificationsService],
})
export class EngagementModule {}
