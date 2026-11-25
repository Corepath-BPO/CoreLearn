import { Injectable } from "@nestjs/common";
import {
  AUDIT_CATEGORY_PREFIXES,
  AuditPageSchema,
  type AuditListParams,
  type AuditPage,
  type AuditPeriod,
} from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { PrismaService } from "../prisma/prisma.service.js";
import { AUDIT_SELECT, recordAudit, toAuditEvent } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";

const DAY_MS = 86_400_000;

/** More than this is a job for a database export, not a button. */
const EXPORT_LIMIT = 10_000;

const PERIOD_DAYS: Record<Exclude<AuditPeriod, "all" | "today">, number> = {
  "7d": 7,
  "30d": 30,
  "12m": 365,
};

/**
 * The audit log: everything staff have done in the console, and every
 * sign-in, found again.
 *
 * Reading only. Entries are written by whatever did the thing, in its own
 * transaction (`recordAudit`), and the console's database role can add rows
 * to the table and never change or remove one. See docs/DECISIONS.md 261.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: AuditListParams): Promise<AuditPage> {
    const where = whereFor(params);
    return this.prisma.console(async (tx) => {
      const [rows, total] = await Promise.all([
        tx.staffAuditEvent.findMany({
          where,
          select: AUDIT_SELECT,
          orderBy: [{ createdAt: params.dir }, { id: params.dir }],
          skip: (params.page - 1) * params.pageSize,
          take: params.pageSize,
        }),
        tx.staffAuditEvent.count({ where }),
      ]);
      return AuditPageSchema.parse({
        items: rows.map(toAuditEvent),
        total,
        page: params.page,
        pageSize: params.pageSize,
      });
    });
  }

  /**
   * The same entries as a CSV file: every one the filters match, not a page.
   * Taking a copy of the record is itself recorded.
   */
  async export(
    params: AuditListParams,
    actor: StaffContext,
  ): Promise<{ fileName: string; csv: string }> {
    const where = whereFor(params);
    const rows = await this.prisma.console(async (tx) => {
      const found = await tx.staffAuditEvent.findMany({
        where,
        select: AUDIT_SELECT,
        orderBy: [{ createdAt: params.dir }, { id: params.dir }],
        take: EXPORT_LIMIT,
      });
      await recordAudit(tx, actor, {
        action: "audit.export",
        targetType: "audit",
        targetId: null,
        summary: `Exported ${String(found.length)} audit log ${found.length === 1 ? "entry" : "entries"}`,
      });
      return found;
    });

    const lines = [
      ["When (UTC)", "Who", "Role", "What happened", "Action", "About", "From"],
      ...rows.map((row) => [
        row.createdAt.toISOString(),
        row.staffEmail,
        row.staffRole ?? "",
        row.summary,
        row.action,
        row.targetId ? `${row.targetType} ${row.targetId}` : row.targetType,
        row.ip ?? "",
      ]),
    ];

    return {
      fileName: `corelearn-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n",
    };
  }
}

function whereFor(params: AuditListParams): Prisma.StaffAuditEventWhereInput {
  const search = params.search ?? "";
  return {
    ...(params.staffId ? { staffId: params.staffId } : {}),
    ...(params.category
      ? {
          OR: AUDIT_CATEGORY_PREFIXES[params.category].map((prefix) => ({
            action: { startsWith: prefix },
          })),
        }
      : {}),
    ...(params.period === "all" ? {} : { createdAt: { gte: since(params.period) } }),
    ...(search.length > 0
      ? {
          AND: [
            {
              OR: [
                { summary: { contains: search, mode: "insensitive" as const } },
                { staffEmail: { contains: search, mode: "insensitive" as const } },
              ],
            },
          ],
        }
      : {}),
  };
}

function since(period: Exclude<AuditPeriod, "all">): Date {
  if (period === "today") {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    return start;
  }
  return new Date(Date.now() - PERIOD_DAYS[period] * DAY_MS);
}

/**
 * One CSV cell. Quoted when it must be; and a value that a spreadsheet would
 * read as a formula — it starts with `=`, `+`, `-` or `@` — is given a leading
 * apostrophe, because a summary carries text somebody outside typed, such as
 * an organisation's name.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
