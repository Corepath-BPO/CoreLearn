import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  FRONT_DOOR_SUBDOMAIN,
  slugProblem,
  type SignupConfirmed,
  type SignupRequest,
  type SignupStarted,
  type SlugAvailability,
} from "@corelearn/contracts";
import { hashPassword } from "@corelearn/database";

import { ApiException, validationFailed } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { SignupsService } from "../console/signups.service.js";
import { signupConfirmation } from "../mail/messages.js";
import { renderEmail } from "../mail/render.js";
import { MAIL_TRANSPORT, type MailTransport } from "../mail/transport.js";
import { appUrlFor, dateFormatFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";

const LINK_VALID_HOURS = 24;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Asking for an organisation, by the person who will run it.
 *
 * Two steps here and a third elsewhere. The form records a request and emails
 * a link; following the link proves the address is theirs. The request then
 * waits for CoreLearn's staff, who approve it in the console — which is what
 * creates the organisation and makes the person its administrator. An
 * organisation therefore never exists under an address nobody has proved
 * they read, nor before CoreLearn has agreed to it. See docs/DECISIONS.md 194
 * and 230.
 *
 * The link is on the front door, which has a certificate already: the
 * organisation's own address has none until it exists (DECISIONS 227).
 *
 * None of this runs inside an organisation — there is none yet — so these
 * routes are outside the tenant middleware, and the request reaches the
 * database only through the two named methods on PrismaService for it.
 */
@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly review: SignupsService,
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {}

  async availability(slug: string): Promise<SlugAvailability> {
    const problem = slugProblem(slug) ?? (await this.taken(slug));
    return { slug, available: problem === null, reason: problem };
  }

  /**
   * Records the request and sends the confirmation email.
   *
   * Sent now rather than queued: there is no organisation for the outbox to
   * belong to, and somebody waiting on "check your email" is better told
   * straight away that it could not be sent than left watching an inbox.
   */
  async request(input: SignupRequest): Promise<SignupStarted> {
    const problem = slugProblem(input.slug) ?? (await this.taken(input.slug));
    if (problem !== null) throw validationFailed({ slug: [problem] });

    const email = input.email.toLowerCase();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + LINK_VALID_HOURS * 3_600_000);

    await this.prisma.createSignupRequest({
      email,
      firstName: input.firstName,
      lastName: input.lastName,
      organisationName: input.organisationName,
      slug: input.slug,
      passwordHash: await hashPassword(input.password),
      tokenHash: sha256(token),
      expiresAt,
    });

    // The address it will have, named in the email; the link, on the front
    // door, which has a certificate already.
    const address = new URL(appUrlFor(this.env, input.slug)).host;
    const frontDoor = appUrlFor(this.env, FRONT_DOOR_SUBDOMAIN);
    const message = signupConfirmation({
      organisationName: input.organisationName,
      address,
      link: `${frontDoor}/signup/confirm/${token}`,
      expiresAt,
      date: dateFormatFor(this.env.JOBS_TIMEZONE),
    });

    try {
      await this.transport.send({
        to: { address: email, name: `${input.firstName} ${input.lastName}` },
        fromName: "CoreLearn",
        replyTo: null,
        ...renderEmail(
          message,
          {
            productName: "CoreLearn",
            brandColor: ORGANISATION_DEFAULTS.brandColor,
            appUrl: frontDoor,
          },
          input.firstName,
        ),
      });
    } catch (error) {
      this.logger.error(`Sign-up email to ${email} failed: ${String(error)}`);
      throw new ApiException(
        {
          code: "EMAIL_FAILED",
          message:
            "We could not send the confirmation email. Check the address and try again.",
        },
        503,
      );
    }

    return { email };
  }

  /**
   * Marks the email confirmed, and leaves the request for CoreLearn's staff.
   *
   * Nothing is created here any more: an organisation exists once somebody
   * approves the request in the console, and the person is emailed when they
   * do (DECISIONS 230). Wherever the link is opened, the token is what proves
   * the email was read.
   */
  async confirm(token: string): Promise<SignupConfirmed> {
    const confirmed = await this.prisma.confirmSignupRequest(sha256(token));
    if (!confirmed) throw linkGone();

    // Best effort: the request is in the console's queue whether or not
    // anybody was emailed about it, so a failure here is logged and no more.
    await this.review.announce(confirmed).catch((error: unknown) => {
      this.logger.error(`Could not tell staff about a sign-up: ${String(error)}`);
    });

    return {
      email: confirmed.email,
      organisationName: confirmed.organisationName,
      address: new URL(appUrlFor(this.env, confirmed.slug)).host,
    };
  }

  /** Why somebody already having this address means it cannot be had, or null. */
  private async taken(slug: string): Promise<string | null> {
    const existing = await this.prisma.resolveTenant(slug);
    return existing ? "That address is taken. Try another." : null;
  }
}

function linkGone(): ApiException {
  return new ApiException(
    {
      code: "NOT_FOUND",
      message:
        "This link has expired or has already been used. Sign up again to get a new one.",
    },
    404,
  );
}
