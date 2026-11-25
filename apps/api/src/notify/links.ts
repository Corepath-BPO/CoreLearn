import { type Env } from "../config/env.js";

/**
 * This organisation's app, as an absolute origin with no trailing slash.
 *
 * WEBAPP_URL with `{tenant}` replaced by the slug, so an email to Northwind
 * links to Northwind's address and an invitation lands somebody on their own
 * organisation's sign-in page — which is the only one their account works on.
 */
export function appUrlFor(env: Pick<Env, "WEBAPP_URL">, tenantSlug: string): string {
  return env.WEBAPP_URL.replaceAll("{tenant}", encodeURIComponent(tenantSlug)).replace(
    /\/+$/,
    "",
  );
}

/**
 * Dates as a person reads them in an email: "24 October 2026".
 *
 * In the installation's time zone, because the organisation has none of its
 * own yet; a due date at midnight UTC would otherwise read as the day before
 * for everybody west of Greenwich.
 */
export function dateFormatFor(timeZone: string): (date: Date) => string {
  const format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  });
  return (date) => format.format(date);
}

/** "24 October 2026, 14:05", in the installation's time zone. */
export function dateTimeFormatFor(timeZone: string): (date: Date) => string {
  const format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
    timeZoneName: "short",
  });
  return (date) => format.format(date);
}

/**
 * ISO week, as `2026-W43`.
 *
 * The reminder that repeats — overdue — repeats at most once per one of
 * these, which is what its dedupe key is built from.
 */
export function isoWeek(date: Date): string {
  const day = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  // Thursday decides the year an ISO week belongs to.
  const weekday = day.getUTCDay() === 0 ? 7 : day.getUTCDay();
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${String(day.getUTCFullYear())}-W${String(week).padStart(2, "0")}`;
}

/** `2026-10-24`, for keys that should change when a date does. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
