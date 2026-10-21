import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import {
  CreateNoteRequestSchema,
  type CreateNoteRequest,
  type Note,
  type NoteWithContext,
  type Notification,
} from "@corelearn/contracts";

import { zodBody } from "../common/zod.pipe.js";
import { NotesService } from "./notes.service.js";
import { NotificationsService } from "./notifications.service.js";

const UpdateNoteSchema = z.object({ body: z.string().min(1, "Write something first") });
type UpdateNote = z.infer<typeof UpdateNoteSchema>;

/**
 * Notes. Private to the person who wrote them, so nothing here takes a
 * permission — and the service checks ownership on every method that takes an
 * id, because the tenant policy has nothing to say about one colleague and
 * the next.
 */
@Controller({ path: "notes", version: "1" })
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  list(): Promise<NoteWithContext[]> {
    return this.notes.list();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(zodBody(CreateNoteRequestSchema)) body: CreateNoteRequest): Promise<Note> {
    return this.notes.create(body);
  }

  @Get("unit/:unitId")
  forUnit(@Param("unitId") unitId: string): Promise<Note[]> {
    return this.notes.forUnit(unitId);
  }

  @Patch(":noteId")
  update(
    @Param("noteId") noteId: string,
    @Body(zodBody(UpdateNoteSchema)) body: UpdateNote,
  ): Promise<Note> {
    return this.notes.update(noteId, body.body);
  }

  @Delete(":noteId")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param("noteId") noteId: string): Promise<void> {
    return this.notes.remove(noteId);
  }
}

/** Somebody's own inbox. No role makes another person's your business. */
@Controller({ path: "notifications", version: "1" })
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(): Promise<Notification[]> {
    return this.notifications.list();
  }

  @Get("unread-count")
  unreadCount(): Promise<number> {
    return this.notifications.unreadCount();
  }

  @Post("read-all")
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllRead(): Promise<void> {
    return this.notifications.markAllRead();
  }

  @Post(":notificationId/read")
  @HttpCode(HttpStatus.OK)
  markRead(@Param("notificationId") notificationId: string): Promise<Notification> {
    return this.notifications.markRead(notificationId);
  }
}
