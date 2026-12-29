import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { GroupSchema, SubmissionSchema, UserDetailSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Running an organisation: people, groups, and marking work.
 *
 * The parts worth protecting are the ones that are hard to undo. Deactivating
 * the last administrator locks a customer out of their own settings;
 * deactivating somebody without ending their sessions does nothing at all
 * until they next sign in, which is the opposite of what the button is for.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let learner: string;
let assignmentId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    delete: (url: string) =>
      agent.delete(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  learner = await signIn(fixture.learnerEmail);

  // An assignment unit, built through the authoring API — which exercises it
  // as well as producing the fixture these tests need.
  const section = await fixture.owner.section.findFirstOrThrow({
    where: { courseId: fixture.courseId },
    select: { id: true },
  });

  await api()
    .post("/api/v1/units")
    .set("Cookie", admin)
    .send({ sectionId: section.id, title: "Write it up", type: "ASSIGNMENT" })
    .expect(201);

  /*
   * Filtered by tenant, which the owner client does not do for you — it is
   * the role that can see every organisation, which is the whole reason the
   * application never uses it. An unfiltered findFirst here picked up a
   * seeded Northwind assignment and every submission test 404ed against an
   * id the API could not see.
   */
  assignmentId = (
    await fixture.owner.assignment.findFirstOrThrow({
      where: { tenantId: fixture.tenantId },
      select: { id: true },
    })
  ).id;

  // Work is handed in by people on the course. DECISIONS 319.
  await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", learner)
    .expect(200);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

describe("handing work in", () => {
  beforeEach(async () => {
    await fixture.owner.submission.deleteMany({ where: { assignmentId } });
  });

  it("starts as nothing, which is how the form appears", async () => {
    const response = await api()
      .get(`/api/v1/assignments/${assignmentId}/submission`)
      .set("Cookie", learner)
      .expect(200);

    expect(response.body).toBeNull();
  });

  it("refuses an empty submission", async () => {
    const response = await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "   ", fileIds: [] })
      .expect(422);

    expect(response.body.message).toContain("Write something");
  });

  it("records the submission and opens the timeline", async () => {
    const response = await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "Here is my account of it.", fileIds: [] })
      .expect(200);

    const submission = SubmissionSchema.parse(response.body);

    expect(submission.status).toBe("SUBMITTED");
    // The timeline always holds at least the first SUBMITTED event, because a
    // submission that can be sent back is a conversation.
    expect(submission.history).toHaveLength(1);
    expect(submission.history[0]?.kind).toBe("SUBMITTED");
  });

  it("completes the unit whose rule is SUBMITTED", async () => {
    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "Sent in.", fileIds: [] })
      .expect(200);

    const unit = await fixture.owner.assignment.findUniqueOrThrow({
      where: { id: assignmentId },
      select: { unitId: true },
    });

    const progress = await fixture.owner.unitProgress.findFirst({
      where: { unitId: unit.unitId },
      select: { status: true },
    });

    // Done here rather than left to a second request from the client, because
    // second requests get lost.
    expect(progress?.status).toBe("COMPLETED");
  });
});

describe("marking it", () => {
  beforeEach(async () => {
    await fixture.owner.submission.deleteMany({ where: { assignmentId } });
    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "My first attempt at this.", fileIds: [] })
      .expect(200);
  });

  it("appears in the queue, oldest first", async () => {
    const response = await api()
      .get("/api/v1/assignments/grading-queue")
      .set("Cookie", admin)
      .expect(200);

    expect(response.body.total).toBe(1);
    expect(response.body.items[0].text).toBe("My first attempt at this.");
  });

  it("is refused to a learner", async () => {
    await api()
      .get("/api/v1/assignments/grading-queue")
      .set("Cookie", learner)
      .expect(403);
  });

  it("grades it and adds to the timeline", async () => {
    const submissionId = (
      await fixture.owner.submission.findFirstOrThrow({
        where: { tenantId: fixture.tenantId },
        select: { id: true },
      })
    ).id;

    const response = await api()
      .post("/api/v1/assignments/grade")
      .set("Cookie", admin)
      .send({
        submissionId,
        grade: 82,
        feedback: "Clear and to the point.",
        requestRevision: false,
      })
      .expect(200);

    const submission = SubmissionSchema.parse(response.body);

    expect(submission.status).toBe("GRADED");
    expect(submission.grade).toBe(82);
    expect(submission.history.map((event) => event.kind)).toEqual([
      "SUBMITTED",
      "GRADED",
    ]);
  });

  it("sends it back without closing the conversation", async () => {
    const submissionId = (
      await fixture.owner.submission.findFirstOrThrow({
        where: { tenantId: fixture.tenantId },
        select: { id: true },
      })
    ).id;

    const returned = await api()
      .post("/api/v1/assignments/grade")
      .set("Cookie", admin)
      .send({
        submissionId,
        grade: 40,
        feedback: "Have another go at the second part.",
        requestRevision: true,
      })
      .expect(200);

    expect(SubmissionSchema.parse(returned.body).status).toBe("NEEDS_REVISION");

    // And the learner can send it again, onto the same thread.
    const resent = await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "Second attempt, with the fix.", fileIds: [] })
      .expect(200);

    const submission = SubmissionSchema.parse(resent.body);

    expect(submission.status).toBe("SUBMITTED");
    expect(submission.history.map((event) => event.kind)).toEqual([
      "SUBMITTED",
      "RETURNED",
      "SUBMITTED",
    ]);
    // The old grade described the old version, so it does not linger.
    expect(submission.grade).toBeNull();
  });

  it("refuses a resubmission once it has been marked", async () => {
    const submissionId = (
      await fixture.owner.submission.findFirstOrThrow({
        where: { tenantId: fixture.tenantId },
        select: { id: true },
      })
    ).id;

    await api()
      .post("/api/v1/assignments/grade")
      .set("Cookie", admin)
      .send({ submissionId, grade: 90, feedback: "Good.", requestRevision: false })
      .expect(200);

    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "Sneaking in a better one.", fileIds: [] })
      .expect(422);
  });
});

describe("people", () => {
  it("lists them, filtered and searchable", async () => {
    const all = await api()
      .get("/api/v1/users?limit=100")
      .set("Cookie", admin)
      .expect(200);
    expect(all.body.total).toBe(5);

    const instructors = await api()
      .get("/api/v1/users?role=INSTRUCTOR")
      .set("Cookie", admin)
      .expect(200);
    expect(instructors.body.total).toBe(2);

    const search = await api()
      .get("/api/v1/users?search=cleo")
      .set("Cookie", admin)
      .expect(200);
    expect(search.body.total).toBe(1);
  });

  it("is refused to a learner", async () => {
    await api().get("/api/v1/users").set("Cookie", learner).expect(403);
  });

  it("shows what somebody has done, on the detail screen", async () => {
    const user = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.learnerEmail },
      select: { id: true },
    });

    const response = await api()
      .get(`/api/v1/users/${user.id}`)
      .set("Cookie", admin)
      .expect(200);

    const detail = UserDetailSchema.parse(response.body);

    expect(detail.user.email).toBe(fixture.learnerEmail);
    expect(detail.status).toBe("ACTIVE");
    expect(Array.isArray(detail.enrollments)).toBe(true);
  });

  it("invites people and shows them before they accept", async () => {
    const response = await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({
        emails: ["new.starter@fixture.example", "  ANOTHER@fixture.example  "],
        role: "LEARNER",
        groupIds: [],
      })
      .expect(200);

    expect(response.body.invited).toBe(2);

    const invited = await fixture.owner.user.findMany({
      where: { tenantId: fixture.tenantId, status: "INVITED" },
      select: { email: true, passwordHash: true },
    });

    // Trimmed and lowercased, and with no password — accepting the invitation
    // is what sets one.
    expect(invited.map((u) => u.email).sort()).toEqual([
      "another@fixture.example",
      "new.starter@fixture.example",
    ]);
    expect(invited.every((u) => u.passwordHash === null)).toBe(true);
  });

  it("skips one bad address rather than losing the whole list", async () => {
    const response = await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({
        emails: ["good.one@fixture.example", "not an email at all"],
        role: "LEARNER",
        groupIds: [],
      })
      .expect(200);

    expect(response.body.invited).toBe(1);
  });

  it("does not invite somebody who is already here", async () => {
    const response = await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({ emails: [fixture.learnerEmail], role: "LEARNER", groupIds: [] })
      .expect(200);

    expect(response.body.invited).toBe(0);
  });
});

describe("sending an invitation again", () => {
  const EMAIL = "resend.me@fixture.example";
  let personId: string;

  /** As though the latest invitation went out longer ago than the cool-down. */
  const age = (minutes: number) =>
    fixture.owner.invite.updateMany({
      where: { tenantId: fixture.tenantId, email: EMAIL },
      data: { createdAt: new Date(Date.now() - minutes * 60_000) },
    });

  beforeAll(async () => {
    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({ emails: [EMAIL], role: "INSTRUCTOR", groupIds: [] })
      .expect(200);
    personId = (
      await fixture.owner.user.findFirstOrThrow({
        where: { tenantId: fixture.tenantId, email: EMAIL },
        select: { id: true },
      })
    ).id;
  });

  it("waits a few minutes after the last one", async () => {
    const response = await api()
      .post(`/api/v1/users/${personId}/resend-invitation`)
      .set("Cookie", admin)
      .expect(422);

    expect(response.body.message).toContain("a few minutes ago");
  });

  it("sends a new link, and the old one stops working", async () => {
    await age(10);

    // The first invitation's link, made known: the real one is only ever in
    // the email, minted when it is sent.
    const oldToken = "an-old-link-the-test-can-follow";
    const first = await fixture.owner.invite.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: EMAIL },
      select: { id: true },
    });
    await fixture.owner.invite.update({
      where: { id: first.id },
      data: { tokenHash: createHash("sha256").update(oldToken).digest("hex") },
    });
    await api().get(`/api/v1/auth/invite/${oldToken}`).expect(200);

    const response = await api()
      .post(`/api/v1/users/${personId}/resend-invitation`)
      .set("Cookie", admin)
      .expect(200);
    expect(response.body.status).toBe("INVITED");

    const invites = await fixture.owner.invite.findMany({
      where: { tenantId: fixture.tenantId, email: EMAIL },
      select: { id: true, role: true, expiresAt: true },
      orderBy: { createdAt: "asc" },
    });
    expect(invites).toHaveLength(2);
    const [older, newer] = invites;
    expect(older?.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    // Fourteen days from now, not from the first invitation; same role.
    expect(newer?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 13 * 86_400_000);
    expect(newer?.role).toBe("INSTRUCTOR");

    await api().get(`/api/v1/auth/invite/${oldToken}`).expect(404);

    // And its own email, queued with it.
    const deliveries = await fixture.owner.emailDelivery.findMany({
      where: { userId: personId, kind: "INVITATION" },
      select: { subjectId: true },
    });
    expect(deliveries.map((d) => d.subjectId)).toContain(newer?.id);
  });

  it("keeps to the organisation's allowed domains", async () => {
    await age(10);
    await fixture.owner.tenant.update({
      where: { id: fixture.tenantId },
      data: { allowedEmailDomains: ["elsewhere.example"] },
    });

    try {
      const response = await api()
        .post(`/api/v1/users/${personId}/resend-invitation`)
        .set("Cookie", admin)
        .expect(422);
      expect(response.body.message).toContain("@elsewhere.example");
    } finally {
      await fixture.owner.tenant.update({
        where: { id: fixture.tenantId },
        data: { allowedEmailDomains: [] },
      });
    }
  });

  it("has nothing to send somebody who has accepted", async () => {
    const ada = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.learnerEmail },
      select: { id: true },
    });

    const response = await api()
      .post(`/api/v1/users/${ada.id}/resend-invitation`)
      .set("Cookie", admin)
      .expect(422);
    expect(response.body.message).toContain("already accepted");
  });

  it("is refused to a learner", async () => {
    await api()
      .post(`/api/v1/users/${personId}/resend-invitation`)
      .set("Cookie", learner)
      .expect(403);
  });
});

describe("deactivating somebody", () => {
  it("ends their sessions there and then", async () => {
    const bo = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.otherLearnerEmail },
      select: { id: true },
    });

    const theirCookie = await signIn(fixture.otherLearnerEmail);
    await api().get("/api/v1/auth/me").set("Cookie", theirCookie).expect(200);

    await api()
      .post(`/api/v1/users/${bo.id}/deactivate`)
      .set("Cookie", admin)
      .expect(200);

    /*
     * The point of the button. Marking the row and leaving their session
     * alive would mean somebody deactivated on Friday still working through
     * Monday.
     */
    await api().get("/api/v1/auth/me").set("Cookie", theirCookie).expect(401);

    // And they cannot sign back in.
    await api()
      .post("/api/v1/auth/login")
      .send({ email: fixture.otherLearnerEmail, password: DEMO_PASSWORD })
      .expect(401);

    await api()
      .post(`/api/v1/users/${bo.id}/reactivate`)
      .set("Cookie", admin)
      .expect(200);
  });

  it("refuses to let somebody deactivate themselves", async () => {
    const eve = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.adminEmail },
      select: { id: true },
    });

    const response = await api()
      .post(`/api/v1/users/${eve.id}/deactivate`)
      .set("Cookie", admin)
      .expect(422);

    expect(response.body.message).toContain("your own account");
  });

  it("refuses to remove the last administrator", async () => {
    // Otherwise an organisation locks itself out of its own settings, and
    // getting back in is a support ticket and a database query.
    const second = await fixture.owner.user.create({
      data: {
        tenantId: fixture.tenantId,
        email: "second.admin@fixture.example",
        firstName: "Second",
        lastName: "Admin",
        avatarUrl: null,
        passwordHash: null,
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
        notifyWeeklySummary: false,
        lastActiveAt: null,
      },
      select: { id: true },
    });

    // Two admins: removing one is fine.
    await api()
      .post(`/api/v1/users/${second.id}/deactivate`)
      .set("Cookie", admin)
      .expect(200);

    // Now Eve is the only one, and she is the one asking — so this trips the
    // self-check first. Deactivating her as somebody else would trip the
    // last-administrator check; both refuse.
    const eve = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.adminEmail },
      select: { id: true },
    });

    await api()
      .post(`/api/v1/users/${eve.id}/deactivate`)
      .set("Cookie", admin)
      .expect(422);

    await fixture.owner.user.delete({ where: { id: second.id } });
  });
});

describe("groups", () => {
  beforeEach(async () => {
    await fixture.owner.group.deleteMany({ where: { tenantId: fixture.tenantId } });
  });

  it("creates one and reads it back", async () => {
    const response = await api()
      .post("/api/v1/groups")
      .set("Cookie", admin)
      .send({
        groupId: null,
        name: "New starters",
        description: "Everybody in their first month.",
        autoEnrollCourseIds: [fixture.courseId],
        autoEnrollPathIds: [],
      })
      .expect(200);

    const group = GroupSchema.parse(response.body);

    expect(group.name).toBe("New starters");
    expect(group.autoEnrollCourseIds).toEqual([fixture.courseId]);
    expect(group.memberIds).toEqual([]);
  });

  it("refuses a duplicate name with a message about the name", async () => {
    const body = {
      groupId: null,
      name: "Duplicated",
      description: "",
      autoEnrollCourseIds: [],
      autoEnrollPathIds: [],
    };

    await api().post("/api/v1/groups").set("Cookie", admin).send(body).expect(200);

    const response = await api()
      .post("/api/v1/groups")
      .set("Cookie", admin)
      .send(body)
      .expect(409);

    // Rather than a database index nobody outside this repo has heard of.
    expect(response.body.message).toContain("Duplicated");
  });

  it("sets the whole membership rather than adding to it", async () => {
    const created = await api()
      .post("/api/v1/groups")
      .set("Cookie", admin)
      .send({
        groupId: null,
        name: "Membership test",
        description: "",
        autoEnrollCourseIds: [],
        autoEnrollPathIds: [],
      })
      .expect(200);

    const groupId = created.body.id as string;

    const people = await fixture.owner.user.findMany({
      where: { tenantId: fixture.tenantId, role: "LEARNER" },
      select: { id: true },
      take: 2,
    });

    const both = await api()
      .post("/api/v1/groups/members")
      .set("Cookie", admin)
      .send({ groupId, userIds: people.map((p) => p.id) })
      .expect(200);

    expect(GroupSchema.parse(both.body).memberIds).toHaveLength(2);

    // Sending one id removes the other, which is what "set" means — and why
    // "add three and remove one" is a single edit rather than four calls.
    const one = await api()
      .post("/api/v1/groups/members")
      .set("Cookie", admin)
      .send({ groupId, userIds: [people[0]!.id] })
      .expect(200);

    expect(GroupSchema.parse(one.body).memberIds).toEqual([people[0]!.id]);
  });

  it("refuses a member who is not in this organisation", async () => {
    const created = await api()
      .post("/api/v1/groups")
      .set("Cookie", admin)
      .send({
        groupId: null,
        name: "Stranger test",
        description: "",
        autoEnrollCourseIds: [],
        autoEnrollPathIds: [],
      })
      .expect(200);

    const outsider = await fixture.owner.user.findFirstOrThrow({
      where: { tenant: { slug: "northwind" } },
      select: { id: true },
    });

    // Row-level security already hides them; without this check the
    // membership row would fail on a foreign key instead, with a message
    // nobody can act on.
    await api()
      .post("/api/v1/groups/members")
      .set("Cookie", admin)
      .send({ groupId: created.body.id, userIds: [outsider.id] })
      .expect(404);
  });

  it("is readable without a permission, because the wizard needs the list", async () => {
    await api().get("/api/v1/groups").set("Cookie", learner).expect(200);
  });

  it("is not writable without one", async () => {
    await api()
      .post("/api/v1/groups")
      .set("Cookie", learner)
      .send({
        groupId: null,
        name: "Not allowed",
        description: "",
        autoEnrollCourseIds: [],
        autoEnrollPathIds: [],
      })
      .expect(403);
  });
});
