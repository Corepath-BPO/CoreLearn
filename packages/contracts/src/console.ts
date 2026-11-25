import { z } from "zod";

import { EmailSchema, IdSchema, IsoDateTimeSchema } from "./primitives";
import { OrganisationSlugSchema } from "./signup";

export { CONSOLE_SUBDOMAIN } from "./signup";

/**
 * The console: where CoreLearn's own staff look after the organisations.
 *
 * It is at `console.<domain>`, belongs to no organisation, and is signed in
 * to with a staff account — a different table, a different cookie and a
 * different list of permissions from anything an organisation's people have.
 * See docs/DECISIONS.md 228.
 */

/**
 * The staff session's cookie. Its own name, so that it can never be read as
 * an organisation's session or the other way about, and so the webapp's proxy
 * knows which of the two a console page should be looking for.
 */
export const STAFF_SESSION_COOKIE = "corelearn.staff";

/**
 * The error code every request to a suspended organisation's address gets.
 * The webapp shows one page for it rather than a screen of failed requests.
 */
export const ORGANISATION_SUSPENDED = "ORGANISATION_SUSPENDED";

/**
 * The three roles that are built in, and CUSTOM: a role staff have made for
 * themselves, which the member of staff's `customRoleId` then names. See
 * docs/DECISIONS.md 259.
 */
export const StaffRoleSchema = z.enum(["SUPER_ADMIN", "MANAGER", "VIEWER", "CUSTOM"]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const BuiltInStaffRoleSchema = StaffRoleSchema.exclude(["CUSTOM"]);
export type BuiltInStaffRole = z.infer<typeof BuiltInStaffRoleSchema>;

export const StaffStatusSchema = z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]);
export type StaffStatus = z.infer<typeof StaffStatusSchema>;

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  SUPER_ADMIN: "Super admin",
  MANAGER: "Manager",
  VIEWER: "Viewer",
  CUSTOM: "Custom role",
};

export const STAFF_ROLE_DESCRIPTION: Record<BuiltInStaffRole, string> = {
  SUPER_ADMIN: "Everything, including who else is on the staff.",
  MANAGER:
    "Approves sign-ups, looks after organisations and the people in them, and sets the website's prices.",
  VIEWER: "Sees organisations, people, sign-ups and prices, and changes nothing.",
};

export const StaffPermissionSchema = z.enum([
  "organisation:view",
  "organisation:create",
  "organisation:suspend",
  "organisation:edit",
  "organisation:limits",
  "organisation:delete",
  "people:view",
  "people:manage",
  "signup:view",
  "signup:review",
  "staff:view",
  "staff:manage",
  "audit:view",
  "audit:export",
  "role:manage",
  "pricing:view",
  "pricing:edit",
]);
export type StaffPermission = z.infer<typeof StaffPermissionSchema>;

/**
 * What each staff role may do, defined once.
 *
 * Here rather than in the API because both sides read it: the API enforces
 * it on every console route, and the console draws only the controls it
 * allows. The API's answer is the one that counts.
 */
const STAFF_PERMISSIONS: Record<BuiltInStaffRole, readonly StaffPermission[]> = {
  SUPER_ADMIN: StaffPermissionSchema.options,
  MANAGER: [
    "organisation:view",
    "organisation:create",
    "organisation:suspend",
    "organisation:edit",
    "organisation:limits",
    "people:view",
    "people:manage",
    "signup:view",
    "signup:review",
    "audit:view",
    "pricing:view",
    "pricing:edit",
  ],
  VIEWER: ["organisation:view", "people:view", "signup:view", "pricing:view"],
};

export function staffPermissionsFor(role: BuiltInStaffRole): StaffPermission[] {
  return [...STAFF_PERMISSIONS[role]];
}

/**
 * The three things no role of staff's own making can grant. Whoever can
 * change roles or the people in them can give themselves anything; and
 * deleting an organisation is the one thing here nobody can take back. All
 * three stay with super admins. See docs/DECISIONS.md 259 and 264.
 */
export const SUPER_ADMIN_ONLY_PERMISSIONS: readonly StaffPermission[] = [
  "staff:manage",
  "role:manage",
  "organisation:delete",
];

export const GrantableStaffPermissionSchema = StaffPermissionSchema.exclude([
  "staff:manage",
  "role:manage",
  "organisation:delete",
]);
export type GrantableStaffPermission = z.infer<typeof GrantableStaffPermissionSchema>;

/**
 * What a member of staff may do: their built-in role's list, or the list of
 * the role made for them — read from the database, and filtered here, so a
 * permission retired from the contract or reserved since cannot linger in a
 * row.
 */
export function resolveStaffPermissions(
  role: StaffRole,
  customPermissions: readonly string[] | null | undefined,
): StaffPermission[] {
  if (role !== "CUSTOM") return staffPermissionsFor(role);
  const grantable: readonly string[] = GrantableStaffPermissionSchema.options;
  return StaffPermissionSchema.options.filter(
    (permission) =>
      grantable.includes(permission) && (customPermissions ?? []).includes(permission),
  );
}

/** Every permission, grouped and worded as the role editor shows it. */
export const STAFF_PERMISSION_GROUPS: readonly {
  label: string;
  permissions: readonly { key: StaffPermission; label: string }[];
}[] = [
  {
    label: "Organisations",
    permissions: [
      { key: "organisation:view", label: "See organisations and their numbers" },
      { key: "organisation:create", label: "Create an organisation" },
      { key: "organisation:suspend", label: "Suspend and reactivate" },
      {
        key: "organisation:edit",
        label: "Edit details, address, tags, notes and administrators",
      },
      { key: "organisation:limits", label: "Set limits and features" },
      { key: "organisation:delete", label: "Delete an organisation for good" },
    ],
  },
  {
    label: "People",
    permissions: [
      { key: "people:view", label: "Find people across organisations" },
      {
        key: "people:manage",
        label: "Deactivate, sign out and send password links",
      },
    ],
  },
  {
    label: "Sign-up requests",
    permissions: [
      { key: "signup:view", label: "See sign-up requests" },
      { key: "signup:review", label: "Approve and reject" },
    ],
  },
  {
    label: "Pricing",
    permissions: [
      { key: "pricing:view", label: "See the website's prices" },
      { key: "pricing:edit", label: "Change the website's prices" },
    ],
  },
  {
    label: "Staff and records",
    permissions: [
      { key: "staff:view", label: "See who is on the staff" },
      { key: "audit:view", label: "See the audit log" },
      { key: "audit:export", label: "Export the audit log" },
      { key: "staff:manage", label: "Invite staff, change roles, reset two-factor" },
      { key: "role:manage", label: "Make and edit roles" },
    ],
  },
];

export const StaffMemberSchema = z.object({
  id: IdSchema,
  email: EmailSchema,
  firstName: z.string(),
  lastName: z.string(),
  role: StaffRoleSchema,
  /** The role's name as a person reads it: "Manager", or the custom role's own. */
  roleName: z.string(),
  customRoleId: IdSchema.nullable(),
  status: StaffStatusSchema,
  /** Whether they have set up two-factor sign-in. */
  twoFactor: z.boolean(),
  lastActiveAt: IsoDateTimeSchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type StaffMember = z.infer<typeof StaffMemberSchema>;

/** What every console screen is built from: who is signed in, and what they may do. */
export const ConsoleSessionSchema = z.object({
  staff: StaffMemberSchema,
  permissions: z.array(StaffPermissionSchema),
});
export type ConsoleSession = z.infer<typeof ConsoleSessionSchema>;

/**
 * How far somebody has got with signing in.
 *
 * A password alone opens nothing: it earns a session that can only take the
 * second step. CODE_REQUIRED asks for the authenticator's code; SETUP_REQUIRED
 * is the first time, when there is no authenticator yet. See DECISIONS 260.
 */
export const ConsoleAuthStateSchema = z.enum([
  "SIGNED_OUT",
  "CODE_REQUIRED",
  "SETUP_REQUIRED",
  "SIGNED_IN",
]);
export type ConsoleAuthState = z.infer<typeof ConsoleAuthStateSchema>;

export const ConsoleAuthStepSchema = z.object({ state: ConsoleAuthStateSchema });
export type ConsoleAuthStep = z.infer<typeof ConsoleAuthStepSchema>;

/** What the authenticator app is given: as a QR code, or typed in. */
export const TwoFactorSetupSchema = z.object({
  /** Base32, in groups of four for reading aloud. */
  secret: z.string(),
  /** The `otpauth://` address the QR code holds. */
  otpauthUri: z.string(),
});
export type TwoFactorSetup = z.infer<typeof TwoFactorSetupSchema>;

/** A 6-digit code from the app, or one of the recovery codes. */
export const TwoFactorCodeRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Enter the 6-digit code from your app")
    .max(20, "That is too long to be a code"),
});
export type TwoFactorCodeRequest = z.infer<typeof TwoFactorCodeRequestSchema>;

/** The recovery codes, shown once. */
export const RecoveryCodesSchema = z.object({ recoveryCodes: z.array(z.string()) });
export type RecoveryCodes = z.infer<typeof RecoveryCodesSchema>;

/** Proving it is still you, before something that changes how you sign in. */
export const ConfirmIdentityRequestSchema = z.object({
  password: z.string().min(1, "Enter your password"),
  code: z.string().trim().min(6, "Enter the 6-digit code from your app").max(20),
});
export type ConfirmIdentityRequest = z.infer<typeof ConfirmIdentityRequestSchema>;

export const ChangeOwnPasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string().min(1, "Type the password again to confirm it"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Those passwords do not match",
    path: ["confirmPassword"],
  });
export type ChangeOwnPasswordRequest = z.infer<typeof ChangeOwnPasswordRequestSchema>;

/** One browser a member of staff is signed in on. */
export const StaffSessionInfoSchema = z.object({
  id: IdSchema,
  /** True for the session the request itself came on. */
  current: z.boolean(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
  lastSeenAt: IsoDateTimeSchema,
});
export type StaffSessionInfo = z.infer<typeof StaffSessionInfoSchema>;

export const ConsoleSignInRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, "Enter your password"),
});
export type ConsoleSignInRequest = z.infer<typeof ConsoleSignInRequestSchema>;

export const ConsoleForgotPasswordRequestSchema = z.object({ email: EmailSchema });
export type ConsoleForgotPasswordRequest = z.infer<
  typeof ConsoleForgotPasswordRequestSchema
>;

/** Who a set-password link is for, shown before they choose one. */
export const StaffTokenPreviewSchema = z.object({
  email: EmailSchema,
  firstName: z.string(),
  lastName: z.string(),
  /** True for an invitation, false for a reset: the page words itself by it. */
  invitation: z.boolean(),
});
export type StaffTokenPreview = z.infer<typeof StaffTokenPreviewSchema>;

export const StaffSetPasswordRequestSchema = z
  .object({
    token: z.string().min(1, "This link is missing its token. Ask for a new one."),
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string().min(1, "Type the password again to confirm it"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Those passwords do not match",
    path: ["confirmPassword"],
  });
export type StaffSetPasswordRequest = z.infer<typeof StaffSetPasswordRequestSchema>;

/** A built-in role, or CUSTOM and which one. Never one without the other. */
const roleChoiceIsWhole = (value: { role?: StaffRole; customRoleId?: string | null }) =>
  value.role === undefined || (value.role === "CUSTOM") === Boolean(value.customRoleId);

export const InviteStaffRequestSchema = z
  .object({
    email: EmailSchema,
    firstName: z.string().trim().min(1, "Enter their first name").max(80),
    lastName: z.string().trim().min(1, "Enter their last name").max(80),
    role: StaffRoleSchema,
    customRoleId: z.string().min(1).nullable().optional(),
  })
  .refine(roleChoiceIsWhole, { message: "Choose a role", path: ["role"] });
export type InviteStaffRequest = z.infer<typeof InviteStaffRequestSchema>;

/** A new member of staff, and whether their invitation email went. */
export const StaffInviteResultSchema = z.object({
  staff: StaffMemberSchema,
  emailed: z.boolean(),
});
export type StaffInviteResult = z.infer<typeof StaffInviteResultSchema>;

export const UpdateStaffRequestSchema = z
  .object({
    role: StaffRoleSchema.optional(),
    customRoleId: z.string().min(1).nullable().optional(),
    /** Deactivate, or bring back. Being invited is not something to set. */
    status: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
  })
  .refine(roleChoiceIsWhole, { message: "Choose a role", path: ["role"] })
  .refine((value) => value.role !== undefined || value.status !== undefined, {
    message: "Nothing to change.",
  });
export type UpdateStaffRequest = z.infer<typeof UpdateStaffRequestSchema>;

/** One thing a member of staff did, as the record of it reads. */
export const StaffAuditEventSchema = z.object({
  id: IdSchema,
  staffEmail: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  summary: z.string(),
  /** Their role's name when they did it; null for the command line and old entries. */
  staffRole: z.string().nullable(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type StaffAuditEvent = z.infer<typeof StaffAuditEventSchema>;

/** Which part of the console an entry is about; the audit log's "What" filter. */
export const AuditCategorySchema = z.enum([
  "organisations",
  "people",
  "signups",
  "pricing",
  "staff",
  "security",
]);
export type AuditCategory = z.infer<typeof AuditCategorySchema>;

export const AUDIT_CATEGORY_LABEL: Record<AuditCategory, string> = {
  organisations: "Organisations",
  people: "People",
  signups: "Sign-up requests",
  pricing: "Pricing",
  staff: "Staff and roles",
  security: "Sign-ins and security",
};

/** The action prefixes each category covers. An action is `prefix.verb`. */
export const AUDIT_CATEGORY_PREFIXES: Record<AuditCategory, readonly string[]> = {
  organisations: ["organisation."],
  people: ["person."],
  signups: ["signup."],
  pricing: ["pricing."],
  staff: ["staff.", "role."],
  security: ["auth.", "security.", "audit."],
};

export const AuditPeriodSchema = z.enum(["today", "7d", "30d", "12m", "all"]);
export type AuditPeriod = z.infer<typeof AuditPeriodSchema>;

export const AUDIT_PERIOD_LABEL: Record<AuditPeriod, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "12m": "Last 12 months",
  all: "All time",
};

export const PageSizeSchema = z.coerce
  .number()
  .int()
  .refine((value) => [25, 50, 100].includes(value), "Choose 25, 50 or 100 rows")
  .default(25);

const PageNumberSchema = z.coerce.number().int().min(1).default(1);

export const SortDirectionSchema = z.enum(["asc", "desc"]);
export type SortDirection = z.infer<typeof SortDirectionSchema>;

export const AuditListParamsSchema = z.object({
  search: z.string().trim().max(120).optional(),
  staffId: z.string().min(1).optional(),
  category: AuditCategorySchema.optional(),
  period: AuditPeriodSchema.default("30d"),
  dir: SortDirectionSchema.default("desc"),
  page: PageNumberSchema,
  pageSize: PageSizeSchema,
});
export type AuditListParams = z.infer<typeof AuditListParamsSchema>;
/** The same, as a screen asks for it: everything optional, the defaults the API's. */
export type AuditListQuery = Partial<AuditListParams>;

/** One page of a list, and how many rows there are in all. */
function paged<TItem extends z.ZodTypeAny>(item: TItem) {
  return z.object({
    items: z.array(item),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
  });
}

export const AuditPageSchema = paged(StaffAuditEventSchema);
export type AuditPage = z.infer<typeof AuditPageSchema>;

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

/** A role as the Roles page lists it: the three built in, then staff's own. */
export const ConsoleRoleSchema = z.object({
  /** Null for a built-in role, which is named by `role` alone. */
  id: IdSchema.nullable(),
  role: StaffRoleSchema,
  name: z.string(),
  description: z.string(),
  permissions: z.array(StaffPermissionSchema),
  /** How many members of staff hold it, deactivated ones included. */
  members: z.number().int().nonnegative(),
});
export type ConsoleRole = z.infer<typeof ConsoleRoleSchema>;

export const SaveRoleRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Give the role a name")
    .max(40, "Keep it to 40 characters or fewer"),
  description: z.string().trim().max(160, "Keep it under 160 characters"),
  permissions: z
    .array(GrantableStaffPermissionSchema)
    .min(1, "Choose at least one thing this role may do"),
});
export type SaveRoleRequest = z.infer<typeof SaveRoleRequestSchema>;

// ---------------------------------------------------------------------------
// Security: your own account, and one member of staff's
// ---------------------------------------------------------------------------

export const StaffSecuritySchema = z.object({
  twoFactor: z.object({
    enabledAt: IsoDateTimeSchema.nullable(),
    recoveryCodesLeft: z.number().int().nonnegative(),
  }),
  passwordChangedAt: IsoDateTimeSchema.nullable(),
  sessions: z.array(StaffSessionInfoSchema),
  /** Recent sign-ins and failed attempts: audit entries whose action is `auth.…`. */
  signIns: z.array(StaffAuditEventSchema),
});
export type StaffSecurity = z.infer<typeof StaffSecuritySchema>;

export const StaffDetailSchema = z.object({
  staff: StaffMemberSchema,
  security: StaffSecuritySchema,
  /** What they have done lately, sign-ins aside. */
  activity: z.array(StaffAuditEventSchema),
});
export type StaffDetail = z.infer<typeof StaffDetailSchema>;

// ---------------------------------------------------------------------------
// Organisations
// ---------------------------------------------------------------------------

export const OrganisationStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
export type OrganisationStatus = z.infer<typeof OrganisationStatusSchema>;

const PersonRefSchema = z.object({ name: z.string(), email: EmailSchema });

/**
 * What an organisation can have switched off (docs/DECISIONS.md 263). Each is
 * on unless staff turn it off; off hides it and deletes nothing.
 */
export const OrganisationFeatureSchema = z.enum([
  "certificates",
  "branding",
  "videoUploads",
  "reportsExport",
]);
export type OrganisationFeature = z.infer<typeof OrganisationFeatureSchema>;

export const ORGANISATION_FEATURES: readonly {
  key: OrganisationFeature;
  label: string;
  description: string;
}[] = [
  {
    key: "certificates",
    label: "Certificates",
    description: "Award a certificate when a course is completed.",
  },
  {
    key: "branding",
    label: "Their own branding",
    description: "Logo and colours on their site and emails.",
  },
  {
    key: "videoUploads",
    label: "Video uploads",
    description: "Upload video lessons, counted against storage.",
  },
  {
    key: "reportsExport",
    label: "Reports export",
    description: "Download progress reports as a spreadsheet.",
  },
];

export function organisationFeatureLabel(feature: OrganisationFeature): string {
  return ORGANISATION_FEATURES.find((entry) => entry.key === feature)?.label ?? feature;
}

/** Which features are on, given the ones switched off. */
export function organisationFeatures(
  disabled: readonly string[],
): Record<OrganisationFeature, boolean> {
  return {
    certificates: !disabled.includes("certificates"),
    branding: !disabled.includes("branding"),
    videoUploads: !disabled.includes("videoUploads"),
    reportsExport: !disabled.includes("reportsExport"),
  };
}

/** Where an organisation writes to ask for more than its limits allow. */
export const CORELEARN_SUPPORT_EMAIL = "support@corelearn.academy";

/** The error codes a request refused by a limit, or by a switched-off feature, gets. */
export const LIMIT_REACHED = "LIMIT_REACHED";
export const FEATURE_OFF = "FEATURE_OFF";

export const BYTES_PER_GB = 1024 ** 3;

/** Null is "no limit". */
export const OrganisationLimitsSchema = z.object({
  seatLimit: z.number().int().positive().nullable(),
  storageLimitGb: z.number().int().positive().nullable(),
  publishedCourseLimit: z.number().int().positive().nullable(),
});
export type OrganisationLimits = z.infer<typeof OrganisationLimitsSchema>;

/** What an organisation is using of what it is allowed. */
export const OrganisationUsageSchema = z.object({
  /** Active and invited people: the ones who hold a place. */
  seats: z.number().int().nonnegative(),
  storageBytes: z.number().nonnegative(),
  publishedCourses: z.number().int().nonnegative(),
});
export type OrganisationUsage = z.infer<typeof OrganisationUsageSchema>;

const FeatureSwitchesSchema = z.object({
  certificates: z.boolean(),
  branding: z.boolean(),
  videoUploads: z.boolean(),
  reportsExport: z.boolean(),
});

export const OrganisationTagSchema = z
  .string()
  .trim()
  .min(1, "A tag needs at least one character")
  .max(30, "Keep each tag to 30 characters or fewer");

export const OrganisationNoteSchema = z.object({
  id: IdSchema,
  body: z.string(),
  staffEmail: z.string(),
  createdAt: IsoDateTimeSchema,
});
export type OrganisationNote = z.infer<typeof OrganisationNoteSchema>;

export const ConsoleOrganisationSchema = z.object({
  id: IdSchema,
  name: z.string(),
  slug: z.string(),
  /** Its address, as a link: `https://acme.corelearn.app`. */
  url: z.string(),
  status: OrganisationStatusSchema,
  createdAt: IsoDateTimeSchema,
  owner: PersonRefSchema.nullable(),
  /** People with an account they can sign in to. */
  activeUsers: z.number().int().nonnegative(),
  courses: z.number().int().nonnegative(),
  /** The last time anybody there did anything, or null if nobody has. */
  lastActiveAt: IsoDateTimeSchema.nullable(),
  tags: z.array(z.string()),
});
export type ConsoleOrganisation = z.infer<typeof ConsoleOrganisationSchema>;

export const ConsoleOrganisationDetailSchema = ConsoleOrganisationSchema.extend({
  suspendedAt: IsoDateTimeSchema.nullable(),
  suspendedReason: z.string().nullable(),
  users: z.object({
    active: z.number().int().nonnegative(),
    invited: z.number().int().nonnegative(),
    deactivated: z.number().int().nonnegative(),
  }),
  publishedCourses: z.number().int().nonnegative(),
  enrollments: z.number().int().nonnegative(),
  administrators: z.array(
    PersonRefSchema.extend({
      id: IdSchema,
      status: z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]),
      owner: z.boolean(),
      lastActiveAt: IsoDateTimeSchema.nullable(),
      /** When their account was made: for an invitation, when it was sent. */
      createdAt: IsoDateTimeSchema,
    }),
  ),
  /** How many people hold each role, deactivated ones left out. */
  roles: z.object({
    administrators: z.number().int().nonnegative(),
    instructors: z.number().int().nonnegative(),
    learners: z.number().int().nonnegative(),
  }),
  /** Active people who did something in the last 30 days. */
  activeLast30Days: z.number().int().nonnegative(),
  contactEmail: EmailSchema.nullable(),
  limits: OrganisationLimitsSchema,
  usage: OrganisationUsageSchema,
  features: FeatureSwitchesSchema,
  notes: z.array(OrganisationNoteSchema),
  history: z.array(StaffAuditEventSchema),
});
export type ConsoleOrganisationDetail = z.infer<typeof ConsoleOrganisationDetailSchema>;

export const OrganisationSortSchema = z.enum(["createdAt", "name", "status"]);
export type OrganisationSort = z.infer<typeof OrganisationSortSchema>;

export const ConsoleOrganisationListParamsSchema = z.object({
  search: z.string().optional(),
  status: OrganisationStatusSchema.optional(),
  tag: z.string().trim().min(1).max(30).optional(),
  sort: OrganisationSortSchema.default("createdAt"),
  dir: SortDirectionSchema.default("desc"),
  page: PageNumberSchema,
  pageSize: PageSizeSchema,
});
export type ConsoleOrganisationListParams = z.infer<
  typeof ConsoleOrganisationListParamsSchema
>;
export type ConsoleOrganisationListQuery = Partial<ConsoleOrganisationListParams>;

export const ConsoleOrganisationPageSchema = paged(ConsoleOrganisationSchema);
export type ConsoleOrganisationPage = z.infer<typeof ConsoleOrganisationPageSchema>;

export const SuspendOrganisationRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Say why, for whoever looks at this next")
    .max(500, "Keep it under 500 characters"),
});
export type SuspendOrganisationRequest = z.infer<typeof SuspendOrganisationRequestSchema>;

export const CreateOrganisationRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter the organisation's name")
    .max(80, "Keep it under 80 characters"),
  slug: OrganisationSlugSchema,
  adminEmail: EmailSchema,
});
export type CreateOrganisationRequest = z.infer<typeof CreateOrganisationRequestSchema>;

const ReasonSchema = z
  .string()
  .trim()
  .min(3, "Say why, for whoever looks at this next")
  .max(500, "Keep it under 500 characters");

/** Most things staff do to an organisation or a person ask why, for the record. */
export const ReasonRequestSchema = z.object({ reason: ReasonSchema });
export type ReasonRequest = z.infer<typeof ReasonRequestSchema>;

export const UpdateOrganisationRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter the organisation's name")
    .max(80, "Keep it under 80 characters"),
  /** Null goes back to the owner's address. */
  contactEmail: EmailSchema.nullable(),
});
export type UpdateOrganisationRequest = z.infer<typeof UpdateOrganisationRequestSchema>;

export const SetOrganisationTagsRequestSchema = z.object({
  tags: z.array(OrganisationTagSchema).max(12, "Keep it to 12 tags or fewer"),
});
export type SetOrganisationTagsRequest = z.infer<typeof SetOrganisationTagsRequestSchema>;

export const AddOrganisationNoteRequestSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write the note first")
    .max(2000, "Keep a note under 2,000 characters"),
});
export type AddOrganisationNoteRequest = z.infer<typeof AddOrganisationNoteRequestSchema>;

export const SEAT_LIMIT_MAX = 100_000;
export const STORAGE_LIMIT_MAX_GB = 10_000;
export const COURSE_LIMIT_MAX = 100_000;

const limit = (max: number, message: string) =>
  z.number(message).int(message).min(1, message).max(max, message).nullable();

export const SetOrganisationLimitsRequestSchema = z.object({
  seatLimit: limit(
    SEAT_LIMIT_MAX,
    "Enter a whole number of people, or leave it empty for no limit.",
  ),
  storageLimitGb: limit(
    STORAGE_LIMIT_MAX_GB,
    "Enter a whole number of gigabytes, or leave it empty for no limit.",
  ),
  publishedCourseLimit: limit(
    COURSE_LIMIT_MAX,
    "Enter a whole number of courses, or leave it empty for no limit.",
  ),
  features: FeatureSwitchesSchema,
  reason: ReasonSchema,
});
export type SetOrganisationLimitsRequest = z.infer<
  typeof SetOrganisationLimitsRequestSchema
>;

export const ChangeOrganisationAddressRequestSchema = z.object({
  slug: OrganisationSlugSchema,
  /** Whether its administrators are emailed the new address. */
  notify: z.boolean(),
});
export type ChangeOrganisationAddressRequest = z.infer<
  typeof ChangeOrganisationAddressRequestSchema
>;

/** Whether an address could be an organisation's: free, and allowed. */
export const AddressAvailabilitySchema = z.object({
  available: z.boolean(),
  /** Why not, when it is not. */
  problem: z.string().nullable(),
});
export type AddressAvailability = z.infer<typeof AddressAvailabilitySchema>;

export const ConsoleTransferOwnershipRequestSchema = z.object({
  userId: IdSchema,
  reason: ReasonSchema,
});
export type ConsoleTransferOwnershipRequest = z.infer<
  typeof ConsoleTransferOwnershipRequestSchema
>;

export const InviteAdministratorRequestSchema = z.object({ email: EmailSchema });
export type InviteAdministratorRequest = z.infer<typeof InviteAdministratorRequestSchema>;

/**
 * Deleting an organisation for good: why, its address typed out, and a code
 * from the authenticator app. See docs/DECISIONS.md 264.
 */
export const ConsoleDeleteOrganisationRequestSchema = z.object({
  reason: ReasonSchema,
  confirm: z.string().trim().min(1, "Type the organisation's address to confirm"),
  code: z.string().trim().min(6, "Enter the 6-digit code from your app").max(20),
});
export type ConsoleDeleteOrganisationRequest = z.infer<
  typeof ConsoleDeleteOrganisationRequestSchema
>;

// ---------------------------------------------------------------------------
// People, across organisations
// ---------------------------------------------------------------------------

export const PersonRoleSchema = z.enum(["LEARNER", "INSTRUCTOR", "ADMIN", "SUPER_ADMIN"]);
export type PersonRole = z.infer<typeof PersonRoleSchema>;

/** Staff see two kinds of administrator as one: the difference is the organisation's own. */
export const PERSON_ROLE_LABEL: Record<PersonRole, string> = {
  LEARNER: "Learner",
  INSTRUCTOR: "Instructor",
  ADMIN: "Administrator",
  SUPER_ADMIN: "Administrator",
};

export const PersonStatusSchema = z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]);
export type PersonStatus = z.infer<typeof PersonStatusSchema>;

export const PERSON_STATUS_LABEL: Record<PersonStatus, string> = {
  ACTIVE: "Active",
  INVITED: "Invited",
  DEACTIVATED: "Deactivated",
};

export const ConsolePersonSchema = z.object({
  id: IdSchema,
  /** Their name, or their address while they have not accepted an invitation. */
  name: z.string(),
  email: EmailSchema,
  role: PersonRoleSchema,
  status: PersonStatusSchema,
  /** True for the one person who owns their organisation. */
  owner: z.boolean(),
  lastActiveAt: IsoDateTimeSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  organisation: z.object({
    id: IdSchema,
    name: z.string(),
    slug: z.string(),
    status: OrganisationStatusSchema,
  }),
});
export type ConsolePerson = z.infer<typeof ConsolePersonSchema>;

export const ConsolePersonDetailSchema = ConsolePersonSchema.extend({
  /** How many browsers they are signed in on now. */
  sessions: z.number().int().nonnegative(),
  /** What staff have done to this account. */
  history: z.array(StaffAuditEventSchema),
});
export type ConsolePersonDetail = z.infer<typeof ConsolePersonDetailSchema>;

export const PersonSortSchema = z.enum(["name", "email", "lastActiveAt", "createdAt"]);
export type PersonSort = z.infer<typeof PersonSortSchema>;

/** The Role filter: administrators of both kinds are one choice. */
export const PersonRoleFilterSchema = z.enum(["LEARNER", "INSTRUCTOR", "ADMIN"]);
export type PersonRoleFilter = z.infer<typeof PersonRoleFilterSchema>;

export const ConsolePeopleListParamsSchema = z.object({
  search: z.string().trim().max(120).optional(),
  organisationId: z.string().min(1).optional(),
  role: PersonRoleFilterSchema.optional(),
  status: PersonStatusSchema.optional(),
  sort: PersonSortSchema.default("name"),
  dir: SortDirectionSchema.default("asc"),
  page: PageNumberSchema,
  pageSize: PageSizeSchema,
});
export type ConsolePeopleListParams = z.infer<typeof ConsolePeopleListParamsSchema>;
export type ConsolePeopleListQuery = Partial<ConsolePeopleListParams>;

export const ConsolePeoplePageSchema = paged(ConsolePersonSchema).extend({
  /** Everybody with an account anywhere, whatever the filters say. */
  everybody: z.number().int().nonnegative(),
});
export type ConsolePeoplePage = z.infer<typeof ConsolePeoplePageSchema>;

/** Whether an email went. Staff are told at once when one did not. */
export const EmailedSchema = z.object({ emailed: z.boolean() });
export type Emailed = z.infer<typeof EmailedSchema>;

// ---------------------------------------------------------------------------
// Sign-up requests
// ---------------------------------------------------------------------------

/**
 * Where a request for a new organisation has got to.
 *
 * UNCONFIRMED and EXPIRED are the ones nobody has proved an email address
 * for; PENDING is confirmed and waiting for staff; the last two are decided.
 */
export const SignupStateSchema = z.enum([
  "UNCONFIRMED",
  "EXPIRED",
  "PENDING",
  "APPROVED",
  "REJECTED",
]);
export type SignupState = z.infer<typeof SignupStateSchema>;

export const SIGNUP_STATE_LABEL: Record<SignupState, string> = {
  UNCONFIRMED: "Email not confirmed",
  EXPIRED: "Link expired",
  PENDING: "Waiting for review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const ConsoleSignupSchema = z.object({
  id: IdSchema,
  email: EmailSchema,
  firstName: z.string(),
  lastName: z.string(),
  organisationName: z.string(),
  slug: z.string(),
  /** The address asked for, as it would be reached: `acme.corelearn.app`. */
  address: z.string(),
  state: SignupStateSchema,
  createdAt: IsoDateTimeSchema,
  confirmedAt: IsoDateTimeSchema.nullable(),
  decidedAt: IsoDateTimeSchema.nullable(),
  decidedBy: z.string().nullable(),
  decisionNote: z.string().nullable(),
  /** The organisation an approval made, while it still exists. */
  organisationId: IdSchema.nullable(),
  /** False when another organisation has taken the address since it was asked for. */
  slugAvailable: z.boolean(),
});
export type ConsoleSignup = z.infer<typeof ConsoleSignupSchema>;

/** A decision, and whether the person who asked was told by email. */
export const SignupDecisionResultSchema = z.object({
  signup: ConsoleSignupSchema,
  emailed: z.boolean(),
});
export type SignupDecisionResult = z.infer<typeof SignupDecisionResultSchema>;

export const ConsoleSignupListParamsSchema = z.object({
  state: SignupStateSchema.optional(),
});
export type ConsoleSignupListParams = z.infer<typeof ConsoleSignupListParamsSchema>;

export const RejectSignupRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, "Say why, for whoever looks at this next")
    .max(500, "Keep it under 500 characters"),
});
export type RejectSignupRequest = z.infer<typeof RejectSignupRequestSchema>;

// ---------------------------------------------------------------------------
// The overview
// ---------------------------------------------------------------------------

export const ConsoleOverviewSchema = z.object({
  organisations: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    newLast30Days: z.number().int().nonnegative(),
  }),
  users: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
  }),
  courses: z.object({
    total: z.number().int().nonnegative(),
    published: z.number().int().nonnegative(),
  }),
  enrollments: z.number().int().nonnegative(),
  signups: z.object({
    pending: z.number().int().nonnegative(),
    unconfirmed: z.number().int().nonnegative(),
  }),
  recentOrganisations: z.array(ConsoleOrganisationSchema),
});
export type ConsoleOverview = z.infer<typeof ConsoleOverviewSchema>;

// ---------------------------------------------------------------------------
// The website's prices
// ---------------------------------------------------------------------------

/**
 * What the marketing website quotes: the Team plan's price per person per
 * month, and how many people are free. Staff set it in the console; the site
 * reads it from the public pricing route. It is what the site says, not what
 * anybody is charged. Money is whole US cents, never a float. See
 * docs/DECISIONS.md 258.
 */
export const TEAM_PRICE_MAX_CENTS = 99_999;
export const FREE_UP_TO_MAX = 1000;

const TEAM_PRICE_MESSAGE = "Enter a price from $0.01 to $999.99, like 4 or 4.50.";
const FREE_UP_TO_MESSAGE = "Enter a whole number of people, from 1 to 1,000.";

export const WebsitePricingSchema = z.object({
  teamPriceCents: z.number().int().min(1).max(TEAM_PRICE_MAX_CENTS),
  freeUpTo: z.number().int().min(1).max(FREE_UP_TO_MAX),
  updatedAt: IsoDateTimeSchema,
});
export type WebsitePricing = z.infer<typeof WebsitePricingSchema>;

export const UpdateWebsitePricingRequestSchema = z.object({
  teamPriceCents: z
    .number(TEAM_PRICE_MESSAGE)
    .int(TEAM_PRICE_MESSAGE)
    .min(1, TEAM_PRICE_MESSAGE)
    .max(TEAM_PRICE_MAX_CENTS, TEAM_PRICE_MESSAGE),
  freeUpTo: z
    .number(FREE_UP_TO_MESSAGE)
    .int(FREE_UP_TO_MESSAGE)
    .min(1, FREE_UP_TO_MESSAGE)
    .max(FREE_UP_TO_MAX, FREE_UP_TO_MESSAGE),
});
export type UpdateWebsitePricingRequest = z.infer<
  typeof UpdateWebsitePricingRequestSchema
>;

/** The console's Pricing screen: the prices, and the last changes to them. */
export const ConsolePricingSchema = z.object({
  pricing: WebsitePricingSchema,
  history: z.array(StaffAuditEventSchema),
});
export type ConsolePricing = z.infer<typeof ConsolePricingSchema>;

/**
 * What somebody typed as a price, in cents: "4", "4.5", "4.50" and "$4.50"
 * all read; anything else, including more than two decimals, is null.
 */
export function centsFromDollars(text: string): number | null {
  const match = /^\$?\s*(\d{1,3})(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Cents as a price is written: 400 is "$4", 450 is "$4.50", 120000 is "$1,200". */
export function formatDollars(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Cents as the price field shows them: 400 is "4", 450 is "4.50". */
export function dollarsFieldValue(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** "1 person", "10 people", "1,000 people". */
export function peopleCount(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "person" : "people"}`;
}

export function hasStaffPermission(
  session: Pick<ConsoleSession, "permissions"> | null | undefined,
  permission: StaffPermission,
): boolean {
  return session?.permissions.includes(permission) ?? false;
}
