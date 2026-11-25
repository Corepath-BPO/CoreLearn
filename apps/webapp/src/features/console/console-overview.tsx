"use client";

import Link from "next/link";
import {
  useConsoleAudit,
  useConsoleOverview,
  useConsoleSession,
} from "@corelearn/api-client";
import { hasStaffPermission, type ConsoleOrganisation } from "@corelearn/contracts";

import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatCount, formatRelativeDay } from "@corelearn/ui/lib/format";

import {
  ConsoleError,
  ConsoleHeader,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

/**
 * The first thing staff see: how much there is, and what is waiting for them.
 *
 * The banner comes before the numbers because it is the only thing on the
 * page that asks for anything.
 */
export function ConsoleOverview() {
  const overview = useConsoleOverview();
  const session = useConsoleSession();
  const canSeeActivity = hasStaffPermission(session.data, "audit:view");

  return (
    <>
      <ConsoleHeader
        title="Overview"
        description="Every organisation on CoreLearn, at a glance."
      />

      {overview.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
          {[0, 1, 2, 3].map((tile) => (
            <Skeleton key={tile} className="h-28 rounded-card" />
          ))}
        </div>
      ) : overview.error ? (
        <ConsoleError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <>
          {overview.data.signups.pending > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-warning-foreground/25 bg-warning-soft px-5 py-4 text-warning-foreground">
              <div>
                <p className="text-base font-semibold">
                  {overview.data.signups.pending === 1
                    ? "1 sign-up is waiting for review"
                    : `${formatCount(overview.data.signups.pending)} sign-ups are waiting for review`}
                </p>
                <p className="text-sm">Nothing is created until somebody approves it.</p>
              </div>
              <Link
                href={consoleHref("/signups")}
                className="inline-flex min-h-11 items-center rounded-lg bg-foreground px-4 font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Review sign-ups
              </Link>
            </div>
          ) : null}

          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Organisations"
              value={overview.data.organisations.total}
              detail={`${formatCount(overview.data.organisations.active)} active · ${formatCount(overview.data.organisations.suspended)} suspended`}
            />
            <Stat
              label="New in the last 30 days"
              value={overview.data.organisations.newLast30Days}
              detail={
                overview.data.organisations.newLast30Days === 1
                  ? "organisation created"
                  : "organisations created"
              }
            />
            <Stat
              label="People"
              value={overview.data.users.total}
              detail={`${formatCount(overview.data.users.active)} with an active account`}
            />
            <Stat
              label="Courses"
              value={overview.data.courses.total}
              detail={`${formatCount(overview.data.courses.published)} published · ${formatCount(overview.data.enrollments)} enrollments`}
            />
          </dl>

          <div className="flex flex-wrap items-start gap-6">
            <Panel className="min-w-0 flex-[3_1_420px] overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4">
                <h2 className="text-[17px] font-semibold">Newest organisations</h2>
                <Link
                  href={consoleHref("/organisations")}
                  className="text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
                >
                  See all
                </Link>
              </div>
              {overview.data.recentOrganisations.length === 0 ? (
                <p className="border-t border-border px-5 py-6 text-muted-foreground">
                  No organisations yet. The first appears here when a sign-up is approved.
                </p>
              ) : (
                <NewestTable rows={overview.data.recentOrganisations} />
              )}
            </Panel>

            {canSeeActivity ? <RecentActivity /> : null}
          </div>
        </>
      )}
    </>
  );
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div className="rounded-card border border-border bg-card p-5">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="font-display text-4xl leading-tight font-bold tabular-nums">
        {formatCount(value)}
      </dd>
      <dd className="text-[13px] text-muted-foreground">{detail}</dd>
    </div>
  );
}

function NewestTable({ rows }: { rows: readonly ConsoleOrganisation[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-sm">
        <thead>
          <tr className="bg-muted text-left text-muted-foreground">
            <th scope="col" className="px-5 py-2.5 font-semibold">
              Organisation
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Owner
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              People
            </th>
            <th scope="col" className="px-5 py-2.5 font-semibold">
              Created
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <td className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={consoleHref(`/organisations/${row.id}`)}
                    className="font-semibold text-primary-strong underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                  {row.status === "SUSPENDED" ? <Pill tone="bad">Suspended</Pill> : null}
                </div>
                <div className="text-[13px] text-muted-foreground">
                  {new URL(row.url).host}
                </div>
              </td>
              <td className="px-3 py-3">{row.owner?.name ?? "Nobody yet"}</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatCount(row.activeUsers)}
              </td>
              <td className="px-5 py-3 text-muted-foreground">
                {formatRelativeDay(new Date(row.createdAt))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecentActivity() {
  const audit = useConsoleAudit({ period: "all", pageSize: 25 });

  return (
    <Panel className="flex min-w-0 flex-[2_1_300px] flex-col gap-3.5 px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Recent staff activity</h2>
        <Link
          href={consoleHref("/audit")}
          className="text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
        >
          Audit log
        </Link>
      </div>
      {audit.isPending ? (
        <div className="space-y-3" aria-busy>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : audit.error ? (
        <p className="text-sm text-muted-foreground">{audit.error.message}</p>
      ) : audit.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing yet. Approvals, suspensions and staff changes are listed here.
        </p>
      ) : (
        <ul className="flex flex-col gap-3.5 text-sm">
          {audit.data.items.slice(0, 8).map((event) => (
            <li key={event.id}>
              <p className="text-pretty">{event.summary}</p>
              <p className="text-[13px] text-muted-foreground">
                {event.staffEmail} · {formatRelativeDay(new Date(event.createdAt))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
