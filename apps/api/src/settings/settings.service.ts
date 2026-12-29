import { Inject, Injectable, Logger } from "@nestjs/common";
import { type Response } from "express";
import {
  OrganisationSettingsSchema,
  type DeleteOrganisationRequest,
  type OrganisationSettings,
  type Tenant,
  type UpdateOrganisationSettingsRequest,
  type UpdateTenantRequest,
} from "@corelearn/contracts";

import { SessionService } from "../auth/session.service.js";
import { assertOwnTemplate } from "../certificates/certificates.service.js";
import { ApiException, forbidden, notAllowed, notFound } from "../common/api-error.js";
import { TENANT_SELECT, toTenant } from "../common/mappers.js";
import { FilesService } from "../files/files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { OBJECT_STORE, type ObjectStore } from "../storage/object-store.js";
import { lockAdministrators } from "../tenancy/administrators.js";
import { featureOff } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly files: FilesService,
    private readonly sessions: SessionService,
    @Inject(OBJECT_STORE) private readonly store: ObjectStore,
  ) {}

  async tenant(): Promise<Tenant> {
    const row = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: TENANT_SELECT,
    });

    return toTenant(row);
  }

  /**
   * Every field is optional, and several are nullable.
   *
   * That distinction carries the whole meaning: leaving a field out means
   * "unchanged", and sending null means "clear it". An organisation has to be
   * able to take its logo down as well as put one up, and `undefined` cannot
   * express the difference — which is why the contract spells it out.
   */
  async updateTenant(input: UpdateTenantRequest): Promise<Tenant> {
    // A logo is readable without signing in, so it has to be an upload made
    // as a logo — not a lesson's PDF given a logo's address.
    await this.files.checkReference(input.logoUrl, "LOGO", "logoUrl");
    await this.files.checkReference(input.markUrl, "MARK", "markUrl");

    /*
     * With branding switched off the logo and colour are not the
     * organisation's to change. A form that sends them back unchanged is
     * fine: what it sends is the CoreLearn look it was given.
     */
    if (
      input.brandColor !== undefined ||
      input.logoUrl !== undefined ||
      input.markUrl !== undefined
    ) {
      const shown = await this.tenant();
      const changed =
        (input.brandColor !== undefined &&
          input.brandColor.toLowerCase() !== shown.brandColor.toLowerCase()) ||
        (input.logoUrl !== undefined && input.logoUrl !== shown.logoUrl) ||
        (input.markUrl !== undefined && input.markUrl !== shown.markUrl);
      if (!shown.features.branding) {
        if (changed) throw featureOff("branding");
        // Unchanged, and what was sent is the mask: leave the stored look alone.
        input = {
          ...input,
          brandColor: undefined,
          logoUrl: undefined,
          markUrl: undefined,
        };
      }
    }

    const updated = await this.prisma.scoped.tenant.update({
      where: { id: this.context.tenantId() },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.brandColor === undefined ? {} : { brandColor: input.brandColor }),
        ...(input.productName === undefined ? {} : { productName: input.productName }),
        ...(input.logoUrl === undefined ? {} : { logoUrl: input.logoUrl }),
        ...(input.markUrl === undefined ? {} : { markUrl: input.markUrl }),
        ...(input.supportEmail === undefined
          ? {}
          : { supportEmail: input.supportEmail?.toLowerCase() ?? null }),
        ...(input.timeZone === undefined ? {} : { timeZone: input.timeZone }),
        ...(input.settings === undefined
          ? {}
          : {
              weeklyGoalMinutes: input.settings.weeklyGoalMinutes,
              gamificationEnabled: input.settings.gamificationEnabled,
              leaderboardsEnabled: input.settings.leaderboardsEnabled,
              selfEnrolmentEnabled: input.settings.selfEnrolmentEnabled,
              certificateExpiryRemindersDays:
                input.settings.certificateExpiryRemindersDays,
              dueSoonDays: input.settings.dueSoonDays,
              weeklySummaryEnabled: input.settings.weeklySummaryEnabled,
            }),
      },
      select: TENANT_SELECT,
    });

    return toTenant(updated);
  }

  /** The settings only administrators see. See OrganisationSettingsSchema. */
  async organisationSettings(): Promise<OrganisationSettings> {
    const session = this.context.requireSession();
    const row = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: ORGANISATION_SELECT,
    });

    return OrganisationSettingsSchema.parse({
      allowedEmailDomains: row.allowedEmailDomains,
      replyToEmail: row.replyToEmail,
      defaultCertificateTemplateId: row.defaultCertificateTemplateId,
      owner: row.owner,
      viewerIsOwner: row.ownerId === session.userId,
    });
  }

  async updateOrganisationSettings(
    input: UpdateOrganisationSettingsRequest,
  ): Promise<OrganisationSettings> {
    await this.prisma.transaction(async (tx) => {
      await assertOwnTemplate(tx, input.defaultCertificateTemplateId);

      await tx.tenant.update({
        where: { id: this.context.tenantId() },
        data: {
          ...(input.allowedEmailDomains === undefined
            ? {}
            : { allowedEmailDomains: [...new Set(input.allowedEmailDomains)].sort() }),
          ...(input.replyToEmail === undefined
            ? {}
            : { replyToEmail: input.replyToEmail?.toLowerCase() ?? null }),
          ...(input.defaultCertificateTemplateId === undefined
            ? {}
            : { defaultCertificateTemplateId: input.defaultCertificateTemplateId }),
        },
      });
    });

    return this.organisationSettings();
  }

  /**
   * Hands the organisation to another administrator. Only the owner can, and
   * only to somebody who is an active administrator already — ownership is
   * not a way to promote anybody.
   */
  async transferOwnership(userId: string): Promise<OrganisationSettings> {
    const session = this.context.requireSession();

    await this.prisma.transaction(async (tx) => {
      // Before anything is read, or their role could change under the check.
      await lockAdministrators(tx, session.tenantId);

      const { ownerId } = await tx.tenant.findUniqueOrThrow({
        where: { id: session.tenantId },
        select: { ownerId: true },
      });
      if (ownerId !== session.userId) throw forbidden();
      if (userId === ownerId) throw notAllowed("You already own this organisation.");

      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, status: true },
      });
      if (!target) throw notFound("That person");
      if (target.role !== "ADMIN" || target.status !== "ACTIVE") {
        throw notAllowed(
          "Ownership can only go to an active administrator. Make them an administrator first.",
        );
      }

      await tx.tenant.update({
        where: { id: session.tenantId },
        data: { ownerId: userId },
      });
    });

    return this.organisationSettings();
  }

  /**
   * Everything the organisation holds, as one JSON document — people,
   * groups, courses and their outlines, paths, enrolments, certificates and
   * hand-ins. Password hashes, session tokens and uploaded files' bytes are
   * not in it. Owner only: it is every person's record at once.
   */
  async exportData(): Promise<{ fileName: string; body: string }> {
    await this.requireOwner();
    const db = this.prisma.scoped;

    const [
      tenant,
      users,
      groups,
      courses,
      paths,
      enrollments,
      certificates,
      submissions,
    ] = await Promise.all([
      db.tenant.findUniqueOrThrow({
        where: { id: this.context.tenantId() },
        select: { ...TENANT_SELECT, ...ORGANISATION_SELECT, createdAt: true },
      }),
      db.user.findMany({
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          department: true,
          location: true,
          hireDate: true,
          createdAt: true,
          lastActiveAt: true,
        },
        orderBy: { email: "asc" },
      }),
      db.group.findMany({
        select: {
          name: true,
          description: true,
          members: { select: { user: { select: { email: true } } } },
        },
        orderBy: { name: "asc" },
      }),
      db.course.findMany({
        select: {
          title: true,
          slug: true,
          status: true,
          category: true,
          stage: true,
          level: true,
          visibility: true,
          summary: true,
          sections: {
            orderBy: { order: "asc" },
            select: {
              title: true,
              units: {
                orderBy: { order: "asc" },
                select: { title: true, type: true, estimatedMinutes: true },
              },
            },
          },
        },
        orderBy: { title: "asc" },
      }),
      db.learningPath.findMany({
        select: {
          title: true,
          slug: true,
          courses: {
            orderBy: { order: "asc" },
            select: { course: { select: { slug: true } } },
          },
        },
        orderBy: { title: "asc" },
      }),
      db.enrollment.findMany({
        select: {
          user: { select: { email: true } },
          course: { select: { slug: true } },
          source: true,
          status: true,
          progressPercent: true,
          dueAt: true,
          enrolledAt: true,
          completedAt: true,
        },
      }),
      db.certificate.findMany({
        select: {
          user: { select: { email: true } },
          title: true,
          verificationCode: true,
          issuedAt: true,
          expiresAt: true,
          revokedAt: true,
        },
      }),
      db.submission.findMany({
        select: {
          user: { select: { email: true } },
          assignment: { select: { title: true } },
          status: true,
          grade: true,
          text: true,
          submittedAt: true,
          gradedAt: true,
          files: { select: { fileName: true, sizeBytes: true } },
        },
      }),
    ]);

    const document = {
      exportedAt: new Date().toISOString(),
      organisation: tenant,
      people: users,
      groups: groups.map((group) => ({
        name: group.name,
        description: group.description,
        members: group.members.map((member) => member.user.email),
      })),
      courses,
      paths: paths.map((path) => ({
        title: path.title,
        slug: path.slug,
        courses: path.courses.map((step) => step.course.slug),
      })),
      enrollments: enrollments.map(({ user, course, ...rest }) => ({
        person: user.email,
        course: course.slug,
        ...rest,
      })),
      certificates: certificates.map(({ user, ...rest }) => ({
        person: user.email,
        ...rest,
      })),
      submissions: submissions.map(({ user, assignment, ...rest }) => ({
        person: user.email,
        assignment: assignment.title,
        ...rest,
      })),
    };

    const day = new Date().toISOString().slice(0, 10);
    return {
      fileName: `${tenant.slug}-export-${day}.json`,
      body: JSON.stringify(document, null, 2),
    };
  }

  /**
   * Deletes the organisation and everything in it, for good. Owner only, and
   * only with its address typed out — the confirmation a person cannot give
   * by accident. Uploaded files' bytes are deleted from the bucket after the
   * rows, best effort: a file left behind is cleaner than an organisation
   * half deleted.
   */
  async deleteOrganisation(
    input: DeleteOrganisationRequest,
    response: Response,
  ): Promise<void> {
    await this.requireOwner();
    const tenant = this.context.tenant();

    if (input.confirmation.trim().toLowerCase() !== tenant.slug) {
      throw new ApiException(
        {
          code: "VALIDATION_FAILED",
          message: `Type ${tenant.slug} to confirm.`,
          fieldErrors: { confirmation: [`Type ${tenant.slug} to confirm.`] },
        },
        422,
      );
    }

    const keys = await this.prisma.scoped.storedFile.findMany({ select: { key: true } });

    await this.prisma.transaction(async (tx) => {
      // Past the one RESTRICT key: certificates point at templates.
      await tx.certificate.deleteMany({});
      await tx.tenant.delete({ where: { id: tenant.id } });
    });

    for (const { key } of keys) {
      await this.store.delete(key).catch((error: unknown) => {
        this.logger.warn(`Left ${key} in the bucket: ${String(error)}`);
      });
    }

    this.sessions.clear(response);
    this.logger.log(
      `Deleted organisation ${tenant.slug} (${tenant.id}) at its owner's request`,
    );
  }

  /** The signed-in session, if it is the owner's; a 403 otherwise. */
  private async requireOwner() {
    const session = this.context.requireSession();
    const row = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: { ownerId: true },
    });
    if (row.ownerId !== session.userId) throw forbidden();
    return session;
  }
}

const ORGANISATION_SELECT = {
  allowedEmailDomains: true,
  replyToEmail: true,
  defaultCertificateTemplateId: true,
  ownerId: true,
  owner: { select: { id: true, firstName: true, lastName: true, email: true } },
} as const;
