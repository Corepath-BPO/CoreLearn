import { type Message } from "./render.js";

/**
 * What each email says.
 *
 * Plain functions of plain data, so every one can be read and tested without
 * a database. The voice is the app's: say what happened and what to do,
 * no exclamation marks, no apologies, and never more than the person needs to
 * decide whether to click.
 *
 * Each `reason` is honest about why it arrived. The ones a person can turn
 * off say where; the two they cannot — an invitation, a reset they or
 * somebody asked for — say what to do if it was not expected.
 */

const SETTINGS =
  "You can choose which emails you get in Settings, under “Email me when”.";

export type DateFormat = (date: Date) => string;

export function invitation(input: {
  productName: string;
  organisationName: string;
  inviterName: string | null;
  link: string;
  expiresAt: Date;
  date: DateFormat;
}): Message {
  const who = input.inviterName ?? input.organisationName;
  const org = input.organisationName;
  /*
   * An organisation that has not named its platform shows its own name as the
   * product, and an invitation from nobody in particular — the first admin's
   * — is from the organisation. Said plainly, those would be one name three
   * times in a sentence.
   */
  const sameName = input.productName === org;
  const opening =
    input.inviterName === null
      ? sameName
        ? `${org} has set you up with an account for its training.`
        : `${org} has set you up with an account on ${input.productName}, where it runs its training.`
      : sameName
        ? `${who} has set you up with an account for ${org}'s training.`
        : `${who} has set you up with an account on ${input.productName}, where ${org} runs its training.`;

  return {
    subject: `You're invited to ${input.productName}`,
    title: `Join ${input.productName}`,
    lines: [
      opening,
      `Choose a password to get started. The link works until ${input.date(input.expiresAt)}.`,
    ],
    action: { label: "Accept the invitation", href: input.link },
    reason: `You're getting this because ${who} invited this address. If you weren't expecting it, you can ignore it and nothing will happen.`,
  };
}

/**
 * The one email sent before there is an organisation: confirming the address
 * somebody signed up with. Following its link creates the organisation.
 */
export function signupConfirmation(input: {
  organisationName: string;
  address: string;
  link: string;
  expiresAt: Date;
  date: DateFormat;
}): Message {
  return {
    subject: `Confirm your email to create ${input.organisationName}`,
    title: "Confirm your email",
    lines: [
      `You asked to set up ${input.organisationName} on CoreLearn, at ${input.address}.`,
      `Confirm it was you, and the organisation is created with you as its administrator. The link works until ${input.date(input.expiresAt)}.`,
    ],
    action: { label: "Create my organisation", href: input.link },
    reason:
      "You're getting this because somebody signed up with this address. If it wasn't you, ignore it and nothing will be created.",
  };
}

export function passwordReset(input: { productName: string; link: string }): Message {
  return {
    subject: `Reset your ${input.productName} password`,
    title: "Reset your password",
    lines: [
      "Somebody asked to reset the password for this account. If it was you, choose a new one below.",
      "The link works for one hour, and only once.",
    ],
    action: { label: "Choose a new password", href: input.link },
    reason:
      "If you didn't ask for this, you can ignore it — your password stays the same until the link is used.",
  };
}

export function courseAssigned(input: {
  courseTitle: string;
  courseSlug: string;
  dueAt: Date | null;
  date: DateFormat;
}): Message {
  return {
    subject: `New course: ${input.courseTitle}`,
    title: `You've been enrolled on ${input.courseTitle}`,
    lines: [
      input.dueAt
        ? `It's due by ${input.date(input.dueAt)}.`
        : "There's no due date, so take it at your own pace.",
    ],
    action: { label: "Open the course", href: `/courses/${input.courseSlug}` },
    reason: `You're getting this because a course was assigned to you. ${SETTINGS}`,
  };
}

export function workMarked(input: {
  title: string;
  courseTitle: string;
  courseSlug: string;
  outcome: "GRADED" | "NEEDS_REVISION" | "MARKED";
}): Message {
  const lines: Record<typeof input.outcome, string> = {
    GRADED: `Your work on “${input.title}” in ${input.courseTitle} has been marked. The feedback is waiting for you.`,
    NEEDS_REVISION: `Your work on “${input.title}” in ${input.courseTitle} has come back with a request to revise it. The feedback says what to change.`,
    MARKED: `Your written answers in “${input.title}” in ${input.courseTitle} have been marked, and your result is in.`,
  };
  return {
    subject:
      input.outcome === "NEEDS_REVISION"
        ? `Revise and resend: ${input.title}`
        : `Marked: ${input.title}`,
    title:
      input.outcome === "NEEDS_REVISION"
        ? "Your work needs another pass"
        : "Your work has been marked",
    lines: [lines[input.outcome]],
    action: { label: "See the feedback", href: `/courses/${input.courseSlug}` },
    reason: `You're getting this because somebody marked your work. ${SETTINGS}`,
  };
}

export function certificateEarned(input: {
  courseTitle: string;
  certificateId: string;
}): Message {
  return {
    subject: `Certificate earned: ${input.courseTitle}`,
    title: "You've earned a certificate",
    lines: [
      `You finished ${input.courseTitle}. Your certificate is ready to view and download.`,
    ],
    action: {
      label: "View your certificate",
      href: `/certificates/${input.certificateId}`,
    },
    reason: `You're getting this because you earned a certificate. ${SETTINGS}`,
  };
}

export function dueSoon(input: {
  courseTitle: string;
  courseSlug: string;
  dueAt: Date;
  minutesLeft: number;
  date: DateFormat;
}): Message {
  return {
    subject: `Due ${input.date(input.dueAt)}: ${input.courseTitle}`,
    title: `${input.courseTitle} is due soon`,
    lines: [
      `It's due by ${input.date(input.dueAt)}${
        input.minutesLeft > 0
          ? `, with about ${duration(input.minutesLeft)} left to go`
          : ""
      }.`,
    ],
    action: { label: "Pick up where you left off", href: `/courses/${input.courseSlug}` },
    reason: `You're getting this because a course of yours is due soon. ${SETTINGS}`,
  };
}

export function overdue(input: {
  courseTitle: string;
  courseSlug: string;
  dueAt: Date;
  minutesLeft: number;
  date: DateFormat;
}): Message {
  return {
    subject: `Overdue: ${input.courseTitle}`,
    title: `${input.courseTitle} is overdue`,
    lines: [
      `It was due by ${input.date(input.dueAt)}${
        input.minutesLeft > 0
          ? `, and there's about ${duration(input.minutesLeft)} left`
          : ""
      }. Finishing it still counts.`,
    ],
    action: { label: "Finish the course", href: `/courses/${input.courseSlug}` },
    reason: `You're getting this because a course of yours is past its due date. We'll remind you at most once a week. ${SETTINGS}`,
  };
}

export function certificateExpiring(input: {
  title: string;
  certificateId: string;
  expiresAt: Date;
  date: DateFormat;
}): Message {
  return {
    subject: `Expires ${input.date(input.expiresAt)}: ${input.title}`,
    title: "A certificate of yours is about to expire",
    lines: [
      `Your certificate for ${input.title} expires on ${input.date(input.expiresAt)}. Taking the course again renews it.`,
    ],
    action: {
      label: "View the certificate",
      href: `/certificates/${input.certificateId}`,
    },
    reason: `You're getting this because your organisation reminds people before a certificate lapses. ${SETTINGS}`,
  };
}

export function weeklySummary(input: {
  minutesThisWeek: number;
  goalMinutes: number;
  inProgress: { title: string; percent: number }[];
  dueSoon: { title: string; dueAt: Date }[];
  date: DateFormat;
}): Message {
  const metGoal = input.minutesThisWeek >= input.goalMinutes;
  const lines = [
    input.minutesThisWeek === 0
      ? `You didn't log any learning last week. Your goal is ${duration(input.goalMinutes)} a week.`
      : `You spent ${duration(input.minutesThisWeek)} learning last week${
          metGoal
            ? `, which meets your ${duration(input.goalMinutes)} goal.`
            : `, against a goal of ${duration(input.goalMinutes)}.`
        }`,
  ];

  if (input.inProgress.length > 0) {
    lines.push(
      `In progress: ${input.inProgress
        .slice(0, 3)
        .map((course) => `${course.title} (${String(course.percent)}%)`)
        .join(", ")}.`,
    );
  }

  if (input.dueSoon.length > 0) {
    lines.push(
      `Coming up: ${input.dueSoon
        .slice(0, 3)
        .map((course) => `${course.title}, due ${input.date(course.dueAt)}`)
        .join("; ")}.`,
    );
  }

  return {
    subject: metGoal ? "Your week: goal met" : "Your week in learning",
    title: "Your week in learning",
    lines,
    action: { label: "Open my learning", href: "/learning" },
    reason: `You're getting this weekly summary because it's switched on for you. ${SETTINGS}`,
  };
}

function duration(minutes: number): string {
  if (minutes < 60) return `${String(minutes)} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const h = `${String(hours)} hour${hours === 1 ? "" : "s"}`;
  return rest === 0 ? h : `${h} ${String(rest)} min`;
}
