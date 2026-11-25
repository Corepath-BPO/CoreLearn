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

export const StaffRoleSchema = z.enum(["SUPER_ADMIN", "MANAGER", "VIEWER"]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const StaffStatusSchema = z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]);
export type StaffStatus = z.infer<typeof StaffStatusSchema>;

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  SUPER_ADMIN: "Super admin",
  MANAGER: "Manager",
  VIEWER: "Viewer",
};

export const STAFF_ROLE_DESCRIPTION: Record<StaffRole, string> = {
  SUPER_ADMIN: "Everything, including who else is on the staff.",
  MANAGER:
    "Approves sign-ups, creates, suspends and reactivates organisations, and sets the website's prices.",
  VIEWER: "Sees organisations, sign-ups and prices, and changes nothing.",
};

export const StaffPermissionSchema = z.enum([
  "organisation:view",
  "organisation:create",
  "organisation:suspend",
  "signup:view",
  "signup:review",
  "staff:view",
  "staff:manage",
  "audit:view",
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
const STAFF_PERMISSIONS: Record<StaffRole, readonly StaffPermission[]> = {
  SUPER_ADMIN: StaffPermissionSchema.options,
  MANAGER: [
    "organisation:view",
    "organisation:create",
    "organisation:suspend",
    "signup:view",
    "signup:review",
    "audit:view",
    "pricing:view",
    "pricing:edit",
  ],
  VIEWER: ["organisation:view", "signup:view", "pricing:view"],
};

export function staffPermissionsFor(role: StaffRole): StaffPermission[] {
  return [...STAFF_PERMISSIONS[role]];
}

export const StaffMemberSchema = z.object({
  id: IdSchema,
  email: EmailSchema,
  firstName: z.string(),
  lastName: z.string(),
  role: StaffRoleSchema,
  status: StaffStatusSchema,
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

export const InviteStaffRequestSchema = z.object({
  email: EmailSchema,
  firstName: z.string().trim().min(1, "Enter their first name").max(80),
  lastName: z.string().trim().min(1, "Enter their last name").max(80),
  role: StaffRoleSchema,
});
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
    /** Deactivate, or bring back. Being invited is not something to set. */
    status: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
  })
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
  createdAt: IsoDateTimeSchema,
});
export type StaffAuditEvent = z.infer<typeof StaffAuditEventSchema>;

// ---------------------------------------------------------------------------
// Organisations
// ---------------------------------------------------------------------------

export const OrganisationStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
export type OrganisationStatus = z.infer<typeof OrganisationStatusSchema>;

const PersonRefSchema = z.object({ name: z.string(), email: EmailSchema });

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
      status: z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]),
      owner: z.boolean(),
      lastActiveAt: IsoDateTimeSchema.nullable(),
    }),
  ),
  history: z.array(StaffAuditEventSchema),
});
export type ConsoleOrganisationDetail = z.infer<typeof ConsoleOrganisationDetailSchema>;

export const ConsoleOrganisationListParamsSchema = z.object({
  search: z.string().optional(),
  status: OrganisationStatusSchema.optional(),
});
export type ConsoleOrganisationListParams = z.infer<
  typeof ConsoleOrganisationListParamsSchema
>;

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
