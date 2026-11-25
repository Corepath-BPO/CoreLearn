import { z } from "zod";

import { EmailSchema, SlugSchema } from "./primitives";

/**
 * Creating an organisation.
 *
 * Somebody fills in the form, gets an email, and following its link proves
 * the address is theirs. The request then waits for CoreLearn's staff, who
 * approve it in the console; approving creates the organisation with that
 * person as its first administrator, and tells them so by email. Everybody
 * after them is invited. See docs/DECISIONS.md 194, 227 and 230.
 */

/** The front door's subdomain: `app.corelearn.app`, where signing up happens. */
export const FRONT_DOOR_SUBDOMAIN = "app";

/**
 * The console's subdomain: `console.corelearn.app`, where CoreLearn's own
 * staff work. Reserved below, so no organisation can be at it (DECISIONS 228).
 */
export const CONSOLE_SUBDOMAIN = "console";

/**
 * Subdomains that are never an organisation's address, whatever a customer
 * might want. Shared by the API, which refuses them, and the sign-up form,
 * which says so before anybody presses Create.
 */
export const RESERVED_SUBDOMAINS: ReadonlySet<string> = new Set([
  "www",
  "api",
  "app",
  "console",
  "admin",
  "static",
  "assets",
  "cdn",
  "mail",
  "status",
  "docs",
  "support",
  "help",
  "blog",
  "login",
  "auth",
  "dashboard",
  "signup",
  "localhost",
]);

/** The address part of `{slug}.corelearn.app`. */
export const OrganisationSlugSchema = SlugSchema.min(3, "Use at least 3 characters").max(
  40,
  "Keep it to 40 characters or fewer",
);

export const SignupRequestSchema = z
  .object({
    firstName: z.string().trim().min(1, "Enter your first name"),
    lastName: z.string().trim().min(1, "Enter your last name"),
    email: EmailSchema,
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string().min(1, "Type the password again to confirm it"),
    organisationName: z
      .string()
      .trim()
      .min(2, "Enter your organisation's name")
      .max(80, "Keep it under 80 characters"),
    slug: OrganisationSlugSchema,
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Those passwords do not match",
    path: ["confirmPassword"],
  });
export type SignupRequest = z.infer<typeof SignupRequestSchema>;

/** What the form shows once the email has gone. */
export const SignupStartedSchema = z.object({ email: EmailSchema });
export type SignupStarted = z.infer<typeof SignupStartedSchema>;

/** Whether an address can be had, and if not, why — in words for the form. */
export const SlugAvailabilitySchema = z.object({
  slug: z.string(),
  available: z.boolean(),
  reason: z.string().nullable(),
});
export type SlugAvailability = z.infer<typeof SlugAvailabilitySchema>;

export const ConfirmSignupRequestSchema = z.object({
  token: z.string().min(1, "This link is missing its token. Start again."),
});
export type ConfirmSignupRequest = z.infer<typeof ConfirmSignupRequestSchema>;

/**
 * The email is confirmed and the request is waiting for CoreLearn's staff.
 * No organisation exists yet, so there is nowhere to send them on to: the
 * page says what was asked for and that an email will follow.
 */
export const SignupConfirmedSchema = z.object({
  email: EmailSchema,
  organisationName: z.string().min(1),
  /** The address it will have once approved: `acme.corelearn.app`. */
  address: z.string().min(1),
});
export type SignupConfirmed = z.infer<typeof SignupConfirmedSchema>;

/**
 * An address from a name: "Corepath BPO" → "corepath-bpo".
 *
 * Accents are folded rather than dropped, so "Café Rouge" is "cafe-rouge",
 * and anything that is not a letter or a digit becomes one hyphen.
 */
export function suggestSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

/**
 * Why an address cannot be had on its face, before asking whether somebody
 * already has it. Null when it is a well-formed address nobody reserved.
 */
export function slugProblem(slug: string): string | null {
  const parsed = OrganisationSlugSchema.safeParse(slug);
  if (!parsed.success) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
      ? (parsed.error.issues[0]?.message ?? "That address will not work.")
      : "Use lowercase letters, numbers and single hyphens.";
  }
  if (RESERVED_SUBDOMAINS.has(slug)) return "That address is reserved. Try another.";
  return null;
}
