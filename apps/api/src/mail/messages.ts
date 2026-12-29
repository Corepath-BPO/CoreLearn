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
 * Confirming the address somebody signed up with. Following its link proves
 * the address is theirs; CoreLearn's staff then approve the request, and
 * `signupApproved` says so (DECISIONS 230).
 */
export function signupConfirmation(input: {
  organisationName: string;
  address: string;
  link: string;
  expiresAt: Date;
  date: DateFormat;
}): Message {
  return {
    subject: `Confirm your email to set up ${input.organisationName}`,
    title: "Confirm your email",
    lines: [
      `You asked to set up ${input.organisationName} on CoreLearn, at ${input.address}.`,
      `Confirm it was you and we will review the request. You will get another email as soon as the organisation is ready. The link works until ${input.date(input.expiresAt)}.`,
    ],
    action: { label: "Confirm my email", href: input.link },
    reason:
      "You're getting this because somebody signed up with this address. If it wasn't you, ignore it and nothing will be created.",
  };
}

/** The request was approved: the organisation exists and they can sign in. */
export function signupApproved(input: {
  organisationName: string;
  address: string;
  link: string;
}): Message {
  return {
    subject: `${input.organisationName} is ready on CoreLearn`,
    title: "Your organisation is ready",
    lines: [
      `We have approved your request and set up ${input.organisationName} at ${input.address}.`,
      "Sign in with this email address and the password you chose when you signed up. You are its administrator, and can invite everybody else from there.",
    ],
    action: { label: "Sign in", href: input.link },
    reason:
      "You're getting this because you asked to set up this organisation on CoreLearn.",
  };
}

/** The request was turned down. Says so plainly, and not why: the note is staff's own. */
export function signupRejected(input: { organisationName: string }): Message {
  return {
    subject: `About your request to set up ${input.organisationName}`,
    title: "We could not approve your request",
    lines: [
      `Thank you for asking to set up ${input.organisationName} on CoreLearn. We are not able to approve the request as it stands, so no organisation has been created and the details you gave have not been kept as an account.`,
      "If you think this is a mistake, reply to the person at CoreLearn you have been dealing with, or sign up again.",
    ],
    action: null,
    reason:
      "You're getting this because you asked to set up this organisation on CoreLearn.",
  };
}

/** To the staff who review sign-ups: one is waiting. */
export function signupWaiting(input: {
  organisationName: string;
  address: string;
  requester: string;
  link: string;
}): Message {
  return {
    subject: `Sign-up waiting for review: ${input.organisationName}`,
    title: "A sign-up is waiting for review",
    lines: [
      `${input.requester} has asked to set up ${input.organisationName} at ${input.address}, and has confirmed their email address.`,
      "Nothing is created until somebody approves it in the console.",
    ],
    action: { label: "Review sign-ups", href: input.link },
    reason:
      "You're getting this because your CoreLearn staff account can review sign-ups.",
  };
}

/** A new member of CoreLearn's staff, or one sent their link again. */
export function staffInvitation(input: {
  inviterName: string | null;
  roleLabel: string;
  link: string;
  expiresAt: Date;
  date: DateFormat;
}): Message {
  const who = input.inviterName ?? "CoreLearn";
  return {
    subject: "Set up your CoreLearn console account",
    title: "You have a console account",
    lines: [
      `${who} has given you a CoreLearn staff account, as ${input.roleLabel}. The console is where CoreLearn's own team looks after the organisations that use it.`,
      `Choose a password to finish setting it up. The link works until ${input.date(input.expiresAt)}, and only once.`,
    ],
    action: { label: "Choose a password", href: input.link },
    reason:
      "You're getting this because a CoreLearn staff account was made for this address. If you weren't expecting it, ignore it and the account stays unusable.",
  };
}

/** Somebody signed in to a staff account from a browser it had not used before. */
export function staffNewSignIn(input: {
  when: string;
  userAgent: string | null;
  ip: string | null;
}): Message {
  return {
    subject: "New sign-in to your CoreLearn console account",
    title: "A new sign-in to your account",
    lines: [
      `Your CoreLearn staff account was signed in to on ${input.when}, from a browser it has not used before.`,
      `Browser: ${input.userAgent ?? "not given"}. Address: ${input.ip ?? "not given"}.`,
      "If this was you, there is nothing to do. If it was not, change your password and move two-factor to a new device from Your security in the console, and tell a super admin.",
    ],
    action: { label: "Open Your security", href: "/security" },
    reason:
      "You're getting this because every sign-in to a staff account from a new browser is reported to its owner.",
  };
}

export function staffPasswordReset(input: { link: string }): Message {
  return {
    subject: "Reset your CoreLearn console password",
    title: "Reset your password",
    lines: [
      "Somebody asked to reset the password for your CoreLearn staff account. If it was you, choose a new one below.",
      "The link works for one hour, and only once.",
    ],
    action: { label: "Choose a new password", href: input.link },
    reason:
      "If you didn't ask for this, you can ignore it — your password stays the same until the link is used.",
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

/**
 * For a course's certificate or a path's, so it says "the training".
 *
 * Sent only in the days in which finishing again gives a new one straight away
 * (DECISIONS 325). An administrator has to reopen a finished course first (233).
 * All on the first line, which is the one the in-app notification shows.
 */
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
      `Your certificate for ${input.title} expires on ${input.date(input.expiresAt)}. To get a new one, finish the training again before then. Your administrator can reopen it for you.`,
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

/** To an organisation's administrators, when CoreLearn's staff move it to a new address. */
export function organisationAddressChanged(input: {
  organisationName: string;
  oldHost: string;
  newHost: string;
  link: string;
}): Message {
  return {
    subject: `${input.organisationName} has a new address`,
    title: "Your address has changed",
    lines: [
      `${input.organisationName} is now at ${input.newHost}. The old address, ${input.oldHost}, no longer works.`,
      "Everybody has been signed out and signs in again at the new address, with the same email and password. Bookmarks and links in older emails need updating, and any invitation not yet accepted needs sending again.",
    ],
    action: { label: "Go to the new address", href: input.link },
    reason:
      "You are getting this because you are an administrator of this organisation. If you did not expect the change, reply to CoreLearn support.",
  };
}

/** To the new owner and the one before, when CoreLearn's staff transfer an organisation. */
export function ownershipTransferred(input: {
  organisationName: string;
  newOwnerName: string;
  isNewOwner: boolean;
}): Message {
  return {
    subject: `${input.organisationName} has a new owner`,
    title: input.isNewOwner ? "You are now the owner" : "Ownership has moved",
    lines: input.isNewOwner
      ? [
          `CoreLearn's staff have made you the owner of ${input.organisationName}.`,
          "The owner is the one who can delete the organisation, export everything in it, and manage its other administrators. Nothing else about your account has changed.",
        ]
      : [
          `CoreLearn's staff have made ${input.newOwnerName} the owner of ${input.organisationName}.`,
          "You are still an administrator. The owner is the one who can delete the organisation and manage its other administrators.",
        ],
    action: { label: "Open settings", href: "/admin/settings" },
    reason:
      "You are getting this because ownership of your organisation changed. If you did not expect it, reply to CoreLearn support.",
  };
}
