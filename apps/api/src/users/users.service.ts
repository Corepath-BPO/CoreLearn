import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  EmailSchema,
  PERSON_ROLE_LABEL,
  emailDomainAllowed,
  fullName,
  SeatsSchema,
  UserDetailSchema,
  type ChangeRoleRequest,
  type InviteUsersRequest,
  type Paginated,
  type Role,
  type Seats,
  type User,
  type UserDetail,
  type UserListParams,
} from "@corelearn/contracts";

import { notAllowed, notFound } from "../common/api-error.js";
import {
  USER_SELECT,
  USER_SUMMARY_SELECT,
  isoOrNull,
  toUser,
  toUserSummary,
  type UserRow,
} from "../common/mappers.js";
import { decodeCursor, paginate } from "../common/pagination.js";
import { EnrollmentsService } from "../enrollments/enrollments.service.js";
import { NotifyService } from "../notify/notify.service.js";
import { logActivity } from "../reports/activity-log.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  assertMayRemoveAdministrator,
  lockAsPeopleManager,
} from "../tenancy/administrators.js";
import { assertSeats, seatsOf } from "../tenancy/limits.js";
import { assertOwn } from "../tenancy/own-records.js";
import { RequestContext } from "../tenancy/request-context.js";

const INVITE_VALID_DAYS = 14;
const DAY_MS = 86_400_000;
const RESEND_COOL_DOWN_MS = 5 * 60_000;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
    private readonly enrollments: EnrollmentsService,
    private readonly notify: NotifyService,
  ) {}

  async list(params: UserListParams = {}): Promise<Paginated<User>> {
    const page = decodeCursor(params.cursor, params.limit);

    const term = params.search?.trim();

    const where: Prisma.UserWhereInput = {
      ...(params.role ? { role: params.role } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.groupId
        ? { groupMemberships: { some: { groupId: params.groupId } } }
        : {}),
      ...(term
        ? {
            OR: [
              { firstName: { contains: term, mode: "insensitive" } },
              { lastName: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.scoped.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.scoped.user.count({ where }),
    ]);

    /*
     * Somebody here by `report:view` alone — an instructor — gets a directory
     * rather than everybody's records: enough to pick a person to enrol on
     * what they teach, or to put a name to a submission, and nothing about
     * where they work, when they were last in, or how they set their account
     * up. DECISIONS 283.
     */
    const permissions = this.context.requireSession().permissions;
    const manages =
      permissions.includes("user:edit") || permissions.includes("user:invite");

    return paginate(
      rows.map((row) => toUser(manages ? row : directoryEntry(row))),
      total,
      page,
    );
  }

  /** The admin detail screen: who they are, and what they have done. */
  async get(userId: string): Promise<UserDetail> {
    return this.prisma.transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          ...USER_SUMMARY_SELECT,
          status: true,
          lastActiveAt: true,
          groupMemberships: { select: { group: { select: { name: true } } } },
        },
      });

      if (!user) throw notFound("That person");

      const [enrollmentRows, certificateCount, points] = await Promise.all([
        tx.enrollment.findMany({
          where: { userId },
          select: { id: true, courseId: true },
          orderBy: { enrolledAt: "desc" },
        }),
        tx.certificate.count({ where: { userId } }),
        tx.pointsEvent.aggregate({ where: { userId }, _sum: { amount: true } }),
      ]);

      const enrollments = await this.enrollments.hydrate(tx, enrollmentRows);

      return UserDetailSchema.parse({
        user: toUserSummary(user),
        status: user.status,
        groupNames: user.groupMemberships.map((row) => row.group.name).sort(),
        enrollments,
        certificateCount,
        pointsTotal: points._sum.amount ?? 0,
        lastActiveAt: isoOrNull(user.lastActiveAt),
      });
    });
  }

  /**
   * Invites people, one row each, skipping anybody already here.
   *
   * The contract types `emails` as plain strings because the screen is a
   * textarea somebody pastes a column of addresses into. Validating them here
   * rather than rejecting the whole request means one typo in a list of forty
   * does not lose the other thirty-nine — the count that comes back says how
   * many actually went.
   */
  async invite(input: InviteUsersRequest): Promise<{ invited: number }> {
    const session = this.context.requireSession();
    const now = new Date();

    const addresses = [
      ...new Set(
        input.emails
          .map((email) => email.trim().toLowerCase())
          .filter((email) => EmailSchema.safeParse(email).success),
      ),
    ];

    if (addresses.length === 0) {
      throw notAllowed("None of those looked like an email address.");
    }

    /*
     * The organisation's own rule about who it invites. All or nothing: half
     * an invitation list sent is harder to sort out than none, and the message
     * names the addresses to take out.
     */
    const { allowedEmailDomains } = await this.prisma.scoped.tenant.findUniqueOrThrow({
      where: { id: session.tenantId },
      select: { allowedEmailDomains: true },
    });
    const outside = addresses.filter(
      (email) => !emailDomainAllowed(email, allowedEmailDomains),
    );
    if (outside.length > 0) {
      throw notAllowed(
        `Invitations here only go to ${allowedEmailDomains.map((d) => `@${d}`).join(", ")} addresses. Take out ${outside.join(", ")}, or change the allowed domains in Settings.`,
      );
    }

    return this.prisma.transaction(
      async (tx) => {
        // Before anybody is created: one group that is not this
        // organisation's refuses the whole invitation. F-23.
        await assertOwn(tx, "group", "groupIds", input.groupIds);

        const existing = await tx.user.findMany({
          where: { email: { in: addresses } },
          select: { email: true },
        });

        const already = new Set(existing.map((row) => row.email));
        const fresh = addresses.filter((email) => !already.has(email));

        // All or nothing, like the domain rule: nobody is left half-invited.
        await assertSeats(tx, session.tenantId, fresh.length, true);

        const invitedIds: string[] = [];
        for (const email of fresh) {
          /*
           * A row for the person as well as the invitation. This is how
           * somebody appears in the user list as "Invited" before they have
           * accepted — without it, an admin invites forty people and the
           * screen shows no change at all.
           *
           * No password hash: accepting the invitation is what sets one, and
           * the sign-in path refuses an account that has none.
           */
          const user = await tx.user.create({
            data: {
              tenantId: session.tenantId,
              email,
              firstName: "Invited",
              lastName: "person",
              avatarUrl: null,
              passwordHash: null,
              role: input.role,
              status: "INVITED",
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
              lastActiveAt: null,
            },
            select: { id: true },
          });

          if (input.groupIds.length > 0) {
            await tx.groupMember.createMany({
              data: input.groupIds.map((groupId) => ({
                groupId,
                userId: user.id,
                tenantId: session.tenantId,
              })),
              skipDuplicates: true,
            });

            /*
             * "Nothing is assigned until they accept, unless you put them in a
             * group that enrols them" — so a group that does, does now, and the
             * courses are on their home page when they first sign in.
             * DECISIONS 234.
             */
            const [groupCourses, groupPaths] = await Promise.all([
              tx.groupAutoEnrollCourse.findMany({
                where: { groupId: { in: input.groupIds } },
                select: { courseId: true },
              }),
              tx.groupAutoEnrollPath.findMany({
                where: { groupId: { in: input.groupIds } },
                select: { pathId: true },
              }),
            ]);
            await this.enrollments.enrolFromGroup(tx, {
              userIds: [user.id],
              courseIds: groupCourses.map((row) => row.courseId),
              pathIds: groupPaths.map((row) => row.pathId),
            });
          }

          await this.issueInvitation(tx, {
            tenantId: session.tenantId,
            invitedById: session.userId,
            user: { id: user.id, email, role: input.role },
            now,
          });
          invitedIds.push(user.id);
        }

        if (invitedIds.length > 0) {
          await logActivity(tx, {
            tenantId: session.tenantId,
            actorId: session.userId,
            action: "USER_INVITED",
            targetType: "USER",
            targetId: invitedIds[0]!,
            summary:
              invitedIds.length === 1
                ? "invited 1 person"
                : `invited ${String(invitedIds.length)} people`,
          });
        }

        return { invited: fresh.length };
      },
      { timeoutMs: 60_000 },
    );
  }

  /**
   * Sends somebody who has not accepted yet a fresh invitation: a new link,
   * good for another fourteen days from now.
   *
   * Every earlier link of theirs stops working, so the newest email is the
   * only one that does anything. Otherwise a person holding two links could
   * accept one and later set a new password through the other, and an older
   * email still waiting in the queue would go out after this one.
   * DECISIONS 266.
   */
  async resendInvitation(userId: string): Promise<User> {
    // The refusals name nobody, so the bulk action can put everybody refused
    // for the same reason into one sentence.
    const session = this.context.requireSession();
    const now = new Date();

    return this.prisma.transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: USER_SELECT,
      });

      if (!user) throw notFound("That person");
      if (user.status === "ACTIVE") {
        throw notAllowed(
          "They have already accepted their invitation. If they cannot get in, they can reset their password from the sign-in page.",
        );
      }
      if (user.status === "DEACTIVATED") {
        throw notAllowed(
          "They are deactivated, so there is no invitation to send. Reactivate them first.",
        );
      }

      // The organisation's rule about who it invites holds for a second
      // invitation as much as for the first.
      const { allowedEmailDomains } = await tx.tenant.findUniqueOrThrow({
        where: { id: session.tenantId },
        select: { allowedEmailDomains: true },
      });
      if (!emailDomainAllowed(user.email, allowedEmailDomains)) {
        throw notAllowed(
          `Invitations here only go to ${allowedEmailDomains.map((d) => `@${d}`).join(", ")} addresses, and theirs is not one. Change the allowed domains in Settings to send it.`,
        );
      }

      /*
       * A few minutes between invitations to the same person. Mail takes a
       * moment, a button pressed twice is easy, and every invitation goes out
       * from CoreLearn's one address — whose reputation every organisation
       * shares — to an inbox that has not agreed to anything yet. This is the
       * limit that matters: only people the organisation has already invited
       * can be sent one, and each at most once in five minutes.
       */
      const latest = await tx.invite.findFirst({
        where: { email: user.email },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (latest && now.getTime() - latest.createdAt.getTime() < RESEND_COOL_DOWN_MS) {
        throw notAllowed(
          "An invitation went to them only a few minutes ago. Give it a little longer to arrive, and ask them to look in their junk folder, before sending another.",
        );
      }

      await tx.invite.updateMany({
        where: { email: user.email, acceptedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      });

      await this.issueInvitation(tx, {
        tenantId: session.tenantId,
        invitedById: session.userId,
        user: { id: user.id, email: user.email, role: user.role },
        now,
      });

      return toUser(user);
    });
  }

  /**
   * Makes somebody a learner, an instructor or an administrator.
   *
   * It applies to whatever they do next, with nothing to sign out of: the
   * role is read from their row on every request. Somebody invited or
   * deactivated has the new role when they come in or come back.
   *
   * Nothing else is touched. An instructor made a learner stays named on
   * their courses, which gives a learner no rights, so the courses, marks and
   * learners are as they were, and they teach the same courses again if they
   * are made an instructor again. DECISIONS 313.
   */
  async changeRole(userId: string, role: ChangeRoleRequest["role"]): Promise<User> {
    const session = this.context.requireSession();

    if (userId === session.userId) {
      throw notAllowed(
        "You cannot change your own role. Ask another administrator to do it.",
      );
    }

    return this.prisma.transaction(async (tx) => {
      await lockAsPeopleManager(tx, session);

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: USER_SELECT,
      });

      if (!user) throw notFound("That person");
      if (user.role === role) return toUser(user);

      await assertMayRemoveAdministrator(tx, {
        tenantId: session.tenantId,
        actorId: session.userId,
        person: user,
        ownerOnly: "Only the owner can change another administrator's role.",
      });

      const updated = await tx.user.update({
        where: { id: userId },
        data: { role },
        select: USER_SELECT,
      });

      // Nobody has a name until they accept their invitation.
      const who = user.status === "INVITED" ? user.email : fullName(user);
      await logActivity(tx, {
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "ROLE_CHANGED",
        targetType: "USER",
        targetId: userId,
        summary: `changed ${who} from ${PERSON_ROLE_LABEL[user.role].toLowerCase()} to ${PERSON_ROLE_LABEL[role].toLowerCase()}`,
      });

      return toUser(updated);
    });
  }

  /**
   * Ends their access now, not at their next sign-in.
   *
   * Marking the row and leaving their sessions alive would mean somebody
   * deactivated on Friday still working through Monday, which is the one thing
   * an administrator pressing this button is trying to prevent.
   */
  async deactivate(userId: string): Promise<User> {
    const session = this.context.requireSession();

    if (userId === session.userId) {
      throw notAllowed("You cannot deactivate your own account.");
    }

    return this.prisma.transaction(async (tx) => {
      await lockAsPeopleManager(tx, session);

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });

      if (!user) throw notFound("That person");

      await assertMayRemoveAdministrator(tx, {
        tenantId: session.tenantId,
        actorId: session.userId,
        person: user,
        ownerOnly: "Only the owner can deactivate another administrator.",
      });

      const updated = await tx.user.update({
        where: { id: userId },
        data: { status: "DEACTIVATED" },
        select: USER_SELECT,
      });

      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return toUser(updated);
    });
  }

  async reactivate(userId: string): Promise<User> {
    const session = this.context.requireSession();
    const user = await this.prisma.scoped.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, status: true },
    });

    if (!user) throw notFound("That person");

    /*
     * Somebody who never set a password goes back to INVITED rather than
     * ACTIVE. ACTIVE with no password is an account that cannot be signed in
     * to and shows no sign of why.
     */
    const status = user.passwordHash === null ? "INVITED" : "ACTIVE";

    const updated = await this.prisma.transaction(async (tx) => {
      // Coming back takes a place; somebody who already holds one takes none.
      if (user.status === "DEACTIVATED") {
        await assertSeats(tx, session.tenantId, 1, false);
      }
      return tx.user.update({
        where: { id: userId },
        data: { status },
        select: USER_SELECT,
      });
    });

    return toUser(updated);
  }

  /** How many places the organisation has and how many are taken, for the Users page. */
  async seats(): Promise<Seats> {
    const session = this.context.requireSession();
    const seats = await this.prisma.transaction((tx) => seatsOf(tx, session.tenantId));
    return SeatsSchema.parse({ limit: seats.limit, used: seats.used });
  }

  /** One invitation and its email, for a person whose row already exists. */
  private async issueInvitation(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      invitedById: string;
      user: { id: string; email: string; role: Role };
      now: Date;
    },
  ): Promise<void> {
    /*
     * A hash of a token nobody will ever see. The column is unique and
     * required, and the real link is minted by the job that sends the email,
     * which replaces this hash with its own — so the token that works is
     * never in the queue, never in a log, and never anywhere but the
     * invitee's inbox (DECISIONS 182).
     */
    const placeholder = randomBytes(32).toString("base64url");

    const invite = await tx.invite.create({
      data: {
        tenantId: input.tenantId,
        email: input.user.email,
        role: input.user.role,
        invitedById: input.invitedById,
        tokenHash: sha256(placeholder),
        expiresAt: new Date(input.now.getTime() + INVITE_VALID_DAYS * DAY_MS),
      },
      select: { id: true },
    });

    // Queued in this transaction: no invitation without its email.
    await this.notify.invitation(tx, { id: invite.id, userId: input.user.id });
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * A person as the directory shows them: who they are, with their records
 * held back. What is held back reads as a new invitation has it — no
 * department, never seen, default settings — since the contract has no "not
 * yours to see". DECISIONS 283.
 */
function directoryEntry(row: UserRow): UserRow {
  return {
    ...row,
    department: null,
    location: null,
    hireDate: null,
    lastActiveAt: null,
    reduceMotion: false,
    theme: "system",
    leaderboardOptIn: true,
    notifyCourseAssigned: true,
    notifyDueSoon: true,
    notifyOverdue: true,
    notifySubmissionGraded: true,
    notifyCertificateEarned: true,
    notifyWeeklySummary: true,
  };
}
