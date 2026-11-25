import { Injectable } from "@nestjs/common";
import {
  BuiltInStaffRoleSchema,
  ConsoleRoleSchema,
  STAFF_PERMISSION_GROUPS,
  STAFF_ROLE_DESCRIPTION,
  STAFF_ROLE_LABEL,
  resolveStaffPermissions,
  staffPermissionsFor,
  type ConsoleRole,
  type SaveRoleRequest,
  type StaffPermission,
} from "@corelearn/contracts";
import { Prisma } from "@corelearn/database";

import { notAllowed, notFound, validationFailed } from "../common/api-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { recordAudit } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";

const ROLE_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: true,
  _count: { select: { staff: true } },
} as const;

type RoleRow = Prisma.StaffCustomRoleGetPayload<{ select: typeof ROLE_SELECT }>;

/** Every permission's wording, for saying in the record what a change added and removed. */
const PERMISSION_LABEL = new Map<string, string>(
  STAFF_PERMISSION_GROUPS.flatMap((group) =>
    group.permissions.map((permission) => [permission.key, permission.label] as const),
  ),
);

/**
 * The roles staff can hold: three built in, and any number of their own.
 *
 * A custom role is a name and a list of permissions from the contract's own
 * list — nothing a role can grant is invented here. Two permissions are not
 * on offer to any custom role: managing staff and managing roles, because
 * whoever holds either can give themselves the rest. The contract's schema
 * refuses them before this service is reached. See docs/DECISIONS.md 259.
 */
@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ConsoleRole[]> {
    return this.prisma.console(async (tx) => {
      const [custom, builtInCounts] = await Promise.all([
        tx.staffCustomRole.findMany({ select: ROLE_SELECT, orderBy: { name: "asc" } }),
        tx.staff.groupBy({ by: ["role"], _count: { _all: true } }),
      ]);

      const builtIn = BuiltInStaffRoleSchema.options.map((role) =>
        ConsoleRoleSchema.parse({
          id: null,
          role,
          name: STAFF_ROLE_LABEL[role],
          description: STAFF_ROLE_DESCRIPTION[role],
          permissions: staffPermissionsFor(role),
          members: builtInCounts.find((group) => group.role === role)?._count._all ?? 0,
        }),
      );

      return [...builtIn, ...custom.map(toRole)];
    });
  }

  async create(input: SaveRoleRequest, actor: StaffContext): Promise<ConsoleRole> {
    const row = await this.prisma
      .console(async (tx) => {
        const created = await tx.staffCustomRole.create({
          data: {
            name: input.name,
            description: input.description,
            permissions: input.permissions,
          },
          select: ROLE_SELECT,
        });
        await recordAudit(tx, actor, {
          action: "role.create",
          targetType: "role",
          targetId: created.id,
          summary: `Made the role ${input.name}: ${describe(input.permissions)}`,
        });
        return created;
      })
      .catch(nameTaken);
    return toRole(row);
  }

  /**
   * Renames a role or changes what it allows. Applies at once to everybody
   * who holds it: permissions are read from the role on every request.
   */
  async update(
    id: string,
    input: SaveRoleRequest,
    actor: StaffContext,
  ): Promise<ConsoleRole> {
    const row = await this.prisma
      .console(async (tx) => {
        const before = await tx.staffCustomRole.findUnique({
          where: { id },
          select: { name: true, permissions: true },
        });
        if (!before) throw notFound("That role");

        const updated = await tx.staffCustomRole.update({
          where: { id },
          data: {
            name: input.name,
            description: input.description,
            permissions: input.permissions,
          },
          select: ROLE_SELECT,
        });

        const was = resolveStaffPermissions("CUSTOM", before.permissions);
        const added = input.permissions.filter((permission) => !was.includes(permission));
        const removed = was.filter(
          (permission) => !(input.permissions as StaffPermission[]).includes(permission),
        );
        const changes = [
          before.name !== input.name ? `renamed from ${before.name}` : null,
          added.length > 0 ? `added ${describe(added)}` : null,
          removed.length > 0 ? `removed ${describe(removed)}` : null,
        ].filter((change) => change !== null);

        await recordAudit(tx, actor, {
          action: "role.update",
          targetType: "role",
          targetId: id,
          summary:
            changes.length > 0
              ? `Changed the role ${input.name}: ${changes.join("; ")}`
              : `Changed the description of the role ${input.name}`,
        });
        return updated;
      })
      .catch(nameTaken);
    return toRole(row);
  }

  /** Deletes a role nobody holds. One with people in it has to be emptied first. */
  async remove(id: string, actor: StaffContext): Promise<void> {
    await this.prisma.console(async (tx) => {
      const found = await tx.staffCustomRole.findUnique({
        where: { id },
        select: ROLE_SELECT,
      });
      if (!found) throw notFound("That role");
      if (found._count.staff > 0) {
        throw notAllowed(
          found._count.staff === 1
            ? "One member of staff has this role. Move them to another role first."
            : `${String(found._count.staff)} members of staff have this role. Move them to another role first.`,
        );
      }
      await tx.staffCustomRole.delete({ where: { id } });
      await recordAudit(tx, actor, {
        action: "role.delete",
        targetType: "role",
        targetId: id,
        summary: `Deleted the role ${found.name}`,
      });
    });
  }
}

function toRole(row: RoleRow): ConsoleRole {
  return ConsoleRoleSchema.parse({
    id: row.id,
    role: "CUSTOM",
    name: row.name,
    description: row.description,
    permissions: resolveStaffPermissions("CUSTOM", row.permissions),
    members: row._count.staff,
  });
}

/** "See organisations and their numbers, Approve and reject", lower-cased for mid-sentence. */
function describe(permissions: readonly string[]): string {
  return permissions
    .map((permission) => (PERMISSION_LABEL.get(permission) ?? permission).toLowerCase())
    .join(", ");
}

function nameTaken(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw validationFailed({ name: ["There is already a role with that name."] });
  }
  throw error;
}
