import "reflect-metadata";

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { NestFactory } from "@nestjs/core";
import { InviteStaffRequestSchema, STAFF_ROLE_LABEL } from "@corelearn/contracts";

/*
 * Creates a member of CoreLearn's own staff and emails them the link to
 * choose a password.
 *
 *   pnpm --filter @corelearn/api staff:create -- \
 *     --email you@example.com --first Ada --last Lovelace
 *
 * This is how the first super admin comes to exist: the console's Staff page
 * invites everybody after that, and needs somebody signed in to do it. The
 * role defaults to SUPER_ADMIN for that reason; pass --role MANAGER or
 * --role VIEWER for anybody else.
 *
 * It goes through the same service the console uses, so the account, the
 * record of it and the email are exactly what an invitation there produces.
 * The email is sent by whichever MAIL_TRANSPORT this process is given. The
 * password is chosen by the person following the link; this command never
 * sees one. Run it again with --resend for somebody who has not yet set theirs
 * and has lost the email.
 *
 * And with --reset-two-factor for somebody who has lost their phone and their
 * recovery codes when no super admin is left to reset it from the console:
 * it forgets their authenticator, so they set one up at their next sign-in.
 * Their password still stands between this and their account.
 */

const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, "../../../../.env") });

// Nothing here is queued; the one email is sent directly.
process.env.JOBS_ENABLED = "false";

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
      email: { type: "string" },
      first: { type: "string" },
      last: { type: "string" },
      role: { type: "string" },
      resend: { type: "boolean" },
      "reset-two-factor": { type: "boolean" },
    },
  });

  // Somebody who is already on the staff is found by their address alone.
  const existingOnly = Boolean(values.resend) || Boolean(values["reset-two-factor"]);
  const input = InviteStaffRequestSchema.safeParse({
    email: values.email?.trim().toLowerCase(),
    firstName: values.first ?? (existingOnly ? "-" : ""),
    lastName: values.last ?? (existingOnly ? "-" : ""),
    role: (values.role ?? "SUPER_ADMIN").trim().toUpperCase(),
  });
  if (!input.success) {
    fail(
      [
        "Usage: staff:create --email you@example.com --first Ada --last Lovelace [--role SUPER_ADMIN|MANAGER|VIEWER]",
        "       staff:create --email you@example.com --resend",
        "       staff:create --email you@example.com --reset-two-factor",
        ...input.error.issues.map(
          (issue) => `  --${String(issue.path[0] ?? "")}: ${issue.message}`,
        ),
      ].join("\n"),
    );
  }

  // Imported late, so the environment above is in place before the config
  // module parses it.
  const { AppModule } = await import("../app.module.js");
  const { PrismaService } = await import("../prisma/prisma.service.js");
  const { StaffService } = await import("../console/staff.service.js");

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });

  try {
    const staff = app.get(StaffService);
    const role = STAFF_ROLE_LABEL[input.data.role];

    const existing = await app.get(PrismaService).console((tx) =>
      tx.staff.findUnique({
        where: { email: input.data.email },
        select: { id: true, status: true },
      }),
    );

    if (values["reset-two-factor"]) {
      if (!existing) fail(`${input.data.email} is not on the staff.`);
      await staff.resetTwoFactor(existing.id, null);
      console.log(
        `Reset two-factor sign-in for ${input.data.email}. They are signed out, and set it up again the next time they sign in.`,
      );
      return;
    }

    let emailed: boolean;
    if (existing) {
      if (!values.resend) {
        fail(
          `${input.data.email} is already on the staff (${existing.status.toLowerCase()}). Pass --resend to send their link again.`,
        );
      }
      if (existing.status !== "INVITED") {
        fail(
          `${input.data.email} has already set up their account. They can use "Forgot your password?" on the console's sign-in page.`,
        );
      }
      ({ emailed } = await staff.resendFromCommandLine(existing.id));
      console.log(`Sent ${input.data.email} a new link.`);
    } else {
      ({ emailed } = await staff.invite(input.data, null));
      console.log(`Created ${input.data.email} as ${role}.`);
    }

    console.log(
      emailed
        ? "The email with their link to choose a password has been sent."
        : "The email could NOT be sent. Fix the mail settings and run this again with --resend.",
    );
    if (!emailed) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
