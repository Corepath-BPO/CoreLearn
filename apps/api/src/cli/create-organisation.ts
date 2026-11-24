import "reflect-metadata";

import { createHash, randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { NestFactory } from "@nestjs/core";
import { EmailSchema, SlugSchema } from "@corelearn/contracts";
import { createOwnerClient } from "@corelearn/database";

import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  ORGANISATION_DEFAULTS,
} from "../tenancy/organisation-defaults.js";

/*
 * Creates an organisation and invites its first administrator.
 *
 *   pnpm --filter @corelearn/api org:create -- \
 *     --slug corepath --name "Corepath BPO" --admin you@example.com
 *
 * There is no screen for this, because there is nobody to show it to: every
 * screen belongs to an organisation, and this is how one comes to exist. The
 * organisation row is written as the database owner — the application role
 * may not create tenants, by design. Everything after that goes through the
 * API's own services inside the new organisation's context, so the admin is
 * invited exactly as an admin would invite anybody: a person with no password
 * yet, an invitation, and the invitation email, sent now by whichever
 * MAIL_TRANSPORT this process is given (Mailpit locally, unless told graph).
 *
 * The admin chooses their own name and password by following the link. This
 * command never sees either.
 */

const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, "../../../../.env") });

// The queue is not started here; the one email is sent directly, below.
process.env.JOBS_ENABLED = "false";

const INVITE_VALID_DAYS = 14;
const DAY_MS = 86_400_000;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main(): Promise<void> {
  // pnpm 11 hands the script its `--` separator too.
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    args: argv[0] === "--" ? argv.slice(1) : argv,
    options: {
      slug: { type: "string" },
      name: { type: "string" },
      admin: { type: "string" },
    },
  });

  const slug = SlugSchema.safeParse(values.slug?.trim());
  const email = EmailSchema.safeParse(values.admin?.trim().toLowerCase());
  const name = values.name?.trim() ?? "";

  if (!slug.success)
    fail("--slug must be lowercase letters, digits and hyphens: corepath");
  if (!email.success) fail("--admin must be an email address.");
  if (name.length === 0) fail('--name is the organisation\'s name: "Corepath BPO".');

  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl)
    fail("DATABASE_URL is not set; creating an organisation needs the owner role.");

  const owner = createOwnerClient({ connectionString: ownerUrl });
  let tenant: { id: string; slug: string; name: string };
  try {
    if (
      await owner.tenant.findUnique({ where: { slug: slug.data }, select: { id: true } })
    ) {
      fail(`There is already an organisation at "${slug.data}".`);
    }
    tenant = await owner.tenant.create({
      data: { name, slug: slug.data, ...ORGANISATION_DEFAULTS },
      select: { id: true, slug: true, name: true },
    });
    const template = await owner.certificateTemplate.create({
      data: { tenantId: tenant.id, ...DEFAULT_CERTIFICATE_TEMPLATE },
      select: { id: true },
    });
    await owner.tenant.update({
      where: { id: tenant.id },
      data: { defaultCertificateTemplateId: template.id },
    });
  } finally {
    await owner.$disconnect();
  }

  // Imported late, so the environment above is in place before the config
  // module parses it.
  const { AppModule } = await import("../app.module.js");
  const { PrismaService } = await import("../prisma/prisma.service.js");
  const { RequestContext } = await import("../tenancy/request-context.js");
  const { NotifyService } = await import("../notify/notify.service.js");
  const { DeliveryService } = await import("../notify/delivery.service.js");

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });

  try {
    const prisma = app.get(PrismaService);
    const notify = app.get(NotifyService);
    const deliveries = app.get(DeliveryService);

    const status = await app
      .get(RequestContext)
      .run({ tenant, session: null }, async () => {
        const inviteId = await prisma.transaction(async (tx) => {
          /*
           * Nameless until they accept, which is where they type it. The
           * invitation names whoever sent it, and the first admin was sent by
           * nobody — blank, it reads "Corepath BPO has set you up", which is
           * the truth.
           */
          const user = await tx.user.create({
            data: {
              tenantId: tenant.id,
              email: email.data,
              firstName: "",
              lastName: "",
              avatarUrl: null,
              passwordHash: null,
              role: "ADMIN",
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

          const invite = await tx.invite.create({
            data: {
              tenantId: tenant.id,
              email: email.data,
              role: "ADMIN",
              invitedById: user.id,
              // Replaced by the token the email carries, when it is sent.
              tokenHash: createHash("sha256")
                .update(randomBytes(32).toString("base64url"))
                .digest("hex"),
              expiresAt: new Date(Date.now() + INVITE_VALID_DAYS * DAY_MS),
            },
            select: { id: true },
          });

          await notify.invitation(tx, { id: invite.id, userId: user.id });
          // The first administrator owns it, from the start.
          await tx.tenant.update({
            where: { id: tenant.id },
            data: { ownerId: user.id },
          });

          return invite.id;
        });

        const delivery = await prisma.scoped.emailDelivery.findFirstOrThrow({
          where: { dedupeKey: `invitation:${inviteId}` },
          select: { id: true },
        });
        return deliveries.deliver(delivery.id, { lastAttempt: true });
      });

    console.log(`Created "${tenant.name}" at "${tenant.slug}" (${tenant.id}).`);
    console.log(
      `Invited ${email.data} as its administrator. Invitation email: ${status}.`,
    );
    if (status !== "SENT") process.exitCode = 1;
  } finally {
    await app.close();
  }
}

await main();
