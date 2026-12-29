import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  CertificateRowSchema,
  CertificateSchema,
  CertificateVerificationSchema,
  type Certificate,
  type CertificateListParams,
  type CertificateRow,
  type CertificateVerification,
  type Paginated,
  CertificateDesignSchema,
  DEFAULT_CERTIFICATE_DESIGN,
  DEFAULT_CERTIFICATE_FIELDS,
  type CertificateDesign,
  type CertificateTemplateSummary,
  type SaveCertificateTemplateRequest,
} from "@corelearn/contracts";

import { notFound, validationFailed } from "../common/api-error.js";
import { USER_SUMMARY_SELECT, iso, isoOrNull, toUserSummary } from "../common/mappers.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assertFeature } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";
import { expiringCertificate, renewedCertificateIds } from "./live-certificate.js";

const CERTIFICATE_SELECT = {
  id: true,
  tenantId: true,
  userId: true,
  courseId: true,
  pathId: true,
  templateId: true,
  title: true,
  learnerName: true,
  verificationCode: true,
  issuedAt: true,
  expiresAt: true,
  template: { select: { design: true } },
} as const;

type CertificateRowData = {
  id: string;
  tenantId: string;
  userId: string;
  courseId: string | null;
  pathId: string | null;
  templateId: string;
  title: string;
  learnerName: string;
  verificationCode: string;
  issuedAt: Date;
  expiresAt: Date | null;
  template: { design: Prisma.JsonValue };
};

/**
 * A stored design, or the standard one. A design written by an older version
 * that no longer parses falls back too, rather than leaving a certificate
 * nobody can open.
 */
function toDesign(stored: Prisma.JsonValue): CertificateDesign {
  if (stored === null) return DEFAULT_CERTIFICATE_DESIGN;
  const parsed = CertificateDesignSchema.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_CERTIFICATE_DESIGN;
}

function toCertificate(row: CertificateRowData): Certificate {
  return CertificateSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    courseId: row.courseId,
    pathId: row.pathId,
    templateId: row.templateId,
    title: row.title,
    learnerName: row.learnerName,
    verificationCode: row.verificationCode,
    issuedAt: iso(row.issuedAt),
    expiresAt: isoOrNull(row.expiresAt),
    design: toDesign(row.template.design),
  });
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  /** The viewer's own, newest first. Revoked ones are simply gone. */
  async mine(): Promise<Certificate[]> {
    const session = this.context.requireSession();

    const rows = await this.prisma.scoped.certificate.findMany({
      where: { userId: session.userId, revokedAt: null },
      select: CERTIFICATE_SELECT,
      orderBy: { issuedAt: "desc" },
    });

    return rows.map(toCertificate);
  }

  async get(certificateId: string): Promise<Certificate> {
    const session = this.context.requireSession();

    const row = await this.prisma.scoped.certificate.findFirst({
      where: { id: certificateId, revokedAt: null },
      select: { ...CERTIFICATE_SELECT, userId: true },
    });

    if (!row) throw notFound("That certificate");

    /*
     * Somebody else's certificate is not yours to open, even inside the same
     * organisation — unless you administer certificates, which is how the
     * admin list's detail view works.
     */
    const mayViewAnyone = session.permissions.includes("certificate:manage");
    if (row.userId !== session.userId && !mayViewAnyone)
      throw notFound("That certificate");

    return toCertificate(row);
  }

  /**
   * The public check. No session, no organisation — a code off a document.
   *
   * Goes through the SECURITY DEFINER function, which returns five fields and
   * nothing else: no user id, no course id, no tenant id. A verification code
   * cannot become a way to enumerate a customer's learners.
   */
  async verify(code: string): Promise<CertificateVerification> {
    const row = await this.prisma.verifyCertificate(code);

    if (!row) {
      return CertificateVerificationSchema.parse({ result: "NOT_FOUND" });
    }

    const expired = row.expires_at !== null && row.expires_at <= new Date();

    return CertificateVerificationSchema.parse(
      expired
        ? {
            result: "EXPIRED",
            learnerName: row.learner_name,
            title: row.title,
            organizationName: row.organization_name,
            issuedAt: iso(row.issued_at),
            expiresAt: iso(row.expires_at!),
          }
        : {
            result: "VALID",
            learnerName: row.learner_name,
            title: row.title,
            organizationName: row.organization_name,
            issuedAt: iso(row.issued_at),
            expiresAt: isoOrNull(row.expires_at),
          },
    );
  }

  /** Every live certificate the organisation has issued. */
  async list(params: CertificateListParams = {}): Promise<Paginated<CertificateRow>> {
    const page = decodeCursor(params.cursor, params.limit);

    const tenant = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: { certificateExpiryRemindersDays: true },
    });

    const now = new Date();
    const reminderDays = tenant.certificateExpiryRemindersDays;
    const renewed =
      params.state === "expiring"
        ? await this.prisma.transaction((tx) =>
            renewedCertificateIds(tx, now, reminderDays),
          )
        : [];

    const where: Prisma.CertificateWhereInput = {
      revokedAt: null,
      ...(params.courseId ? { courseId: params.courseId } : {}),
      ...stateFilter(params.state, now, reminderDays),
      ...(renewed.length > 0 ? { id: { notIn: renewed } } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { learnerName: { contains: params.search.trim(), mode: "insensitive" } },
              { title: { contains: params.search.trim(), mode: "insensitive" } },
              {
                verificationCode: {
                  contains: params.search.trim(),
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.certificate.findMany({
        where,
        select: {
          ...CERTIFICATE_SELECT,
          user: { select: USER_SUMMARY_SELECT },
          course: { select: { title: true } },
          path: { select: { title: true } },
        },
        orderBy: [{ issuedAt: "desc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.certificate.count({ where }),
    ]);

    const items = rows.map((row) =>
      CertificateRowSchema.parse({
        certificate: toCertificate(row),
        user: toUserSummary(row.user),
        /*
         * A certificate is for a course or for a path, never both — the
         * database enforces that with a check constraint — so exactly one of
         * these is present, and the row's own title is the fallback rather
         * than an empty string the contract would reject.
         */
        courseTitle: row.course?.title ?? row.path?.title ?? row.title,
      }),
    );

    return paginate(items, total, page);
  }

  /**
   * Withdraws one. There is no undo: a revoked certificate stops verifying,
   * which is the whole point of revoking it.
   *
   * Marked rather than deleted. The fact that it was issued and later
   * withdrawn is exactly what somebody asks about later, and a deleted row
   * cannot answer.
   */
  async revoke(certificateId: string): Promise<void> {
    const updated = await this.prisma.scoped.certificate.updateMany({
      where: { id: certificateId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    // Already revoked reads the same as never existed, which is correct: in
    // both cases there is no live certificate with that id.
    if (updated.count === 0) throw notFound("That certificate");
  }

  /** The organisation's templates, for the pickers on courses and paths. */
  async templates(): Promise<CertificateTemplateSummary[]> {
    const rows = await this.prisma.scoped.certificateTemplate.findMany({
      select: TEMPLATE_SUMMARY_SELECT,
      orderBy: { name: "asc" },
    });
    return rows.map(toTemplateSummary);
  }

  /** A new template, with the standard layout; see DEFAULT_CERTIFICATE_FIELDS. */
  async createTemplate(
    input: SaveCertificateTemplateRequest,
  ): Promise<CertificateTemplateSummary> {
    await assertFeature(this.prisma.scoped, this.context.tenantId(), "certificates");
    const row = await this.prisma.scoped.certificateTemplate.create({
      data: {
        tenantId: this.context.tenantId(),
        name: input.name,
        backgroundUrl: null,
        fields: DEFAULT_CERTIFICATE_FIELDS,
        design: input.design ?? DEFAULT_CERTIFICATE_DESIGN,
        expiresAfterDays: input.expiresAfterDays,
      },
      select: TEMPLATE_SUMMARY_SELECT,
    });
    return toTemplateSummary(row);
  }

  /**
   * Renames a template, changes how long its certificates last, or changes how
   * they look. Certificates already issued keep the expiry they were issued
   * with, but take on the new design: it changes how they look, never what
   * they certify.
   */
  async updateTemplate(
    templateId: string,
    input: SaveCertificateTemplateRequest,
  ): Promise<CertificateTemplateSummary> {
    // Switched off, certificates are not issued (course-finish.service.ts), so
    // a template made or changed then would be work nobody can see the result
    // of. Refused the same way as any other feature the plan does not include.
    await assertFeature(this.prisma.scoped, this.context.tenantId(), "certificates");
    const existing = await this.prisma.scoped.certificateTemplate.findUnique({
      where: { id: templateId },
      select: { id: true },
    });
    if (!existing) throw notFound("That certificate template");

    const row = await this.prisma.scoped.certificateTemplate.update({
      where: { id: templateId },
      data: {
        name: input.name,
        expiresAfterDays: input.expiresAfterDays,
        ...(input.design ? { design: input.design } : {}),
      },
      select: TEMPLATE_SUMMARY_SELECT,
    });
    return toTemplateSummary(row);
  }
}

/**
 * "expiring" is within the organisation's reminder window; "expired" has
 * lapsed. A certificate with no expiry is always valid and never expiring.
 * The list leaves out of "expiring" the ones already renewed, as the dashboard's
 * count of them does: it is there to say who still has something to do.
 */
function stateFilter(
  state: CertificateListParams["state"],
  now: Date,
  reminderDays: number,
): Prisma.CertificateWhereInput {
  switch (state) {
    case "valid":
      return { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
    case "expired":
      return { expiresAt: { lte: now } };
    case "expiring":
      return expiringCertificate(now, reminderDays);
    default:
      return {};
  }
}

const TEMPLATE_SUMMARY_SELECT = {
  id: true,
  name: true,
  expiresAfterDays: true,
  design: true,
} as const;

function toTemplateSummary(row: {
  id: string;
  name: string;
  expiresAfterDays: number | null;
  design: Prisma.JsonValue;
}): CertificateTemplateSummary {
  return {
    id: row.id as CertificateTemplateSummary["id"],
    name: row.name,
    expiresAfterDays: row.expiresAfterDays,
    design: toDesign(row.design),
  };
}

/**
 * Checks a template a course or path is about to name belongs to this
 * organisation. The foreign key alone would accept another organisation's
 * template id; inside a tenant transaction its row is simply not there.
 */
export async function assertOwnTemplate(
  tx: Prisma.TransactionClient,
  templateId: string | null | undefined,
): Promise<void> {
  if (templateId === null || templateId === undefined) return;
  const template = await tx.certificateTemplate.findUnique({
    where: { id: templateId },
    select: { id: true },
  });
  if (!template) {
    throw validationFailed({
      certificateTemplateId: ["That certificate template no longer exists."],
    });
  }
}
