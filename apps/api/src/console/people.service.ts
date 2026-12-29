import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  ConsolePeoplePageSchema,
  ConsolePersonDetailSchema,
  ConsolePersonSchema,
  PERSON_ROLE_LABEL,
  PERSON_STATUS_LABEL,
  type ConsolePeopleListParams,
  type ConsolePeoplePage,
  type ConsolePerson,
  type ConsolePersonDetail,
  toCsv,
} from "@corelearn/contracts";
import { leaveConsoleForTenant, type Prisma } from "@corelearn/database";

import { notAllowed, notFound } from "../common/api-error.js";
import { iso, isoOrNull } from "../common/mappers.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { lockAdministrators } from "../tenancy/administrators.js";
import { assertSeats } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";
import { AUDIT_SELECT, recordAudit, toAuditEvent } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import { displayName } from "./organisations.service.js";

const EXPORT_LIMIT = 10_000;
const HOUR_MS = 3_600_000;

/**
 * The columns the console role may read of a person, and no others: there is
 * no password hash and no preference among its grants (platform_console).
 */
const PERSON_SELECT = {
  id: true,
  tenantId: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  lastActiveAt: true,
  createdAt: true,
} as const;

type PersonRow = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

type Organisation = {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  ownerId: string | null;
};

/**
 * Everybody with an account, in every organisation (docs/DECISIONS.md 265).
 *
 * Staff find a person who has written in, see where they belong, and help
 * them get back in: a password link, signing them out, deactivating them.
 * They never see or set a password, and nothing here opens a course or
 * anybody's work — the console role has no grant to.
 *
 * Reading is done as the console role. Acting on a person is done as the
 * application role inside that person's organisation, under the policies
 * that already govern those rows, after the audit line is written.
 */
@Injectable()
export class PeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly notify: NotifyService,
  ) {}

  async list(params: ConsolePeopleListParams): Promise<ConsolePeoplePage> {
    const where = whereFor(params);

    return this.prisma.console(async (tx) => {
      const [rows, total, everybody] = await Promise.all([
        tx.user.findMany({
          where,
          select: PERSON_SELECT,
          orderBy: orderFor(params),
          skip: (params.page - 1) * params.pageSize,
          take: params.pageSize,
        }),
        tx.user.count({ where }),
        tx.user.count(),
      ]);

      return ConsolePeoplePageSchema.parse({
        items: await this.withOrganisations(tx, rows),
        total,
        everybody,
        page: params.page,
        pageSize: params.pageSize,
      });
    });
  }

  /** Everybody the filters match, as a CSV file. Taking the copy is recorded. */
  async export(
    params: ConsolePeopleListParams,
    actor: StaffContext,
  ): Promise<{ fileName: string; csv: string }> {
    const people = await this.prisma.console(async (tx) => {
      const rows = await tx.user.findMany({
        where: whereFor(params),
        select: PERSON_SELECT,
        orderBy: orderFor(params),
        take: EXPORT_LIMIT,
      });
      await recordAudit(tx, actor, {
        action: "person.export",
        targetType: "person",
        targetId: null,
        summary: `Exported a list of ${String(rows.length)} ${rows.length === 1 ? "person" : "people"}`,
      });
      return this.withOrganisations(tx, rows);
    });

    const lines = [
      [
        "Name",
        "Email",
        "Organisation",
        "Address",
        "Role",
        "Status",
        "Owner",
        "Last active (UTC)",
        "Joined (UTC)",
      ],
      ...people.map((person) => [
        person.name === person.email ? "" : person.name,
        person.email,
        person.organisation.name,
        person.organisation.slug,
        PERSON_ROLE_LABEL[person.role],
        PERSON_STATUS_LABEL[person.status],
        person.owner ? "Yes" : "",
        person.lastActiveAt ?? "",
        person.createdAt,
      ]),
    ];

    return {
      fileName: `corelearn-people-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: toCsv(lines),
    };
  }

  async detail(id: string): Promise<ConsolePersonDetail> {
    return this.prisma.console(async (tx) => {
      const { person } = await this.find(tx, id);
      const [sessions, history] = await Promise.all([
        tx.authSession.count({
          where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } },
        }),
        tx.staffAuditEvent.findMany({
          where: { targetType: "person", targetId: id },
          select: AUDIT_SELECT,
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
      ]);

      return ConsolePersonDetailSchema.parse({
        ...person,
        sessions,
        history: history.map(toAuditEvent),
      });
    });
  }

  /**
   * Emails somebody a link to choose a new password: the one they would get
   * by pressing "Forgot password" themselves. Staff never see the link, and
   * their old password works until they use it.
   */
  async sendPasswordLink(
    id: string,
    reason: string,
    actor: StaffContext,
  ): Promise<ConsolePersonDetail> {
    await this.prisma.console(async (tx) => {
      const { person, organisation } = await this.find(tx, id);
      if (person.status !== "ACTIVE") {
        throw notAllowed(
          person.status === "INVITED"
            ? "They have not accepted their invitation yet, so they have no password to reset."
            : "They are deactivated. Reactivate them first.",
        );
      }
      if (organisation.status === "SUSPENDED") {
        throw notAllowed(
          "Their organisation is suspended, so nobody there can sign in. Reactivate it first.",
        );
      }

      await recordAudit(tx, actor, {
        action: "person.password-link",
        targetType: "person",
        targetId: id,
        summary: `Sent ${person.email} at ${organisation.name} a link to choose a new password. Why: ${reason}`,
      });

      await leaveConsoleForTenant(tx, organisation.id);
      const reset = await tx.passwordResetToken.create({
        data: {
          userId: id,
          tenantId: organisation.id,
          // Replaced by the token the email carries, when it is sent.
          tokenHash: createHash("sha256")
            .update(randomBytes(32).toString("base64url"))
            .digest("hex"),
          expiresAt: new Date(Date.now() + HOUR_MS),
        },
        select: { id: true },
      });
      await this.context.run(
        {
          tenant: {
            id: organisation.id,
            slug: organisation.slug,
            name: organisation.name,
          },
          session: null,
        },
        () => this.notify.passwordReset(tx, { id: reset.id, userId: id }),
      );
    });

    return this.detail(id);
  }

  /** Ends every session they have, on every device. They can sign straight back in. */
  async signOut(
    id: string,
    reason: string,
    actor: StaffContext,
  ): Promise<ConsolePersonDetail> {
    await this.prisma.console(async (tx) => {
      const { person, organisation } = await this.find(tx, id);
      await recordAudit(tx, actor, {
        action: "person.sign-out",
        targetType: "person",
        targetId: id,
        summary: `Signed ${person.email} at ${organisation.name} out everywhere. Why: ${reason}`,
      });

      await leaveConsoleForTenant(tx, organisation.id);
      await revokeSessions(tx, id);
    });

    return this.detail(id);
  }

  /**
   * Ends somebody's access now. An owner cannot be deactivated — the
   * organisation would have nobody answerable for it — so ownership is
   * transferred first, on the organisation's People tab.
   */
  async deactivate(
    id: string,
    reason: string,
    actor: StaffContext,
  ): Promise<ConsolePersonDetail> {
    await this.prisma.console(async (tx) => {
      const { organisation: theirs } = await this.find(tx, id);
      // Read again once nobody else is changing who runs the organisation:
      // they may have been handed it while this waited.
      await lockAdministrators(tx, theirs.id);
      const { person, organisation } = await this.find(tx, id);
      if (person.owner) {
        throw notAllowed(
          "They own their organisation. Transfer ownership first, on the organisation's People tab.",
        );
      }
      if (person.status === "DEACTIVATED") {
        throw notAllowed("They are already deactivated.");
      }

      await recordAudit(tx, actor, {
        action: "person.deactivate",
        targetType: "person",
        targetId: id,
        summary: `Deactivated ${person.email} at ${organisation.name}. Why: ${reason}`,
      });

      await leaveConsoleForTenant(tx, organisation.id);
      await tx.user.update({
        where: { id },
        data: { status: "DEACTIVATED" },
        select: { id: true },
      });
      await revokeSessions(tx, id);
    });

    return this.detail(id);
  }

  /** Brings somebody back, if their organisation has a place for them. */
  async reactivate(
    id: string,
    reason: string,
    actor: StaffContext,
  ): Promise<ConsolePersonDetail> {
    await this.prisma.console(async (tx) => {
      const { person, organisation } = await this.find(tx, id);
      if (person.status !== "DEACTIVATED") {
        throw notAllowed("They are not deactivated.");
      }

      await recordAudit(tx, actor, {
        action: "person.reactivate",
        targetType: "person",
        targetId: id,
        summary: `Reactivated ${person.email} at ${organisation.name}. Why: ${reason}`,
      });

      await leaveConsoleForTenant(tx, organisation.id);
      await assertSeats(tx, organisation.id, 1, false);
      const row = await tx.user.findUniqueOrThrow({
        where: { id },
        select: { passwordHash: true },
      });
      await tx.user.update({
        where: { id },
        // Somebody who never set a password goes back to waiting on their invitation.
        data: { status: row.passwordHash === null ? "INVITED" : "ACTIVE" },
        select: { id: true },
      });
    });

    return this.detail(id);
  }

  private async find(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<{ person: ConsolePerson; organisation: Organisation }> {
    const row = await tx.user.findUnique({ where: { id }, select: PERSON_SELECT });
    if (!row) throw notFound("That person");
    const [person] = await this.withOrganisations(tx, [row]);
    if (!person) throw notFound("That person");
    const organisation = await tx.tenant.findUniqueOrThrow({
      where: { id: row.tenantId },
      select: { id: true, name: true, slug: true, status: true, ownerId: true },
    });
    return { person, organisation };
  }

  /** The rows with their organisations: one query for all of them, not one each. */
  private async withOrganisations(
    tx: Prisma.TransactionClient,
    rows: readonly PersonRow[],
  ): Promise<ConsolePerson[]> {
    if (rows.length === 0) return [];
    const organisations = await tx.tenant.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.tenantId))] } },
      select: { id: true, name: true, slug: true, status: true, ownerId: true },
    });
    const byId = new Map(organisations.map((entry) => [entry.id, entry]));

    return rows.flatMap((row) => {
      const organisation = byId.get(row.tenantId);
      if (!organisation) return [];
      return [
        ConsolePersonSchema.parse({
          id: row.id,
          name: displayName(row),
          email: row.email,
          role: row.role,
          status: row.status,
          owner: organisation.ownerId === row.id,
          lastActiveAt: isoOrNull(row.lastActiveAt),
          createdAt: iso(row.createdAt),
          organisation: {
            id: organisation.id,
            name: organisation.name,
            slug: organisation.slug,
            status: organisation.status,
          },
        }),
      ];
    });
  }
}

async function revokeSessions(tx: Prisma.TransactionClient, userId: string) {
  await tx.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

function whereFor(params: ConsolePeopleListParams): Prisma.UserWhereInput {
  const words = (params.search ?? "").split(/\s+/).filter((word) => word.length > 0);
  return {
    ...(params.organisationId ? { tenantId: params.organisationId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.role
      ? { role: params.role === "ADMIN" ? { in: ["ADMIN", "SUPER_ADMIN"] } : params.role }
      : {}),
    // Every word has to be somewhere in the name or the address: "sam okafor"
    // finds Sam Okafor, and so does "okafor halden.example".
    ...(words.length > 0
      ? {
          AND: words.map((word) => ({
            OR: [
              { firstName: { contains: word, mode: "insensitive" as const } },
              { lastName: { contains: word, mode: "insensitive" as const } },
              { email: { contains: word.toLowerCase() } },
            ],
          })),
        }
      : {}),
  };
}

/** By the chosen column, then by id so that pages never share or skip a row. */
function orderFor(
  params: ConsolePeopleListParams,
): Prisma.UserOrderByWithRelationInput[] {
  const dir = params.dir;
  switch (params.sort) {
    case "name":
      return [{ firstName: dir }, { lastName: dir }, { id: "asc" }];
    case "email":
      return [{ email: dir }, { id: "asc" }];
    case "lastActiveAt":
      return [{ lastActiveAt: { sort: dir, nulls: "last" } }, { id: "asc" }];
    case "createdAt":
      return [{ createdAt: dir }, { id: "asc" }];
  }
}
