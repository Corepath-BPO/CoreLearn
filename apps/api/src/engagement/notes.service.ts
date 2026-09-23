import { Injectable } from "@nestjs/common";
import {
  NoteSchema,
  NoteWithContextSchema,
  type CreateNoteRequest,
  type Note,
  type NoteWithContext,
} from "@corelearn/contracts";

import { forbidden, notFound } from "../common/api-error.js";
import { iso } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";

const NOTE_SELECT = {
  id: true,
  userId: true,
  courseId: true,
  unitId: true,
  positionSeconds: true,
  body: true,
  createdAt: true,
  updatedAt: true,
} as const;

type NoteRow = {
  id: string;
  userId: string;
  courseId: string;
  unitId: string;
  positionSeconds: number | null;
  body: string;
  createdAt: Date;
  updatedAt: Date;
};

function toNote(row: NoteRow): Note {
  return NoteSchema.parse({
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    unitId: row.unitId,
    positionSeconds: row.positionSeconds,
    body: row.body,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  });
}

/**
 * Notes are private.
 *
 * Every method here is scoped to the person asking, and the ones that take an
 * id check ownership rather than relying on the tenant policy — row-level
 * security keeps one organisation out of another's data, and says nothing
 * about one colleague reading another's notes.
 */
@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  /** The Notes page: everything, with enough context to find it again. */
  async list(): Promise<NoteWithContext[]> {
    const session = this.context.requireSession();

    const rows = await this.prisma.scoped.note.findMany({
      where: { userId: session.userId },
      select: {
        ...NOTE_SELECT,
        course: { select: { title: true, slug: true } },
        unit: { select: { title: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return rows.map((row) =>
      NoteWithContextSchema.parse({
        ...toNote(row),
        courseTitle: row.course.title,
        courseSlug: row.course.slug,
        unitTitle: row.unit.title,
      }),
    );
  }

  /** The player's side panel: this lesson's notes, oldest first. */
  async forUnit(unitId: string): Promise<Note[]> {
    const session = this.context.requireSession();

    const rows = await this.prisma.scoped.note.findMany({
      where: { userId: session.userId, unitId },
      select: NOTE_SELECT,
      // Oldest first, because a note taken at 2:30 belongs before one taken at
      // 4:10 — the panel reads alongside the lesson.
      orderBy: { createdAt: "asc" },
    });

    return rows.map(toNote);
  }

  async create(input: CreateNoteRequest): Promise<Note> {
    const session = this.context.requireSession();

    const unit = await this.prisma.scoped.unit.findUnique({
      where: { id: input.unitId },
      select: { id: true, section: { select: { courseId: true } } },
    });

    if (!unit) throw notFound("That lesson");

    const created = await this.prisma.scoped.note.create({
      data: {
        userId: session.userId,
        // Denormalised from the unit rather than taken from the request: the
        // course a lesson belongs to is not the client's to assert.
        courseId: unit.section.courseId,
        unitId: unit.id,
        tenantId: session.tenantId,
        positionSeconds: input.positionSeconds,
        body: input.body,
      },
      select: NOTE_SELECT,
    });

    return toNote(created);
  }

  async update(noteId: string, body: string): Promise<Note> {
    await this.assertMine(noteId);

    const updated = await this.prisma.scoped.note.update({
      where: { id: noteId },
      data: { body },
      select: NOTE_SELECT,
    });

    return toNote(updated);
  }

  async remove(noteId: string): Promise<void> {
    await this.assertMine(noteId);
    await this.prisma.scoped.note.delete({ where: { id: noteId } });
  }

  private async assertMine(noteId: string): Promise<void> {
    const session = this.context.requireSession();

    const note = await this.prisma.scoped.note.findUnique({
      where: { id: noteId },
      select: { userId: true },
    });

    if (!note) throw notFound("That note");
    if (note.userId !== session.userId) throw forbidden();
  }
}
