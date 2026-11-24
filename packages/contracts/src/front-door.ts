import { z } from "zod";

import { LoginRequestSchema } from "./auth";
import { SlugSchema } from "./primitives";

/**
 * Signing in on the bare domain — `corelearn.app` rather than
 * `acme.corelearn.app`.
 *
 * The bare domain belongs to no organisation, so it checks the password at
 * every organisation the address has an account at, and answers with the ones
 * it opens: straight on when there is one, a choice when there are several.
 * Going on means a handoff — a token the organisation's own address trades for
 * a session, because only that address can set its cookie. Somebody whose
 * password opens nothing gets the same answer as a wrong password anywhere
 * else. See docs/DECISIONS.md 212.
 */

export const FrontDoorSignInRequestSchema = LoginRequestSchema.extend({
  /**
   * Which organisation, once the answer has been a choice. The password is
   * checked again rather than remembered, so a choice is only ever an
   * organisation this password opens.
   */
  organisation: SlugSchema.optional(),
});
export type FrontDoorSignInRequest = z.infer<typeof FrontDoorSignInRequestSchema>;

/** An organisation somebody can go on to. */
export const FrontDoorOrganisationSchema = z.object({
  slug: SlugSchema,
  name: z.string().min(1),
  /** Its own address, as an origin: `https://acme.corelearn.app`. */
  url: z.url(),
});
export type FrontDoorOrganisation = z.infer<typeof FrontDoorOrganisationSchema>;

export const FrontDoorSignInSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("continue"),
    organisation: FrontDoorOrganisationSchema,
    /** Traded at the organisation's address for a session: once, within a minute. */
    token: z.string().min(1),
  }),
  z.object({
    kind: z.literal("choose"),
    organisations: z.array(FrontDoorOrganisationSchema).min(2),
  }),
]);
export type FrontDoorSignIn = z.infer<typeof FrontDoorSignInSchema>;

export const RedeemHandoffRequestSchema = z.object({
  token: z.string().min(1, "This sign-in link is missing its token. Sign in again."),
});
export type RedeemHandoffRequest = z.infer<typeof RedeemHandoffRequestSchema>;
