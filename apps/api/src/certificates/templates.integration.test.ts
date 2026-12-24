import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  CertificateTemplateSummarySchema,
  DEFAULT_CERTIFICATE_DESIGN,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Certificate templates: what an organisation can award, chosen on a course.
 *
 * Against the real database, because the interesting failure is a foreign
 * key that accepts another organisation's template — the database would let
 * it, and only the check in the service says no.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let learner: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    patch: (url: string) =>
      agent.patch(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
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
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

describe("certificate templates", () => {
  it("are created with a name and a lifetime, and listed by name", async () => {
    const created = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .post("/api/v1/certificates/templates")
          .set("Cookie", admin)
          .send({ name: "Forklift licence", expiresAfterDays: 365 })
          .expect(201)
      ).body,
    );
    expect(created).toMatchObject({ name: "Forklift licence", expiresAfterDays: 365 });

    const row = await fixture.owner.certificateTemplate.findUniqueOrThrow({
      where: { id: created.id },
      select: { tenantId: true, fields: true },
    });
    expect(row.tenantId).toBe(fixture.tenantId);
    // The standard layout: name, course, date, code.
    expect(row.fields).toHaveLength(4);

    const list = await api()
      .get("/api/v1/certificates/templates")
      .set("Cookie", admin)
      .expect(200);
    expect((list.body as { name: string }[]).map((t) => t.name)).toContain(
      "Forklift licence",
    );
  });

  it("can be renamed, and told never to expire", async () => {
    const created = (
      await api()
        .post("/api/v1/certificates/templates")
        .set("Cookie", admin)
        .send({ name: "Induction", expiresAfterDays: 30 })
        .expect(201)
    ).body as { id: string };

    const updated = await api()
      .patch(`/api/v1/certificates/templates/${created.id}`)
      .set("Cookie", admin)
      .send({ name: "Site induction", expiresAfterDays: null })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: "Site induction",
      expiresAfterDays: null,
    });
  });

  it("start with the standard design, and keep the one they are given", async () => {
    const created = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .post("/api/v1/certificates/templates")
          .set("Cookie", admin)
          .send({ name: "Designed", expiresAfterDays: null })
          .expect(201)
      ).body,
    );
    expect(created.design).toEqual(DEFAULT_CERTIFICATE_DESIGN);

    const design = {
      ...DEFAULT_CERTIFICATE_DESIGN,
      style: "classic",
      accentColor: "#1f6f5c",
      heading: "Certificate of achievement",
      closing: "Recognised under the site safety policy.",
      signatories: [{ name: "Sam Rivera", role: "Head of Training" }],
      showVerificationCode: false,
    };
    const updated = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .patch(`/api/v1/certificates/templates/${created.id}`)
          .set("Cookie", admin)
          .send({ name: "Designed", expiresAfterDays: null, design })
          .expect(200)
      ).body,
    );
    expect(updated.design).toEqual(design);

    // Renaming without a design leaves the design alone.
    const renamed = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .patch(`/api/v1/certificates/templates/${created.id}`)
          .set("Cookie", admin)
          .send({ name: "Designed, renamed", expiresAfterDays: null })
          .expect(200)
      ).body,
    );
    expect(renamed.design).toEqual(design);
  });

  it("keep their typefaces, paper, pattern, page and seal", async () => {
    const created = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .post("/api/v1/certificates/templates")
          .set("Cookie", admin)
          .send({
            name: "Dressed up",
            expiresAfterDays: null,
            design: {
              ...DEFAULT_CERTIFICATE_DESIGN,
              titleFont: "engraved",
              nameFont: "script",
              backgroundColor: "#14213d",
              pattern: "grid",
              orientation: "portrait",
              showSeal: true,
              logoSize: "large",
              watermark: {
                kind: "text",
                text: "ORIGINAL",
                size: 8,
                opacity: 12,
                angle: 90,
                color: "ink",
                layout: "tiled",
              },
            },
          })
          .expect(201)
      ).body,
    );
    expect(created.design).toMatchObject({
      titleFont: "engraved",
      nameFont: "script",
      backgroundColor: "#14213d",
      pattern: "grid",
      orientation: "portrait",
      showSeal: true,
      logoSize: "large",
      watermark: { kind: "text", text: "ORIGINAL", angle: 90, layout: "tiled" },
    });
  });

  it("read a design saved before typefaces and paper existed as the standard ones", async () => {
    const created = CertificateTemplateSummarySchema.parse(
      (
        await api()
          .post("/api/v1/certificates/templates")
          .set("Cookie", admin)
          .send({ name: "From before", expiresAfterDays: null })
          .expect(201)
      ).body,
    );
    // As the first designer stored it: none of the newer fields.
    await fixture.owner.certificateTemplate.update({
      where: { id: created.id },
      data: {
        design: {
          style: "classic",
          accentColor: null,
          heading: "Certificate of completion",
          intro: "This certifies that",
          completion: "has completed",
          closing: "",
          signatories: [],
          showLogo: true,
          showIssuer: true,
          showVerificationCode: true,
        },
      },
    });

    const list = await api()
      .get("/api/v1/certificates/templates")
      .set("Cookie", admin)
      .expect(200);
    const read = (list.body as { id: string; design: unknown }[]).find(
      (template) => template.id === created.id,
    );
    expect(read?.design).toMatchObject({
      style: "classic",
      titleFont: "brand",
      nameFont: "brand",
      backgroundColor: null,
      pattern: "none",
      orientation: "landscape",
      showSeal: false,
      logoSize: "medium",
      watermark: { kind: "none" },
    });
  });

  it("are refused a watermark that would drown the certificate", async () => {
    await api()
      .post("/api/v1/certificates/templates")
      .set("Cookie", admin)
      .send({
        name: "Too loud",
        expiresAfterDays: null,
        design: {
          ...DEFAULT_CERTIFICATE_DESIGN,
          watermark: {
            ...DEFAULT_CERTIFICATE_DESIGN.watermark,
            kind: "text",
            opacity: 90,
          },
        },
      })
      .expect(422);
  });

  it("are refused a design that does not hold together", async () => {
    await api()
      .post("/api/v1/certificates/templates")
      .set("Cookie", admin)
      .send({
        name: "Too many signatures",
        expiresAfterDays: null,
        design: {
          ...DEFAULT_CERTIFICATE_DESIGN,
          accentColor: "green",
          signatories: [
            { name: "A", role: "" },
            { name: "B", role: "" },
            { name: "C", role: "" },
          ],
        },
      })
      .expect(422);
  });

  it("are refused a nonsense lifetime", async () => {
    await api()
      .post("/api/v1/certificates/templates")
      .set("Cookie", admin)
      .send({ name: "Forever and a day", expiresAfterDays: 0 })
      .expect(422);
  });

  it("are managed by administrators, not learners", async () => {
    await api().get("/api/v1/certificates/templates").set("Cookie", learner).expect(403);
    await api()
      .post("/api/v1/certificates/templates")
      .set("Cookie", learner)
      .send({ name: "Mine", expiresAfterDays: null })
      .expect(403);
  });

  it("are refused while certificates are switched off", async () => {
    const existing = (
      await api()
        .post("/api/v1/certificates/templates")
        .set("Cookie", admin)
        .send({ name: "Made while on", expiresAfterDays: null })
        .expect(201)
    ).body as { id: string };

    await fixture.owner.tenant.update({
      where: { id: fixture.tenantId },
      data: { featuresDisabled: ["certificates"] },
    });
    try {
      const created = await api()
        .post("/api/v1/certificates/templates")
        .set("Cookie", admin)
        .send({ name: "Made while off", expiresAfterDays: null })
        .expect(403);
      expect(created.body.code).toBe("FEATURE_OFF");

      await api()
        .patch(`/api/v1/certificates/templates/${existing.id}`)
        .set("Cookie", admin)
        .send({ name: "Renamed while off", expiresAfterDays: null })
        .expect(403);
    } finally {
      await fixture.owner.tenant.update({
        where: { id: fixture.tenantId },
        data: { featuresDisabled: [] },
      });
    }
  });

  it("can be chosen for a course", async () => {
    const template = (
      await api()
        .post("/api/v1/certificates/templates")
        .set("Cookie", admin)
        .send({ name: "Course certificate", expiresAfterDays: null })
        .expect(201)
    ).body as { id: string };

    const course = await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", admin)
      .send({ certificateTemplateId: template.id })
      .expect(200);
    expect(course.body.certificateTemplateId).toBe(template.id);
  });

  it("cannot be borrowed from another organisation", async () => {
    // Northwind's, from the seed: it exists, so the foreign key would take it.
    const theirs = await fixture.owner.certificateTemplate.findFirstOrThrow({
      where: { tenantId: { not: fixture.tenantId } },
      select: { id: true },
    });

    const response = await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", admin)
      .send({ certificateTemplateId: theirs.id })
      .expect(422);
    expect(response.body.fieldErrors).toEqual({
      certificateTemplateId: ["That certificate template no longer exists."],
    });

    await api()
      .patch(`/api/v1/certificates/templates/${theirs.id}`)
      .set("Cookie", admin)
      .send({ name: "Taken over", expiresAfterDays: null })
      .expect(404);
  });
});
