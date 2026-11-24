import { z } from "zod";

import { EmailSchema, IdSchema } from "./primitives";

/**
 * The settings only an organisation's administrators see.
 *
 * Kept apart from `Tenant`, which anybody at the organisation's address can
 * read — the sign-in page draws itself from it. Which domains it invites from
 * and who it is owned by are the organisation's business. See
 * docs/DECISIONS.md 196.
 */

/** `@Acme.com ` → `acme.com`. */
export function normaliseEmailDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^@+/, "");
}

export const EmailDomainSchema = z
  .string()
  .transform(normaliseEmailDomain)
  .pipe(
    z
      .string()
      .regex(
        /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
        "A domain looks like yourcompany.com",
      ),
  );

/**
 * Whether an address may be invited, given the organisation's domains. An
 * empty list allows anybody; a subdomain counts, so `uk.acme.com` is allowed
 * by `acme.com`.
 */
export function emailDomainAllowed(email: string, domains: readonly string[]): boolean {
  if (domains.length === 0) return true;
  const domain = normaliseEmailDomain(email.slice(email.lastIndexOf("@") + 1));
  return domains.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`));
}

export const OrganisationOwnerSchema = z.object({
  id: IdSchema,
  firstName: z.string(),
  lastName: z.string(),
  email: EmailSchema,
});
export type OrganisationOwner = z.infer<typeof OrganisationOwnerSchema>;

export const OrganisationSettingsSchema = z.object({
  /** Invitations may only go to these. Empty: anybody. */
  allowedEmailDomains: z.array(z.string()),
  /** The name emails come from. Null: the platform's name. */
  emailFromName: z.string().nullable(),
  /** Where replies to its emails go. Null: the help contact, if there is one. */
  replyToEmail: EmailSchema.nullable(),
  /** What a new course awards until somebody chooses otherwise. */
  defaultCertificateTemplateId: IdSchema.nullable(),
  owner: OrganisationOwnerSchema.nullable(),
  /** Whether the person asking is the owner — who alone may hand it over or delete it. */
  viewerIsOwner: z.boolean(),
});
export type OrganisationSettings = z.infer<typeof OrganisationSettingsSchema>;

export const UpdateOrganisationSettingsRequestSchema = z.object({
  allowedEmailDomains: z
    .array(EmailDomainSchema)
    .max(20, "Twenty domains at most")
    .optional(),
  emailFromName: z
    .string()
    .trim()
    .min(1)
    .max(60, "Keep it under 60 characters")
    .nullable()
    .optional(),
  replyToEmail: EmailSchema.nullable().optional(),
  defaultCertificateTemplateId: IdSchema.nullable().optional(),
});
export type UpdateOrganisationSettingsRequest = z.infer<
  typeof UpdateOrganisationSettingsRequestSchema
>;

export const TransferOwnershipRequestSchema = z.object({ userId: IdSchema });
export type TransferOwnershipRequest = z.infer<typeof TransferOwnershipRequestSchema>;

/** Deleting asks for the organisation's address, typed out, as the confirmation. */
export const DeleteOrganisationRequestSchema = z.object({
  confirmation: z.string().min(1, "Type the address to confirm"),
});
export type DeleteOrganisationRequest = z.infer<typeof DeleteOrganisationRequestSchema>;
