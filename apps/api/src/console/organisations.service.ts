import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  ConsoleOrganisationDetailSchema,
  ConsoleOrganisationPageSchema,
  ConsoleOrganisationSchema,
  ConsoleOverviewSchema,
  organisationFeatures,
  slugProblem,
  type ConsoleOrganisation,
  type ConsoleOrganisationDetail,
  type ConsoleOrganisationListParams,
  type ConsoleOrganisationPage,
  type ConsoleOverview,
  type CreateOrganisationRequest,
} from "@corelearn/contracts";
import { leaveConsoleForTenant, Prisma } from "@corelearn/database";

import { conflict, notFound, validationFailed } from "../common/api-error.js";
import { iso, isoOrNull } from "../common/mappers.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { uuidv7 } from "../files/files.service.js";
import { appUrlFor } from "../notify/links.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  ORGANISATION_DEFAULTS,
} from "../tenancy/organisation-defaults.js";
import { RequestContext } from "../tenancy/request-context.js";
import { csvCell } from "./audit.service.js";
import { AUDIT_SELECT, recordAudit, toAuditEvent } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";

/** More than this is a job for a database export, not a button. */
const EXPORT_LIMIT = 10_000;
const INVITE_VALID_DAYS = 14;
const DAY_MS = 86_400_000;

const TENANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  status: true,
  createdAt: true,
  suspendedAt: true,
  suspendedReason: true,
  tags: true,
  owner: { select: { firstName: true, lastName: true, email: true } },
} as const;

type TenantRow = {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  suspendedAt: Date | null;
  suspendedReason: string | null;
  tags: string[];
  owner: { firstName: string; lastName: string; email: string } | null;
};

/**
 * Every organisation, as CoreLearn's staff see them.
 *
 * All of it runs as the console role, which reads organisations and counts
 * what is in them but cannot open a course, a submission or a password hash:
 * the grants in the platform_console migration are the list. Changing an
 * organisation's status is the only thing it writes there.
 */
@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly notify: NotifyService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(params: ConsoleOrganisationListParams): Promise<ConsoleOrganisationPage> {
    const where = whereFor(params);

    return this.prisma.console(async (tx) => {
      const [rows, total] = await Promise.all([
        tx.tenant.findMany({
          where,
          select: TENANT_SELECT,
          orderBy: orderFor(params),
          skip: (params.page - 1) * params.pageSize,
          take: params.pageSize,
        }),
        tx.tenant.count({ where }),
      ]);

      return ConsoleOrganisationPageSchema.parse({
        items: await this.summarise(tx, rows),
        total,
        page: params.page,
        pageSize: params.pageSize,
      });
    });
  }

  /** Every organisation the filters match, as a CSV file. Taking the copy is recorded. */
  async export(
    params: ConsoleOrganisationListParams,
    actor: StaffContext,
  ): Promise<{ fileName: string; csv: string }> {
    const rows = await this.prisma.console(async (tx) => {
      const found = await tx.tenant.findMany({
        where: whereFor(params),
        select: TENANT_SELECT,
        orderBy: orderFor(params),
        take: EXPORT_LIMIT,
      });
      await recordAudit(tx, actor, {
        action: "organisation.export",
        targetType: "organisation",
        targetId: null,
        summary: `Exported the list of ${String(found.length)} ${found.length === 1 ? "organisation" : "organisations"}`,
      });
      return this.summarise(tx, found);
    });

    const lines = [
      [
        "Organisation",
        "Address",
        "Status",
        "Tags",
        "Owner",
        "Owner email",
        "Active people",
        "Courses",
        "Last active (UTC)",
        "Created (UTC)",
      ],
      ...rows.map((row) => [
        row.name,
        row.url,
        row.status === "ACTIVE" ? "Active" : "Suspended",
        row.tags.join("; "),
        row.owner?.name ?? "",
        row.owner?.email ?? "",
        String(row.activeUsers),
        String(row.courses),
        row.lastActiveAt ?? "",
        row.createdAt,
      ]),
    ];

    return {
      fileName: `corelearn-organisations-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n",
    };
  }

  async detail(id: string): Promise<ConsoleOrganisationDetail> {
    return this.prisma.console(async (tx) => {
      const row = await tx.tenant.findUnique({
        where: { id },
        select: {
          ...TENANT_SELECT,
          ownerId: true,
          contactEmail: true,
          seatLimit: true,
          storageLimitGb: true,
          publishedCourseLimit: true,
          featuresDisabled: true,
        },
      });
      if (!row) throw notFound("That organisation");

      const [summary] = await this.summarise(tx, [row]);
      if (!summary) throw notFound("That organisation");

      const [
        byStatus,
        byRole,
        activeLast30Days,
        stored,
        notes,
        publishedCourses,
        enrollments,
        administrators,
        history,
      ] = await Promise.all([
        tx.user.groupBy({
          by: ["status"],
          where: { tenantId: id },
          _count: { _all: true },
        }),
        tx.user.groupBy({
          by: ["role"],
          where: { tenantId: id, status: { not: "DEACTIVATED" } },
          _count: { _all: true },
        }),
        tx.user.count({
          where: {
            tenantId: id,
            status: "ACTIVE",
            lastActiveAt: { gte: new Date(Date.now() - 30 * DAY_MS) },
          },
        }),
        tx.storedFile.aggregate({
          where: { tenantId: id },
          _sum: { sizeBytes: true },
        }),
        tx.organisationNote.findMany({
          where: { organisationId: id },
          select: { id: true, body: true, staffEmail: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        tx.course.count({ where: { tenantId: id, status: "PUBLISHED" } }),
        tx.enrollment.count({ where: { tenantId: id } }),
        tx.user.findMany({
          where: { tenantId: id, role: { in: ["ADMIN", "SUPER_ADMIN"] } },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            status: true,
            lastActiveAt: true,
            createdAt: true,
          },
          orderBy: [{ status: "asc" }, { firstName: "asc" }],
        }),
        tx.staffAuditEvent.findMany({
          where: { targetType: "organisation", targetId: id },
          select: AUDIT_SELECT,
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
      ]);

      const count = (status: string) =>
        byStatus.find((group) => group.status === status)?._count._all ?? 0;
      const holding = (...roles: string[]) =>
        byRole
          .filter((group) => roles.includes(group.role))
          .reduce((sum, group) => sum + group._count._all, 0);

      return ConsoleOrganisationDetailSchema.parse({
        ...summary,
        suspendedAt: isoOrNull(row.suspendedAt),
        suspendedReason: row.suspendedReason,
        users: {
          active: count("ACTIVE"),
          invited: count("INVITED"),
          deactivated: count("DEACTIVATED"),
        },
        publishedCourses,
        enrollments,
        administrators: administrators.map((person) => ({
          id: person.id,
          name: displayName(person),
          email: person.email,
          status: person.status,
          owner: person.id === row.ownerId,
          lastActiveAt: isoOrNull(person.lastActiveAt),
          createdAt: iso(person.createdAt),
        })),
        roles: {
          administrators: holding("ADMIN", "SUPER_ADMIN"),
          instructors: holding("INSTRUCTOR"),
          learners: holding("LEARNER"),
        },
        activeLast30Days,
        contactEmail: row.contactEmail,
        limits: {
          seatLimit: row.seatLimit,
          storageLimitGb: row.storageLimitGb,
          publishedCourseLimit: row.publishedCourseLimit,
        },
        usage: {
          seats: count("ACTIVE") + count("INVITED"),
          storageBytes: stored._sum.sizeBytes ?? 0,
          publishedCourses,
        },
        features: organisationFeatures(row.featuresDisabled),
        notes: notes.map((note) => ({ ...note, createdAt: iso(note.createdAt) })),
        history: history.map(toAuditEvent),
      });
    });
  }

  /**
   * Switches an organisation off. From the next request its address answers
   * nothing but "suspended", for everybody, and its reminder emails stop;
   * nothing is deleted, and reactivating puts everything back as it was.
   */
  async suspend(
    id: string,
    reason: string,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    await this.prisma.console(async (tx) => {
      const changed = await tx.tenant.updateManyAndReturn({
        where: { id, status: "ACTIVE" },
        data: { status: "SUSPENDED", suspendedAt: new Date(), suspendedReason: reason },
        select: { name: true },
      });
      const tenant = changed[0];
      if (!tenant) throw await this.missingOr(tx, id, "It is already suspended.");

      await recordAudit(tx, actor, {
        action: "organisation.suspend",
        targetType: "organisation",
        targetId: id,
        summary: `Suspended ${tenant.name}: ${reason}`,
      });
    });

    return this.detail(id);
  }

  async reactivate(id: string, actor: StaffContext): Promise<ConsoleOrganisationDetail> {
    await this.prisma.console(async (tx) => {
      const changed = await tx.tenant.updateManyAndReturn({
        where: { id, status: "SUSPENDED" },
        data: { status: "ACTIVE", suspendedAt: null, suspendedReason: null },
        select: { name: true },
      });
      const tenant = changed[0];
      if (!tenant) throw await this.missingOr(tx, id, "It is not suspended.");

      await recordAudit(tx, actor, {
        action: "organisation.reactivate",
        targetType: "organisation",
        targetId: id,
        summary: `Reactivated ${tenant.name}`,
      });
    });

    return this.detail(id);
  }

  /**
   * Makes an organisation for somebody, and invites its first administrator.
   *
   * What `org:create` does from the command line: the organisation, its
   * default certificate, and a person with no password yet who owns it and
   * is sent the ordinary invitation. They choose their name and password by
   * following it.
   */
  async create(
    input: CreateOrganisationRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    const problem = slugProblem(input.slug) ?? (await this.taken(input.slug));
    if (problem !== null) throw validationFailed({ slug: [problem] });

    const tenantId = uuidv7();
    const email = input.adminEmail.toLowerCase();
    const tenant = { id: tenantId, slug: input.slug, name: input.name };

    await this.prisma
      .console(
        async (tx) => {
          await recordAudit(tx, actor, {
            action: "organisation.create",
            targetType: "organisation",
            targetId: tenantId,
            summary: `Created ${input.name} at ${input.slug}, inviting ${email}`,
          });

          // From here on as the application role, inside the new organisation.
          await leaveConsoleForTenant(tx, tenantId);

          await createOrganisationRows(tx, tenant);

          const user = await tx.user.create({
            data: {
              ...NEW_ADMINISTRATOR,
              tenantId,
              email,
              // Nameless until they accept, which is where they type it.
              firstName: "",
              lastName: "",
              passwordHash: null,
              status: "INVITED",
              lastActiveAt: null,
            },
            select: { id: true },
          });

          const invite = await tx.invite.create({
            data: {
              tenantId,
              email,
              role: "ADMIN",
              invitedById: user.id,
              // Replaced by the token the email carries, when it is sent.
              tokenHash: createHash("sha256")
                .update(randomBytes(32).toString("base64url"))
                .digest("hex"),
              expiresAt: new Date(Date.now() + INVITE_VALID_DAYS * DAY_MS),
            },
            select: { id: true },
          });

          await tx.tenant.update({ where: { id: tenantId }, data: { ownerId: user.id } });

          // The outbox reads the organisation from the request context, and
          // this request has none of its own.
          await this.context.run({ tenant, session: null }, () =>
            this.notify.invitation(tx, { id: invite.id, userId: user.id }),
          );
        },
        { timeoutMs: 30_000 },
      )
      .catch((error: unknown) => {
        throw addressTaken(error) ?? error;
      });

    return this.detail(tenantId);
  }

  async overview(): Promise<ConsoleOverview> {
    return this.prisma.console(async (tx) => {
      const now = Date.now();
      const [
        byStatus,
        newLast30Days,
        users,
        activeUsers,
        courses,
        publishedCourses,
        enrollments,
        pending,
        unconfirmed,
        recent,
      ] = await Promise.all([
        tx.tenant.groupBy({ by: ["status"], _count: { _all: true } }),
        tx.tenant.count({ where: { createdAt: { gte: new Date(now - 30 * DAY_MS) } } }),
        tx.user.count(),
        tx.user.count({ where: { status: "ACTIVE" } }),
        tx.course.count(),
        tx.course.count({ where: { status: "PUBLISHED" } }),
        tx.enrollment.count(),
        tx.signupRequest.count({
          where: { decision: null, confirmedAt: { not: null } },
        }),
        tx.signupRequest.count({
          where: { confirmedAt: null, expiresAt: { gt: new Date(now) } },
        }),
        tx.tenant.findMany({
          select: TENANT_SELECT,
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
      ]);

      const count = (status: string) =>
        byStatus.find((group) => group.status === status)?._count._all ?? 0;
      const active = count("ACTIVE");
      const suspended = count("SUSPENDED");

      return ConsoleOverviewSchema.parse({
        organisations: {
          total: active + suspended,
          active,
          suspended,
          newLast30Days,
        },
        users: { total: users, active: activeUsers },
        courses: { total: courses, published: publishedCourses },
        enrollments,
        signups: { pending, unconfirmed },
        recentOrganisations: await this.summarise(tx, recent),
      });
    });
  }

  /** The list rows for these organisations, with their counts: two grouped queries, not two per row. */
  private async summarise(
    tx: Prisma.TransactionClient,
    rows: readonly TenantRow[],
  ): Promise<ConsoleOrganisation[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);

    const [people, courses] = await Promise.all([
      tx.user.groupBy({
        by: ["tenantId"],
        where: { tenantId: { in: ids }, status: "ACTIVE" },
        _count: { _all: true },
        _max: { lastActiveAt: true },
      }),
      tx.course.groupBy({
        by: ["tenantId"],
        where: { tenantId: { in: ids } },
        _count: { _all: true },
      }),
    ]);

    const peopleBy = new Map(people.map((group) => [group.tenantId, group]));
    const coursesBy = new Map(
      courses.map((group) => [group.tenantId, group._count._all]),
    );

    return rows.map((row) =>
      ConsoleOrganisationSchema.parse({
        id: row.id,
        name: row.name,
        slug: row.slug,
        url: appUrlFor(this.env, row.slug),
        status: row.status,
        createdAt: iso(row.createdAt),
        owner: row.owner
          ? { name: displayName(row.owner), email: row.owner.email }
          : null,
        tags: row.tags,
        activeUsers: peopleBy.get(row.id)?._count._all ?? 0,
        courses: coursesBy.get(row.id) ?? 0,
        lastActiveAt: isoOrNull(peopleBy.get(row.id)?._max.lastActiveAt ?? null),
      }),
    );
  }

  /** Every tag in use, for the list's filter. */
  async tags(): Promise<string[]> {
    return this.prisma.console(async (tx) => {
      const rows = await tx.tenant.findMany({
        where: { tags: { isEmpty: false } },
        select: { tags: true },
      });
      return [...new Set(rows.flatMap((row) => row.tags))].sort((a, b) =>
        a.localeCompare(b, "en", { sensitivity: "base" }),
      );
    });
  }

  private async missingOr(
    tx: Prisma.TransactionClient,
    id: string,
    otherwise: string,
  ): Promise<Error> {
    const exists = await tx.tenant.findUnique({ where: { id }, select: { id: true } });
    return exists ? conflict(otherwise) : notFound("That organisation");
  }

  private async taken(slug: string): Promise<string | null> {
    const existing = await this.prisma.resolveTenant(slug);
    return existing ? "That address is taken. Try another." : null;
  }
}

function whereFor(params: ConsoleOrganisationListParams): Prisma.TenantWhereInput {
  const search = params.search?.trim() ?? "";
  return {
    ...(params.status ? { status: params.status } : {}),
    ...(params.tag ? { tags: { has: params.tag } } : {}),
    ...(search.length > 0
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { slug: { contains: search.toLowerCase() } },
          ],
        }
      : {}),
  };
}

/** By the chosen column, then by id so that pages never share or skip a row. */
function orderFor(
  params: ConsoleOrganisationListParams,
): Prisma.TenantOrderByWithRelationInput[] {
  return [{ [params.sort]: params.dir }, { id: "asc" }];
}

/** Somebody invited and not yet named reads as their address. */
export function displayName(person: {
  firstName: string;
  lastName: string;
  email: string;
}) {
  const name = `${person.firstName} ${person.lastName}`.trim();
  return name.length > 0 ? name : person.email;
}

/** The slug's unique index refusing: somebody took the address in the meantime. */
export function addressTaken(error: unknown): Error | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return validationFailed({
      slug: ["Another organisation has taken that address. Choose another."],
    });
  }
  return null;
}

/** What every first administrator starts with, however their organisation was made. */
export const NEW_ADMINISTRATOR = {
  avatarUrl: null,
  role: "ADMIN",
  department: null,
  location: null,
  hireDate: null,
  reduceMotion: false,
  theme: "system",
  leaderboardOptIn: true,
  notifyCourseAssigned: true,
  notifyDueSoon: true,
  notifyOverdue: true,
  notifySubmissionGraded: true,
  notifyCertificateEarned: true,
  notifyWeeklySummary: true,
} as const;

/**
 * The organisation and the certificate its courses award by default.
 *
 * Runs as the application role with `app.tenant_id` already set to the new
 * organisation's id — the one arrangement under which that role may insert a
 * tenants row at all.
 */
export async function createOrganisationRows(
  tx: Prisma.TransactionClient,
  tenant: { id: string; slug: string; name: string },
): Promise<void> {
  await tx.tenant.create({
    data: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      ...ORGANISATION_DEFAULTS,
    },
    select: { id: true },
  });

  const template = await tx.certificateTemplate.create({
    data: { tenantId: tenant.id, ...DEFAULT_CERTIFICATE_TEMPLATE },
    select: { id: true },
  });

  await tx.tenant.update({
    where: { id: tenant.id },
    data: { defaultCertificateTemplateId: template.id },
  });
}
