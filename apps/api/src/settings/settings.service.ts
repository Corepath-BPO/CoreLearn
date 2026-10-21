import { Injectable } from "@nestjs/common";
import { type Tenant, type UpdateTenantRequest } from "@corelearn/contracts";

import { TENANT_SELECT, toTenant } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  async tenant(): Promise<Tenant> {
    const row = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: this.context.tenantId() },
      select: TENANT_SELECT,
    });

    return toTenant(row);
  }

  /**
   * Every field is optional, and three of them are nullable.
   *
   * That distinction carries the whole meaning: leaving a field out means
   * "unchanged", and sending null means "clear it". An organisation has to be
   * able to take its logo down as well as put one up, and `undefined` cannot
   * express the difference — which is why the contract spells it out.
   */
  async updateTenant(input: UpdateTenantRequest): Promise<Tenant> {
    const updated = await this.prisma.scoped.tenant.update({
      where: { id: this.context.tenantId() },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.brandColor === undefined ? {} : { brandColor: input.brandColor }),
        ...(input.productName === undefined ? {} : { productName: input.productName }),
        ...(input.logoUrl === undefined ? {} : { logoUrl: input.logoUrl }),
        ...(input.markUrl === undefined ? {} : { markUrl: input.markUrl }),
        ...(input.settings === undefined
          ? {}
          : {
              weeklyGoalMinutes: input.settings.weeklyGoalMinutes,
              gamificationEnabled: input.settings.gamificationEnabled,
              leaderboardsEnabled: input.settings.leaderboardsEnabled,
              selfEnrolmentEnabled: input.settings.selfEnrolmentEnabled,
              certificateExpiryRemindersDays:
                input.settings.certificateExpiryRemindersDays,
            }),
      },
      select: TENANT_SELECT,
    });

    return toTenant(updated);
  }
}
