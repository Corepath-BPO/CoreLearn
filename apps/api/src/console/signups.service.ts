import { Inject, Injectable } from "@nestjs/common";
import {
  ConsoleSignupSchema,
  resolveStaffPermissions,
  type ConsoleSignup,
  type ConsoleSignupListParams,
  type SignupDecisionResult,
  type SignupState,
} from "@corelearn/contracts";
import { leaveConsoleForTenant, type Prisma } from "@corelearn/database";

import { conflict, notFound } from "../common/api-error.js";
import { iso, isoOrNull } from "../common/mappers.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { uuidv7 } from "../files/files.service.js";
import { signupApproved, signupRejected, signupWaiting } from "../mail/messages.js";
import { appUrlFor } from "../notify/links.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { consoleUrl } from "./console-host.js";
import { ConsoleMailer, recordAudit } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import {
  NEW_ADMINISTRATOR,
  addressTaken,
  createOrganisationRows,
} from "./organisations.service.js";

const LIST_LIMIT = 500;

const SIGNUP_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  organisationName: true,
  slug: true,
  expiresAt: true,
  confirmedAt: true,
  createdAt: true,
  decision: true,
  decidedAt: true,
  decisionNote: true,
  tenantId: true,
  decidedBy: { select: { firstName: true, lastName: true, email: true } },
} as const;

type SignupRow = Prisma.SignupRequestGetPayload<{ select: typeof SIGNUP_SELECT }>;

/**
 * Requests for a new organisation, and deciding them.
 *
 * Somebody signs up and confirms their email; nothing exists yet. A member of
 * staff approves the request here, which creates the organisation with that
 * person as its administrator, or rejects it, which creates nothing. Either
 * way they are told by email. See docs/DECISIONS.md 230.
 */
@Injectable()
export class SignupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: ConsoleMailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(params: ConsoleSignupListParams): Promise<ConsoleSignup[]> {
    return this.prisma.console(async (tx) => {
      const rows = await tx.signupRequest.findMany({
        where: params.state ? whereState(params.state, new Date()) : {},
        select: SIGNUP_SELECT,
        // Waiting ones first, oldest at the top: that is the queue.
        orderBy: [{ decidedAt: { sort: "desc", nulls: "first" } }, { createdAt: "asc" }],
        take: LIST_LIMIT,
      });
      return this.describe(tx, rows);
    });
  }

  /**
   * Approves a request: the organisation, its default certificate, and the
   * person who asked as its administrator and owner, with the password they
   * chose when they signed up.
   *
   * One transaction. The decision is recorded as the console; the
   * organisation is then created as the application role would create it.
   * If the address has been taken since, all of it is undone and the request
   * is still waiting — to be rejected, since its address cannot be changed.
   */
  async approve(id: string, actor: StaffContext): Promise<SignupDecisionResult> {
    const tenantId = uuidv7();
    const now = new Date();

    const request = await this.prisma
      .console(
        async (tx) => {
          const found = await tx.signupRequest.findUnique({
            where: { id },
            select: {
              email: true,
              firstName: true,
              lastName: true,
              organisationName: true,
              slug: true,
              passwordHash: true,
            },
          });
          if (!found) throw notFound("That sign-up request");

          // The guard is in the WHERE, so two people approving at once make
          // one organisation: the second finds nothing left to decide.
          const decided = await tx.signupRequest.updateMany({
            where: { id, decision: null, confirmedAt: { not: null } },
            data: {
              decision: "APPROVED",
              decidedAt: now,
              decidedById: actor.staffId,
              tenantId,
              // Copied to the account below; no use here any more.
              passwordHash: "",
            },
          });
          if (decided.count === 0) throw notWaiting();

          await recordAudit(tx, actor, {
            action: "signup.approve",
            targetType: "organisation",
            targetId: tenantId,
            summary: `Approved ${found.email}'s request for ${found.organisationName} at ${found.slug}`,
          });

          await leaveConsoleForTenant(tx, tenantId);

          await createOrganisationRows(tx, {
            id: tenantId,
            slug: found.slug,
            name: found.organisationName,
          });

          const user = await tx.user.create({
            data: {
              ...NEW_ADMINISTRATOR,
              tenantId,
              email: found.email,
              firstName: found.firstName,
              lastName: found.lastName,
              passwordHash: found.passwordHash,
              status: "ACTIVE",
              lastActiveAt: null,
            },
            select: { id: true },
          });

          await tx.tenant.update({ where: { id: tenantId }, data: { ownerId: user.id } });

          return found;
        },
        { timeoutMs: 30_000 },
      )
      .catch((error: unknown) => {
        if (addressTaken(error)) {
          throw conflict(
            "Another organisation has taken that address since this was asked for. Reject the request and ask them to sign up again with another.",
          );
        }
        throw error;
      });

    const address = appUrlFor(this.env, request.slug);
    const emailed = await this.mailer.send(
      {
        address: request.email,
        firstName: request.firstName,
        lastName: request.lastName,
      },
      signupApproved({
        organisationName: request.organisationName,
        address: new URL(address).host,
        link: `${address}/login`,
      }),
      address,
    );

    return { signup: await this.one(id), emailed };
  }

  /** Rejects a request. Nothing is created, and the password they chose is forgotten. */
  async reject(
    id: string,
    note: string,
    actor: StaffContext,
  ): Promise<SignupDecisionResult> {
    const request = await this.prisma.console(async (tx) => {
      const found = await tx.signupRequest.findUnique({
        where: { id },
        select: {
          email: true,
          firstName: true,
          lastName: true,
          organisationName: true,
        },
      });
      if (!found) throw notFound("That sign-up request");

      const decided = await tx.signupRequest.updateMany({
        where: { id, decision: null, confirmedAt: { not: null } },
        data: {
          decision: "REJECTED",
          decidedAt: new Date(),
          decidedById: actor.staffId,
          decisionNote: note,
          passwordHash: "",
        },
      });
      if (decided.count === 0) throw notWaiting();

      await recordAudit(tx, actor, {
        action: "signup.reject",
        targetType: "signup",
        targetId: id,
        summary: `Rejected ${found.email}'s request for ${found.organisationName}: ${note}`,
      });

      return found;
    });

    const emailed = await this.mailer.send(
      {
        address: request.email,
        firstName: request.firstName,
        lastName: request.lastName,
      },
      signupRejected({ organisationName: request.organisationName }),
    );

    return { signup: await this.one(id), emailed };
  }

  /**
   * Tells the staff who can review sign-ups that one is waiting.
   *
   * Called when somebody confirms their email. Best effort: a request that
   * nobody was emailed about is still in the console's queue, so a failure
   * here must not fail the confirmation.
   */
  async announce(request: {
    email: string;
    organisationName: string;
    slug: string;
  }): Promise<void> {
    const staff = await this.prisma.console((tx) =>
      tx.staff.findMany({
        where: { status: "ACTIVE" },
        select: {
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          customRole: { select: { permissions: true } },
        },
      }),
    );

    const message = signupWaiting({
      organisationName: request.organisationName,
      address: new URL(appUrlFor(this.env, request.slug)).host,
      requester: request.email,
      link: `${consoleUrl(this.env)}/signups`,
    });

    await Promise.all(
      staff
        .filter((person) =>
          resolveStaffPermissions(person.role, person.customRole?.permissions).includes(
            "signup:review",
          ),
        )
        .map((person) =>
          this.mailer.send(
            {
              address: person.email,
              firstName: person.firstName,
              lastName: person.lastName,
            },
            message,
          ),
        ),
    );
  }

  private async one(id: string): Promise<ConsoleSignup> {
    return this.prisma.console(async (tx) => {
      const row = await tx.signupRequest.findUniqueOrThrow({
        where: { id },
        select: SIGNUP_SELECT,
      });
      const [described] = await this.describe(tx, [row]);
      if (!described) throw notFound("That sign-up request");
      return described;
    });
  }

  private async describe(
    tx: Prisma.TransactionClient,
    rows: readonly SignupRow[],
  ): Promise<ConsoleSignup[]> {
    if (rows.length === 0) return [];
    const now = new Date();

    // Which addresses are taken, and which approved organisations still exist.
    const tenants = await tx.tenant.findMany({
      where: {
        OR: [
          { slug: { in: rows.map((row) => row.slug) } },
          {
            id: {
              in: rows.map((row) => row.tenantId).filter((value) => value !== null),
            },
          },
        ],
      },
      select: { id: true, slug: true },
    });
    const slugs = new Set(tenants.map((tenant) => tenant.slug));
    const ids = new Set(tenants.map((tenant) => tenant.id));

    return rows.map((row) =>
      ConsoleSignupSchema.parse({
        id: row.id,
        email: row.email,
        firstName: row.firstName,
        lastName: row.lastName,
        organisationName: row.organisationName,
        slug: row.slug,
        address: new URL(appUrlFor(this.env, row.slug)).host,
        state: stateOf(row, now),
        createdAt: iso(row.createdAt),
        confirmedAt: isoOrNull(row.confirmedAt),
        decidedAt: isoOrNull(row.decidedAt),
        decidedBy: row.decidedBy
          ? `${row.decidedBy.firstName} ${row.decidedBy.lastName}`.trim() ||
            row.decidedBy.email
          : null,
        decisionNote: row.decisionNote,
        organisationId:
          row.tenantId !== null && ids.has(row.tenantId) ? row.tenantId : null,
        slugAvailable: !slugs.has(row.slug),
      }),
    );
  }
}

function stateOf(
  row: Pick<SignupRow, "decision" | "confirmedAt" | "expiresAt">,
  now: Date,
): SignupState {
  if (row.decision !== null) return row.decision;
  if (row.confirmedAt !== null) return "PENDING";
  return row.expiresAt <= now ? "EXPIRED" : "UNCONFIRMED";
}

/** `stateOf`, as a filter the database applies. The two must agree. */
function whereState(state: SignupState, now: Date): Prisma.SignupRequestWhereInput {
  switch (state) {
    case "APPROVED":
    case "REJECTED":
      return { decision: state };
    case "PENDING":
      return { decision: null, confirmedAt: { not: null } };
    case "EXPIRED":
      return { decision: null, confirmedAt: null, expiresAt: { lte: now } };
    case "UNCONFIRMED":
      return { decision: null, confirmedAt: null, expiresAt: { gt: now } };
  }
}

function notWaiting(): Error {
  return conflict(
    "This request is not waiting for a decision: it has been decided already, or its email was never confirmed.",
  );
}
