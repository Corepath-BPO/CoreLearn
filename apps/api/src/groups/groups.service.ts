import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  GroupSchema,
  type Group,
  type SaveGroupRequest,
  type SetGroupMembersRequest,
} from "@corelearn/contracts";

import { conflict, notFound } from "../common/api-error.js";
import { iso } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";

const GROUP_SELECT = {
  id: true,
  tenantId: true,
  name: true,
  description: true,
  createdAt: true,
  members: { select: { userId: true } },
  autoEnrollCourses: { select: { courseId: true } },
  autoEnrollPaths: { select: { pathId: true } },
} as const;

type GroupRow = {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  createdAt: Date;
  members: { userId: string }[];
  autoEnrollCourses: { courseId: string }[];
  autoEnrollPaths: { pathId: string }[];
};

function toGroup(row: GroupRow): Group {
  return GroupSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    memberIds: row.members.map((member) => member.userId),
    autoEnrollCourseIds: row.autoEnrollCourses.map((link) => link.courseId),
    autoEnrollPathIds: row.autoEnrollPaths.map((link) => link.pathId),
    createdAt: iso(row.createdAt),
  });
}

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  async list(): Promise<Group[]> {
    const rows = await this.prisma.scoped.group.findMany({
      select: GROUP_SELECT,
      orderBy: { name: "asc" },
    });

    return rows.map(toGroup);
  }

  async get(groupId: string): Promise<Group> {
    const row = await this.prisma.scoped.group.findUnique({
      where: { id: groupId },
      select: GROUP_SELECT,
    });

    if (!row) throw notFound("That group");
    return toGroup(row);
  }

  /** Null `groupId` creates; an id renames the group it names. */
  async save(input: SaveGroupRequest): Promise<Group> {
    const tenantId = this.context.tenantId();

    return this.prisma.transaction(async (tx) => {
      const clash = await tx.group.findFirst({
        where: {
          name: input.name,
          ...(input.groupId ? { id: { not: input.groupId } } : {}),
        },
        select: { id: true },
      });

      // The unique constraint would catch this anyway, with a message about a
      // database index rather than about the name somebody typed.
      if (clash) {
        throw conflict(`There is already a group called "${input.name}".`);
      }

      const groupId = input.groupId
        ? (
            await tx.group.update({
              where: { id: input.groupId },
              data: { name: input.name, description: input.description },
              select: { id: true },
            })
          ).id
        : (
            await tx.group.create({
              data: { tenantId, name: input.name, description: input.description },
              select: { id: true },
            })
          ).id;

      await this.setAutoEnrol(tx, groupId, input);

      return this.load(tx, groupId);
    });
  }

  /**
   * Sets the whole membership rather than adding to it.
   *
   * The same reasoning as reordering a section's units: sending the list the
   * group holds afterwards makes "add three and remove one" a single edit
   * instead of four calls that can half-fail.
   */
  async setMembers(input: SetGroupMembersRequest): Promise<Group> {
    const tenantId = this.context.tenantId();

    return this.prisma.transaction(async (tx) => {
      const group = await tx.group.findUnique({
        where: { id: input.groupId },
        select: { id: true },
      });

      if (!group) throw notFound("That group");

      if (input.userIds.length > 0) {
        const found = await tx.user.count({ where: { id: { in: input.userIds } } });

        /*
         * Checked as a set rather than trusted. An id from another
         * organisation simply is not found — row-level security saw to that —
         * and creating the membership row would fail on the foreign key with
         * a message nobody can act on.
         */
        if (found !== new Set(input.userIds).size) {
          throw notFound("One of those people");
        }
      }

      await tx.groupMember.deleteMany({ where: { groupId: input.groupId } });

      if (input.userIds.length > 0) {
        await tx.groupMember.createMany({
          data: [...new Set(input.userIds)].map((userId) => ({
            groupId: input.groupId,
            userId,
            tenantId,
          })),
          skipDuplicates: true,
        });
      }

      /*
       * Auto-enrolment is deliberately not applied here.
       *
       * A group's auto-enrol list says what somebody joining is enrolled on,
       * and doing it as a side effect of this call would enrol the whole
       * membership again every time the list is edited. The enrolment wizard
       * is the deliberate act; this is bookkeeping.
       */

      return this.load(tx, input.groupId);
    });
  }

  async remove(groupId: string): Promise<void> {
    const deleted = await this.prisma.scoped.group.deleteMany({ where: { id: groupId } });

    // deleteMany rather than delete, so a group from another tenant is "not
    // found" instead of a foreign-key error confirming it exists.
    if (deleted.count === 0) throw notFound("That group");
  }

  private async setAutoEnrol(
    tx: Prisma.TransactionClient,
    groupId: string,
    input: SaveGroupRequest,
  ): Promise<void> {
    const tenantId = this.context.tenantId();

    await tx.groupAutoEnrollCourse.deleteMany({ where: { groupId } });
    await tx.groupAutoEnrollPath.deleteMany({ where: { groupId } });

    if (input.autoEnrollCourseIds.length > 0) {
      await tx.groupAutoEnrollCourse.createMany({
        data: input.autoEnrollCourseIds.map((courseId) => ({
          groupId,
          courseId,
          tenantId,
        })),
        skipDuplicates: true,
      });
    }

    if (input.autoEnrollPathIds.length > 0) {
      await tx.groupAutoEnrollPath.createMany({
        data: input.autoEnrollPathIds.map((pathId) => ({ groupId, pathId, tenantId })),
        skipDuplicates: true,
      });
    }
  }

  private async load(tx: Prisma.TransactionClient, groupId: string): Promise<Group> {
    const row = await tx.group.findUniqueOrThrow({
      where: { id: groupId },
      select: GROUP_SELECT,
    });

    return toGroup(row);
  }
}
