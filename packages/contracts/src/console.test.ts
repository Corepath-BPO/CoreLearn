import { describe, expect, it } from "vitest";

import {
  GrantableStaffPermissionSchema,
  organisationFeatures,
  resolveStaffPermissions,
  SaveRoleRequestSchema,
  SetOrganisationLimitsRequestSchema,
  staffPermissionsFor,
  STAFF_PERMISSION_GROUPS,
  StaffPermissionSchema,
  SUPER_ADMIN_ONLY_PERMISSIONS,
} from "./console";
import { ALL_FEATURES_ON, TenantSchema } from "./org";

/**
 * What the console's roles may do to organisations and the people in them,
 * and what a limit or a feature switch may be. See docs/DECISIONS.md 262–265.
 */

describe("who may manage organisations", () => {
  it("lets a manager edit, limit and help people, and never delete", () => {
    const manager = staffPermissionsFor("MANAGER");
    expect(manager).toEqual(
      expect.arrayContaining([
        "organisation:edit",
        "organisation:limits",
        "people:view",
        "people:manage",
      ]),
    );
    expect(manager).not.toContain("organisation:delete");
  });

  it("lets a viewer find people and change nothing", () => {
    const viewer = staffPermissionsFor("VIEWER");
    expect(viewer).toContain("people:view");
    expect(viewer.filter((permission) => !permission.endsWith(":view"))).toEqual([]);
  });

  it("keeps deleting an organisation out of any role staff make", () => {
    expect(SUPER_ADMIN_ONLY_PERMISSIONS).toContain("organisation:delete");
    expect(GrantableStaffPermissionSchema.safeParse("organisation:delete").success).toBe(
      false,
    );
    expect(
      SaveRoleRequestSchema.safeParse({
        name: "Closer",
        description: "",
        permissions: ["organisation:view", "organisation:delete"],
      }).success,
    ).toBe(false);
    // And one already in a row, from before it was reserved, grants nothing.
    expect(
      resolveStaffPermissions("CUSTOM", ["organisation:view", "organisation:delete"]),
    ).toEqual(["organisation:view"]);
  });

  it("offers every permission in the role editor exactly once", () => {
    const offered = STAFF_PERMISSION_GROUPS.flatMap((group) =>
      group.permissions.map((permission) => permission.key),
    );
    expect([...offered].sort()).toEqual([...StaffPermissionSchema.options].sort());
  });
});

describe("limits and features", () => {
  const request = {
    seatLimit: 60,
    storageLimitGb: null,
    publishedCourseLimit: null,
    features: ALL_FEATURES_ON,
    reason: "Pilot extended",
  };

  it("take a whole number or nothing, and always a reason", () => {
    expect(SetOrganisationLimitsRequestSchema.safeParse(request).success).toBe(true);
    for (const seatLimit of [0, -5, 2.5, Number.NaN]) {
      expect(
        SetOrganisationLimitsRequestSchema.safeParse({ ...request, seatLimit }).success,
      ).toBe(false);
    }
    expect(
      SetOrganisationLimitsRequestSchema.safeParse({ ...request, reason: " " }).success,
    ).toBe(false);
  });

  it("are on unless named as off, whatever else the row says", () => {
    expect(organisationFeatures([])).toEqual(ALL_FEATURES_ON);
    expect(organisationFeatures(["branding", "a-feature-since-retired"])).toEqual({
      ...ALL_FEATURES_ON,
      branding: false,
    });
  });

  it("default to on for an organisation described without them", () => {
    const tenant = TenantSchema.parse({
      id: "0192f3a0-0000-7000-8000-000000000001",
      name: "Northwind",
      slug: "northwind",
      productName: null,
      logoUrl: null,
      markUrl: null,
      brandColor: "#7bc043",
      supportEmail: null,
      timeZone: "UTC",
      settings: {
        weeklyGoalMinutes: 60,
        gamificationEnabled: true,
        leaderboardsEnabled: true,
        selfEnrolmentEnabled: true,
        certificateExpiryRemindersDays: 30,
        dueSoonDays: 3,
        weeklySummaryEnabled: true,
      },
    });
    expect(tenant.features).toEqual(ALL_FEATURES_ON);
  });
});
