import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  AddressAvailabilitySchema,
  ORGANISATION_FEATURES,
  organisationFeatures,
  slugProblem,
  type AddOrganisationNoteRequest,
  type AddressAvailability,
  type ChangeOrganisationAddressRequest,
  type ConsoleDeleteOrganisationRequest,
  type ConsoleOrganisationDetail,
  type ConsoleTransferOwnershipRequest,
  type SetOrganisationLimitsRequest,
  type UpdateOrganisationRequest,
  toCsv,
} from "@corelearn/contracts";
import { leaveConsoleForTenant, type Prisma } from "@corelearn/database";

import { notAllowed, notFound, validationFailed } from "../common/api-error.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { organisationAddressChanged, ownershipTransferred } from "../mail/messages.js";
import { appUrlFor } from "../notify/links.js";
import { NotifyService } from "../notify/notify.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { OBJECT_STORE, type ObjectStore } from "../storage/object-store.js";
import { lockAdministrators } from "../tenancy/administrators.js";
import { assertSeats } from "../tenancy/limits.js";
import { RequestContext } from "../tenancy/request-context.js";
import { ConsoleMailer, recordAudit } from "./console-support.js";
import { type StaffContext } from "./console.decorators.js";
import {
  addressTaken,
  displayName,
  NEW_ADMINISTRATOR,
  OrganisationsService,
} from "./organisations.service.js";
import { StaffSecurityService } from "./staff-security.service.js";

const INVITE_VALID_DAYS = 14;
const DAY_MS = 86_400_000;

type Person = { id: string; email: string; firstName: string; lastName: string };

/**
 * What CoreLearn's staff change about an organisation (docs/DECISIONS.md
 * 262–264): its details and address, its tags and notes, what it may hold
 * and which features it has, who owns and runs it — and, for super admins,
 * deleting it.
 *
 * The same two rules as the rest of the console. Every change and its line
 * in the audit log are one transaction. And the console role writes only the
 * organisation's own row; anything inside the organisation — an invitation,
 * its sessions, its deletion — is written as the application role, scoped to
 * that organisation, after `leaveConsoleForTenant`.
 */
@Injectable()
export class OrganisationManagementService {
  private readonly logger = new Logger(OrganisationManagementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly organisations: OrganisationsService,
    private readonly security: StaffSecurityService,
    private readonly context: RequestContext,
    private readonly notify: NotifyService,
    private readonly mailer: ConsoleMailer,
    @Inject(ENV) private readonly env: Env,
    @Inject(OBJECT_STORE) private readonly store: ObjectStore,
  ) {}

  async update(
    id: string,
    input: UpdateOrganisationRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    const contactEmail = input.contactEmail?.toLowerCase() ?? null;

    await this.prisma.console(async (tx) => {
      const before = await this.existing(tx, id);
      const changes = [
        ...(before.name === input.name
          ? []
          : [`renamed ${before.name} to ${input.name}`]),
        ...(before.contactEmail === contactEmail
          ? []
          : [
              contactEmail === null
                ? "cleared the contact, which goes back to the owner"
                : `set the contact to ${contactEmail}`,
            ]),
      ];
      if (changes.length === 0) return;

      await tx.tenant.update({
        where: { id },
        data: { name: input.name, contactEmail },
        select: { id: true },
      });
      await recordAudit(tx, actor, {
        action: "organisation.update",
        targetType: "organisation",
        targetId: id,
        summary: sentence(changes),
      });
    });

    return this.organisations.detail(id);
  }

  async setTags(
    id: string,
    tags: readonly string[],
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    // One of each, however it was capitalised; the first spelling wins.
    const seen = new Set<string>();
    const next = tags.filter((tag) => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    await this.prisma.console(async (tx) => {
      const before = await this.existing(tx, id);
      if (sameList(before.tags, next)) return;

      await tx.tenant.update({
        where: { id },
        data: { tags: next },
        select: { id: true },
      });
      await recordAudit(tx, actor, {
        action: "organisation.tags",
        targetType: "organisation",
        targetId: id,
        summary:
          next.length === 0
            ? `Removed every tag from ${before.name}`
            : `Tagged ${before.name}: ${next.join(", ")}`,
      });
    });

    return this.organisations.detail(id);
  }

  /** A note is kept as written. It is not in the audit log: it is not something done to anybody. */
  async addNote(
    id: string,
    input: AddOrganisationNoteRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    await this.prisma.console(async (tx) => {
      await this.existing(tx, id);
      await tx.organisationNote.create({
        data: {
          organisationId: id,
          staffId: actor.staffId,
          staffEmail: actor.email,
          body: input.body,
        },
      });
    });

    return this.organisations.detail(id);
  }

  /**
   * How much the organisation may hold, and which features it has.
   *
   * Applies from the next request. A lower limit removes nothing: it refuses
   * the next person, file or course, with a sentence that says why.
   */
  async setLimits(
    id: string,
    input: SetOrganisationLimitsRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    await this.prisma.console(async (tx) => {
      const before = await this.existing(tx, id);
      const was = organisationFeatures(before.featuresDisabled);

      const changes = [
        ...limitChange("People limit", before.seatLimit, input.seatLimit, ""),
        ...limitChange(
          "Storage limit",
          before.storageLimitGb,
          input.storageLimitGb,
          " GB",
        ),
        ...limitChange(
          "Published courses limit",
          before.publishedCourseLimit,
          input.publishedCourseLimit,
          "",
        ),
        ...ORGANISATION_FEATURES.filter(
          (feature) => was[feature.key] !== input.features[feature.key],
        ).map(
          (feature) =>
            `${feature.label} switched ${input.features[feature.key] ? "on" : "off"}`,
        ),
      ];
      if (changes.length === 0) {
        throw notAllowed("Nothing has changed, so there is nothing to save.");
      }

      await tx.tenant.update({
        where: { id },
        data: {
          seatLimit: input.seatLimit,
          storageLimitGb: input.storageLimitGb,
          publishedCourseLimit: input.publishedCourseLimit,
          featuresDisabled: ORGANISATION_FEATURES.filter(
            (feature) => !input.features[feature.key],
          ).map((feature) => feature.key),
        },
        select: { id: true },
      });
      await recordAudit(tx, actor, {
        action: "organisation.limits",
        targetType: "organisation",
        targetId: id,
        summary: `${changes.join(" · ")}. Why: ${input.reason}`,
      });
    });

    return this.organisations.detail(id);
  }

  /** Whether an address could be this organisation's: allowed, and nobody else's. */
  async addressAvailable(id: string, slug: string): Promise<AddressAvailability> {
    const problem = await this.addressProblem(id, slug.trim().toLowerCase());
    return AddressAvailabilitySchema.parse({ available: problem === null, problem });
  }

  /**
   * Moves an organisation to a new address.
   *
   * The old one stops answering at once, and no redirect is kept (DECISIONS
   * 264): bookmarks, links in emails already sent and invitations not yet
   * accepted all point at it. Everybody is signed out, because their sessions
   * belong to an address that is no longer theirs.
   */
  async changeAddress(
    id: string,
    input: ChangeOrganisationAddressRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail & { emailed: number }> {
    const problem = await this.addressProblem(id, input.slug);
    if (problem !== null) throw validationFailed({ slug: [problem] });

    const moved = await this.prisma
      .console(async (tx) => {
        const before = await this.existing(tx, id);
        const administrators = input.notify
          ? await tx.user.findMany({
              where: {
                tenantId: id,
                status: "ACTIVE",
                role: { in: ["ADMIN", "SUPER_ADMIN"] },
              },
              select: { id: true, email: true, firstName: true, lastName: true },
            })
          : [];

        await tx.tenant.update({
          where: { id },
          data: { slug: input.slug },
          select: { id: true },
        });
        await recordAudit(tx, actor, {
          action: "organisation.address",
          targetType: "organisation",
          targetId: id,
          summary: `Moved ${before.name} from ${before.slug} to ${input.slug}; everybody there was signed out`,
        });

        await leaveConsoleForTenant(tx, id);
        await tx.authSession.updateMany({
          where: { revokedAt: null },
          data: { revokedAt: new Date() },
        });

        return { name: before.name, from: before.slug, administrators };
      })
      .catch((error: unknown) => {
        throw addressTaken(error) ?? error;
      });

    let emailed = 0;
    const url = appUrlFor(this.env, input.slug);
    for (const person of moved.administrators) {
      const sent = await this.mailer.send(
        { address: person.email, firstName: person.firstName, lastName: person.lastName },
        organisationAddressChanged({
          organisationName: moved.name,
          oldHost: new URL(appUrlFor(this.env, moved.from)).host,
          newHost: new URL(url).host,
          link: url,
        }),
        url,
      );
      if (sent) emailed += 1;
    }

    return { ...(await this.organisations.detail(id)), emailed };
  }

  /**
   * Hands the organisation to another of its administrators, for when the
   * owner has left or cannot do it themselves. The same rule as when an owner
   * does it: only to somebody who is an active administrator already.
   */
  async transferOwnership(
    id: string,
    input: ConsoleTransferOwnershipRequest,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    const done = await this.prisma.console(async (tx) => {
      await lockAdministrators(tx, id);
      const before = await this.existing(tx, id);
      if (before.ownerId === input.userId) {
        throw notAllowed("They already own this organisation.");
      }

      const target = await tx.user.findFirst({
        where: { id: input.userId, tenantId: id },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
        },
      });
      if (!target) throw notFound("That person");
      if (target.role !== "ADMIN" || target.status !== "ACTIVE") {
        throw notAllowed(
          "Ownership can only go to an active administrator of this organisation.",
        );
      }

      const previous = before.ownerId
        ? await tx.user.findFirst({
            where: { id: before.ownerId, tenantId: id },
            select: { id: true, email: true, firstName: true, lastName: true },
          })
        : null;

      await tx.tenant.update({
        where: { id },
        data: { ownerId: target.id },
        select: { id: true },
      });
      await recordAudit(tx, actor, {
        action: "organisation.owner",
        targetType: "organisation",
        targetId: id,
        summary: `Made ${displayName(target)} the owner of ${before.name}${previous ? `, in place of ${displayName(previous)}` : ""}. Why: ${input.reason}`,
      });

      return { name: before.name, slug: before.slug, target, previous };
    });

    // Both are told. Best effort: the change has happened either way.
    const url = appUrlFor(this.env, done.slug);
    const told: { person: Person; isNewOwner: boolean }[] = [
      { person: done.target, isNewOwner: true },
      ...(done.previous ? [{ person: done.previous, isNewOwner: false }] : []),
    ];
    for (const { person, isNewOwner } of told) {
      await this.mailer.send(
        { address: person.email, firstName: person.firstName, lastName: person.lastName },
        ownershipTransferred({
          organisationName: done.name,
          newOwnerName: displayName(done.target),
          isNewOwner,
        }),
        url,
      );
    }

    return this.organisations.detail(id);
  }

  /**
   * Invites somebody to run the organisation: for one locked out of its own
   * settings. They take a place like anybody else, so the limit applies; staff
   * who need to go past it raise it first, which is its own line in the log.
   */
  async inviteAdministrator(
    id: string,
    email: string,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    const address = email.toLowerCase();

    await this.prisma.console(async (tx) => {
      const tenant = await this.existing(tx, id);
      const already = await tx.user.findFirst({
        where: { tenantId: id, email: address },
        select: { id: true },
      });
      if (already) {
        throw validationFailed({
          email: [
            "Somebody with that address is already in this organisation. Find them in People.",
          ],
        });
      }

      await recordAudit(tx, actor, {
        action: "organisation.administrator",
        targetType: "organisation",
        targetId: id,
        summary: `Invited ${address} to ${tenant.name} as an administrator`,
      });

      await leaveConsoleForTenant(tx, id);
      await assertSeats(tx, id, 1, false);

      const user = await tx.user.create({
        data: {
          ...NEW_ADMINISTRATOR,
          tenantId: id,
          email: address,
          firstName: "",
          lastName: "",
          passwordHash: null,
          status: "INVITED",
          lastActiveAt: null,
        },
        select: { id: true },
      });
      await this.invite(tx, tenant, { id: user.id, email: address }, user.id);
    });

    return this.organisations.detail(id);
  }

  /** A fresh invitation for an administrator who has not accepted theirs. */
  async resendInvitation(
    id: string,
    userId: string,
    actor: StaffContext,
  ): Promise<ConsoleOrganisationDetail> {
    await this.prisma.console(async (tx) => {
      const tenant = await this.existing(tx, id);
      const person = await tx.user.findFirst({
        where: { id: userId, tenantId: id },
        select: { id: true, email: true, status: true },
      });
      if (!person) throw notFound("That person");
      if (person.status !== "INVITED") {
        throw notAllowed(
          person.status === "ACTIVE"
            ? "They have already accepted. Send a password link instead."
            : "They are deactivated, so they have no invitation to send again.",
        );
      }

      await recordAudit(tx, actor, {
        action: "organisation.invitation",
        targetType: "organisation",
        targetId: id,
        summary: `Sent ${person.email} their invitation to ${tenant.name} again`,
      });

      await leaveConsoleForTenant(tx, id);
      // Only the newest link works, as when the organisation resends its own
      // (DECISIONS 266).
      await tx.invite.updateMany({
        where: {
          tenantId: id,
          email: person.email,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { expiresAt: new Date() },
      });
      const sender = tenant.ownerId ?? person.id;
      await this.invite(tx, tenant, person, sender);
    });

    return this.organisations.detail(id);
  }

  /** The organisation's record as a spreadsheet: details, people, limits, notes, history. */
  async exportRecord(
    id: string,
    actor: StaffContext,
  ): Promise<{ fileName: string; csv: string }> {
    const detail = await this.organisations.detail(id);

    const people = await this.prisma.console(async (tx) => {
      await recordAudit(tx, actor, {
        action: "organisation.export-record",
        targetType: "organisation",
        targetId: id,
        summary: `Exported the record of ${detail.name}`,
      });
      return tx.user.findMany({
        where: { tenantId: id },
        select: {
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          lastActiveAt: true,
        },
        orderBy: [{ status: "asc" }, { email: "asc" }],
        take: 10_000,
      });
    });

    const none = "No limit";
    const lines: string[][] = [
      ["Section", "Item", "Value", "Detail", "When (UTC)"],
      ["Details", "Name", detail.name, "", ""],
      ["Details", "Address", detail.url, "", ""],
      ["Details", "Status", detail.status === "ACTIVE" ? "Active" : "Suspended", "", ""],
      ["Details", "Owner", detail.owner?.name ?? "", detail.owner?.email ?? "", ""],
      ["Details", "Contact", detail.contactEmail ?? detail.owner?.email ?? "", "", ""],
      ["Details", "Tags", detail.tags.join("; "), "", ""],
      ["Details", "Created", "", "", detail.createdAt],
      [
        "Limits",
        "People",
        detail.limits.seatLimit === null ? none : String(detail.limits.seatLimit),
        `${String(detail.usage.seats)} in use`,
        "",
      ],
      [
        "Limits",
        "Storage (GB)",
        detail.limits.storageLimitGb === null
          ? none
          : String(detail.limits.storageLimitGb),
        `${String(detail.usage.storageBytes)} bytes in use`,
        "",
      ],
      [
        "Limits",
        "Published courses",
        detail.limits.publishedCourseLimit === null
          ? none
          : String(detail.limits.publishedCourseLimit),
        `${String(detail.usage.publishedCourses)} published`,
        "",
      ],
      ...ORGANISATION_FEATURES.map((feature) => [
        "Features",
        feature.label,
        detail.features[feature.key] ? "On" : "Off",
        "",
        "",
      ]),
      ...people.map((person) => [
        "People",
        displayName(person),
        person.email,
        `${person.role} · ${person.status}`,
        person.lastActiveAt?.toISOString() ?? "",
      ]),
      ...detail.notes.map((note) => [
        "Notes",
        note.staffEmail,
        note.body,
        "",
        note.createdAt,
      ]),
      ...detail.history.map((event) => [
        "History",
        event.staffEmail,
        event.summary,
        event.action,
        event.createdAt,
      ]),
    ];

    return {
      fileName: `corelearn-${detail.slug}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: toCsv(lines),
    };
  }

  /**
   * Deletes an organisation and everything in it, for good.
   *
   * Three things are asked for, each for its own reason: why, for the record
   * that outlives the organisation; its address typed out, so it is this one
   * and not the one in the next tab; and a code from the authenticator, so a
   * console left open on a desk cannot do it. See DECISIONS 264.
   *
   * What goes is what the organisation's own owner can already delete from
   * its settings, the same way: as the application role, scoped to it.
   */
  async remove(
    id: string,
    input: ConsoleDeleteOrganisationRequest,
    actor: StaffContext,
  ): Promise<void> {
    const tenant = await this.prisma.console((tx) => this.existing(tx, id));
    if (input.confirm.toLowerCase() !== tenant.slug) {
      throw validationFailed({
        confirm: [`That is not its address. Type ${tenant.slug} to confirm.`],
      });
    }

    // Before anything is touched, and counted against the account if wrong.
    await this.security.confirmCode(actor, input.code);

    const keys = await this.prisma.console(
      async (tx) => {
        const [people, courses] = await Promise.all([
          tx.user.count({ where: { tenantId: id } }),
          tx.course.count({ where: { tenantId: id } }),
        ]);
        await recordAudit(tx, actor, {
          action: "organisation.delete",
          targetType: "organisation",
          targetId: id,
          summary: `Deleted ${tenant.name} (${tenant.slug}) for good, with its ${String(people)} ${people === 1 ? "person" : "people"} and ${String(courses)} ${courses === 1 ? "course" : "courses"}. Why: ${input.reason}`,
        });

        await leaveConsoleForTenant(tx, id);
        const files = await tx.storedFile.findMany({ select: { key: true } });
        // Past the one RESTRICT key: certificates point at templates.
        await tx.certificate.deleteMany({});
        await tx.tenant.delete({ where: { id } });
        return files.map((file) => file.key);
      },
      { timeoutMs: 60_000 },
    );

    // The rows are gone; a file that will not delete is only an orphan.
    for (const key of keys) {
      await this.store.delete(key).catch((error: unknown) => {
        this.logger.warn(`Could not delete ${key}: ${String(error)}`);
      });
    }
  }

  private async existing(tx: Prisma.TransactionClient, id: string) {
    const row = await tx.tenant.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerId: true,
        contactEmail: true,
        tags: true,
        seatLimit: true,
        storageLimitGb: true,
        publishedCourseLimit: true,
        featuresDisabled: true,
      },
    });
    if (!row) throw notFound("That organisation");
    return row;
  }

  private async addressProblem(id: string, slug: string): Promise<string | null> {
    const shape = slugProblem(slug);
    if (shape !== null) return shape;
    const holder = await this.prisma.resolveTenant(slug);
    if (!holder) return null;
    return holder.id === id
      ? "That is its address already."
      : "That address is taken. Try another.";
  }

  /** The invitation row and its email, as the application role inside the organisation. */
  private async invite(
    tx: Prisma.TransactionClient,
    tenant: { id: string; slug: string; name: string },
    person: { id: string; email: string },
    invitedById: string,
  ): Promise<void> {
    const invite = await tx.invite.create({
      data: {
        tenantId: tenant.id,
        email: person.email,
        role: "ADMIN",
        invitedById,
        // Replaced by the token the email carries, when it is sent.
        tokenHash: createHash("sha256")
          .update(randomBytes(32).toString("base64url"))
          .digest("hex"),
        expiresAt: new Date(Date.now() + INVITE_VALID_DAYS * DAY_MS),
      },
      select: { id: true },
    });

    // The outbox reads the organisation from the request context, and a
    // console request has none of its own.
    await this.context.run(
      { tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name }, session: null },
      () => this.notify.invitation(tx, { id: invite.id, userId: person.id }),
    );
  }
}

function limitChange(
  label: string,
  before: number | null,
  after: number | null,
  unit: string,
): string[] {
  if (before === after) return [];
  const say = (value: number | null) =>
    value === null ? "none" : `${String(value)}${unit}`;
  return [`${label} ${say(before)} → ${say(after)}`];
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** "renamed A to B and set the contact to …", with a capital. */
function sentence(parts: readonly string[]): string {
  const joined = parts.join(" and ");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}
