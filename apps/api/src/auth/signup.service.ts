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
import { claimSignupRequest, hashPassword, Prisma } from "@corelearn/database";

import { ApiException, conflict, validationFailed } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { uuidv7 } from "../files/files.service.js";
import { signupConfirmation } from "../mail/messages.js";
import { renderEmail } from "../mail/render.js";
import { MAIL_TRANSPORT, type MailTransport } from "../mail/transport.js";
import { appUrlFor, dateFormatFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  ORGANISATION_DEFAULTS,
} from "../tenancy/organisation-defaults.js";
import { RequestContext } from "../tenancy/request-context.js";
import { AuthService } from "./auth.service.js";

const LINK_VALID_HOURS = 24;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Creating an organisation, by its first administrator.
 *
 * Two steps, because the address is the account: the form records a request
 * and emails a link, and following the link creates the organisation, makes
 * the person its administrator and hands them on to its own subdomain, signed
 * in. An organisation therefore never exists under an address nobody has
 * proved they read. See docs/DECISIONS.md 194.
 *
 * The link is on the front door, not the new subdomain: in production a
 * subdomain gets its certificate only once the API says its organisation
 * exists, and before the link is followed it does not (DECISIONS 227).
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
    private readonly context: RequestContext,
    private readonly auth: AuthService,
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
   * Creates the organisation the link is for, and hands its administrator on
   * to its own address.
   *
   * The session has to be set at that address, which only it can do; so this
   * answers with a handoff, as signing in on the front door does, and the
   * address trades it for one (DECISIONS 212, 227). Wherever the link is
   * opened, then: the token is what proves the email was read.
   */
  async confirm(token: string): Promise<SignupConfirmed> {
    const tenantId = uuidv7();

    const created = await this.prisma
      .createOrganisation(tenantId, async (tx) => {
        const claimed = await claimSignupRequest(tx, sha256(token));
        if (!claimed) throw linkGone();

        const tenant = await tx.tenant.create({
          data: {
            id: tenantId,
            name: claimed.organisationName,
            slug: claimed.slug,
            ...ORGANISATION_DEFAULTS,
          },
          select: { id: true, slug: true, name: true },
        });

        const template = await tx.certificateTemplate.create({
          data: { tenantId, ...DEFAULT_CERTIFICATE_TEMPLATE },
          select: { id: true },
        });

        const user = await tx.user.create({
          data: {
            tenantId,
            email: claimed.email,
            firstName: claimed.firstName,
            lastName: claimed.lastName,
            avatarUrl: null,
            passwordHash: claimed.passwordHash,
            role: "ADMIN",
            status: "ACTIVE",
            department: null,
            location: null,
            hireDate: null,
            reduceMotion: false,
            theme: "system",
            leaderboardOptIn: true,
            notifyCourseAssigned: true,
            notifyDueSoon: true,
            notifyOverdue: true,
            notifySubmissionGraded: true,
            notifyCertificateEarned: true,
            notifyWeeklySummary: true,
            lastActiveAt: new Date(),
          },
          select: { id: true },
        });

        // The person who made it owns it, and new courses award its certificate.
        await tx.tenant.update({
          where: { id: tenantId },
          data: { ownerId: user.id, defaultCertificateTemplateId: template.id },
        });

        return { tenant, userId: user.id };
      })
      .catch((error: unknown) => {
        // The address was free when they asked and taken since. The claim
        // rolled back with the rest, but the link is no use to them now.
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw conflict(
            "Somebody took that address while you were confirming. Sign up again with another.",
          );
        }
        throw error;
      });

    // Made inside the new organisation, like any handoff: its address alone
    // can see it, and trade it.
    const handoff = await this.context.run(
      { tenant: created.tenant, session: null },
      () => this.auth.handOff(created.userId),
    );

    return {
      organisation: {
        slug: created.tenant.slug,
        name: created.tenant.name,
        url: appUrlFor(this.env, created.tenant.slug),
      },
      token: handoff,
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
