"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useId, useState } from "react";
import {
  useConsoleClient,
  useConsoleOrganisations,
  useConsolePeople,
  useConsolePerson,
  useConsoleSession,
  usePersonAction,
  type PersonAction,
} from "@corelearn/api-client";
import {
  hasStaffPermission,
  PERSON_ROLE_LABEL,
  PERSON_STATUS_LABEL,
  type ConsolePeopleListQuery,
  type ConsolePerson,
  type ConsolePersonDetail,
  type PersonRoleFilter,
  type PersonSort,
  type PersonStatus,
  type SortDirection,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import {
  formatCount,
  formatRelativeDay,
  formatShortDate,
} from "@corelearn/ui/lib/format";

import {
  ExportButton,
  Pager,
  SELECT_CLASS,
  SortHeading,
  type PageSize,
} from "@/features/console/console-lists";
import { problemOf } from "@/features/console/console-organisation";
import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

const nameOf = (person: Pick<ConsolePerson, "name" | "email">) =>
  person.name === person.email ? "Not accepted yet" : person.name;

/**
 * Everybody with an account, in every organisation: found by name or
 * address, and helped back in from here.
 */
export function ConsolePeople() {
  const session = useConsoleSession();
  const client = useConsoleClient();
  const params = useSearchParams();

  const [search, setSearch] = useState("");
  const [organisationId, setOrganisationId] = useState(params.get("organisation") ?? "");
  const [role, setRole] = useState<PersonRoleFilter | "">("");
  const [status, setStatus] = useState<PersonStatus | "">("");
  const [sort, setSort] = useState<PersonSort>("name");
  const [dir, setDir] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [open, setOpen] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());
  const searchId = useId();
  const organisationFieldId = useId();
  const roleId = useId();
  const statusId = useId();

  const filters: ConsolePeopleListQuery = {
    ...(deferredSearch.length > 0 ? { search: deferredSearch } : {}),
    ...(organisationId ? { organisationId } : {}),
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    sort,
    dir,
  };
  const people = useConsolePeople({ ...filters, page, pageSize });
  // The first hundred by name, for the filter. Somebody after that is found by searching.
  const organisations = useConsoleOrganisations({
    sort: "name",
    dir: "asc",
    pageSize: 100,
  });

  const rows = people.data?.items ?? [];
  const total = people.data?.total ?? 0;
  const filtered =
    deferredSearch.length > 0 || organisationId !== "" || role !== "" || status !== "";
  const canManage = hasStaffPermission(session.data, "people:manage");
  const canSeeOrganisations = hasStaffPermission(session.data, "organisation:view");

  const sortBy = (column: PersonSort) => {
    if (column === sort) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(column);
      setDir(column === "lastActiveAt" || column === "createdAt" ? "desc" : "asc");
    }
    setPage(1);
  };
  const filter = <T,>(set: (value: T) => void) => {
    return (value: T) => {
      set(value);
      setPage(1);
      setOpen(null);
    };
  };

  return (
    <>
      <ConsoleHeader
        title="People"
        description="Everybody with an account, in every organisation. Find somebody who has written in, see where they belong, and help them get back in."
        actions={<ExportButton fetchFile={() => client.people.export(filters)} />}
      />

      <Panel
        aria-label="Find people"
        className="flex flex-wrap items-end gap-3.5 px-5 py-4"
      >
        <div className="flex min-w-0 flex-[2_1_260px] flex-col gap-1.5">
          <Label htmlFor={searchId}>Search by name or email</Label>
          <Input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => {
              filter(setSearch)(event.target.value);
            }}
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_170px] flex-col gap-1.5">
          <Label htmlFor={organisationFieldId}>Organisation</Label>
          <select
            id={organisationFieldId}
            className={SELECT_CLASS}
            value={organisationId}
            onChange={(event) => {
              filter(setOrganisationId)(event.target.value);
            }}
          >
            <option value="">All organisations</option>
            {(organisations.data?.items ?? []).map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
            {organisationId &&
            !(organisations.data?.items ?? []).some(
              (entry) => entry.id === organisationId,
            ) ? (
              <option value={organisationId}>
                {rows[0]?.organisation.name ?? "The chosen organisation"}
              </option>
            ) : null}
          </select>
        </div>
        <div className="flex min-w-0 flex-[1_1_140px] flex-col gap-1.5">
          <Label htmlFor={roleId}>Role</Label>
          <select
            id={roleId}
            className={SELECT_CLASS}
            value={role}
            onChange={(event) => {
              filter(setRole)(event.target.value as PersonRoleFilter | "");
            }}
          >
            <option value="">Any role</option>
            <option value="ADMIN">Administrator</option>
            <option value="INSTRUCTOR">Instructor</option>
            <option value="LEARNER">Learner</option>
          </select>
        </div>
        <div className="flex min-w-0 flex-[1_1_140px] flex-col gap-1.5">
          <Label htmlFor={statusId}>Status</Label>
          <select
            id={statusId}
            className={SELECT_CLASS}
            value={status}
            onChange={(event) => {
              filter(setStatus)(event.target.value as PersonStatus | "");
            }}
          >
            <option value="">Any status</option>
            <option value="ACTIVE">Active</option>
            <option value="INVITED">Invited</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
        </div>
      </Panel>

      {people.isPending ? (
        <Skeleton className="h-72 w-full rounded-card" aria-busy />
      ) : people.error ? (
        <ConsoleError error={people.error} onRetry={() => void people.refetch()} />
      ) : (
        <Panel className="overflow-hidden">
          <p className="px-5 py-3.5 text-sm text-muted-foreground" role="status">
            {filtered
              ? `${formatCount(total)} ${total === 1 ? "person matches" : "people match"} · `
              : ""}
            {formatCount(people.data.everybody)}{" "}
            {people.data.everybody === 1 ? "person" : "people"} in all
          </p>
          {rows.length === 0 ? (
            <div className="border-t border-border p-8 text-center">
              <h2 className="font-display text-lg">Nobody matches that</h2>
              <p className="mt-1 text-pretty text-muted-foreground">
                Try part of their name, or the part of their email before the @.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-muted-foreground">
                    <SortHeading
                      label="Person"
                      active={sort === "name"}
                      dir={dir}
                      className="pl-5"
                      onSort={() => {
                        sortBy("name");
                      }}
                    />
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Organisation
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Role
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Status
                    </th>
                    <SortHeading
                      label="Last active"
                      active={sort === "lastActiveAt"}
                      dir={dir}
                      onSort={() => {
                        sortBy("lastActiveAt");
                      }}
                    />
                    {/* Named for screen readers; a hidden span here would widen the page. */}
                    <th scope="col" aria-label="Open" className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((person) => (
                    <tr
                      key={person.id}
                      className={
                        open === person.id
                          ? "border-t border-border bg-primary-soft/40"
                          : "border-t border-border"
                      }
                    >
                      <td className="px-5 py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{nameOf(person)}</span>
                          {person.owner ? <Pill tone="info">Owner</Pill> : null}
                        </span>
                        <span className="block text-[13px] text-muted-foreground">
                          {person.email}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          {canSeeOrganisations ? (
                            <Link
                              href={consoleHref(
                                `/organisations/${person.organisation.id}`,
                              )}
                              className="font-semibold text-primary-strong underline-offset-4 hover:underline"
                            >
                              {person.organisation.name}
                            </Link>
                          ) : (
                            person.organisation.name
                          )}
                          {person.organisation.status === "SUSPENDED" ? (
                            <Pill tone="bad">Suspended</Pill>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-3 py-3">{PERSON_ROLE_LABEL[person.role]}</td>
                      <td className="px-3 py-3">
                        {person.status === "ACTIVE" ? (
                          "Active"
                        ) : (
                          <Pill tone={person.status === "INVITED" ? "info" : "quiet"}>
                            {PERSON_STATUS_LABEL[person.status]}
                          </Pill>
                        )}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {person.lastActiveAt
                          ? formatRelativeDay(new Date(person.lastActiveAt))
                          : "Never"}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          variant="outline"
                          aria-expanded={open === person.id}
                          aria-label={`${open === person.id ? "Close" : "Open"} ${nameOf(person)}, ${person.email}`}
                          onClick={() => {
                            setOpen(open === person.id ? null : person.id);
                          }}
                        >
                          {open === person.id ? "Close" : "Open"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager
            page={page}
            pageSize={pageSize}
            total={total}
            noun={["person", "people"]}
            onPage={(next) => {
              setPage(next);
              setOpen(null);
            }}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </Panel>
      )}

      {open ? <PersonPanel key={open} id={open} canManage={canManage} /> : null}
    </>
  );
}

const ACTIONS: Record<
  PersonAction,
  { button: string; title: (name: string) => string; body: string; done: string }
> = {
  "password-link": {
    button: "Send a password link",
    title: (name) => `Send ${name} a password link?`,
    body: "They are emailed a link to choose a new password. It works for one hour. You never see the link, and their current password keeps working until they use it.",
    done: "A link to choose a new password is on its way to them.",
  },
  "sign-out": {
    button: "Sign out everywhere",
    title: (name) => `Sign ${name} out everywhere?`,
    body: "Every browser and device they are signed in on is signed out at once. They can sign straight back in with their password.",
    done: "They have been signed out everywhere.",
  },
  deactivate: {
    button: "Deactivate",
    title: (name) => `Deactivate ${name}?`,
    body: "They are signed out and cannot sign in again until somebody reactivates them. Their progress, certificates and work are kept, and their place is freed for somebody else.",
    done: "They are deactivated and signed out.",
  },
  reactivate: {
    button: "Reactivate",
    title: (name) => `Reactivate ${name}?`,
    body: "They can sign in again with the password they had. They take one of their organisation's places, so there has to be one free.",
    done: "They are active again.",
  },
};

function PersonPanel({ id, canManage }: { id: string; canManage: boolean }) {
  const person = useConsolePerson(id);
  const act = usePersonAction(id);
  const [action, setAction] = useState<PersonAction | null>(null);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const reasonId = useId();

  if (person.isPending) {
    return <Skeleton className="h-48 w-full rounded-card" aria-busy />;
  }
  if (person.error) {
    return <ConsoleError error={person.error} onRetry={() => void person.refetch()} />;
  }

  const data: ConsolePersonDetail = person.data;
  const name = nameOf(data);
  const available: PersonAction[] =
    data.status === "DEACTIVATED"
      ? ["reactivate"]
      : data.status === "INVITED"
        ? ["deactivate"]
        : ["password-link", "sign-out", "deactivate"];
  const problem = problemOf(act.error, "reason");

  return (
    <Panel aria-label={name} className="flex flex-col gap-4 border-primary/50 px-6 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-[19px] font-semibold">{name}</h2>
        <Link
          href={consoleHref(`/organisations/${data.organisation.id}?tab=people`)}
          className="inline-flex min-h-11 items-center font-semibold text-primary-strong underline-offset-4 hover:underline"
        >
          Go to {data.organisation.name} →
        </Link>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3.5">
        <Fact label="Email" value={data.email} />
        <Fact
          label="Role"
          value={`${PERSON_ROLE_LABEL[data.role]}${data.owner ? ", owner" : ""}`}
        />
        <Fact label="Status" value={PERSON_STATUS_LABEL[data.status]} />
        <Fact
          label={data.status === "INVITED" ? "Invited" : "Joined"}
          value={formatShortDate(new Date(data.createdAt))}
        />
        <Fact
          label="Last active"
          value={
            data.lastActiveAt ? formatRelativeDay(new Date(data.lastActiveAt)) : "Never"
          }
        />
        <Fact
          label="Signed in on"
          value={
            data.sessions === 0
              ? "Nowhere"
              : `${formatCount(data.sessions)} ${data.sessions === 1 ? "device" : "devices"}`
          }
        />
      </dl>

      {canManage ? (
        <div className="flex flex-wrap gap-2.5 border-t border-border pt-4">
          {available.map((entry) => {
            const blocked = entry === "deactivate" && data.owner;
            return (
              <Button
                key={entry}
                variant="outline"
                aria-disabled={blocked}
                className={blocked ? "cursor-not-allowed opacity-60" : undefined}
                onClick={() => {
                  if (blocked) return;
                  setDone(null);
                  setReason("");
                  act.reset();
                  setAction(entry);
                }}
              >
                {ACTIONS[entry].button}
              </Button>
            );
          })}
        </div>
      ) : null}

      {action ? (
        <form
          className="flex flex-col gap-3 rounded-lg border border-border bg-background px-4 py-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            act.mutate(
              { action, reason },
              {
                onSuccess: () => {
                  setDone(ACTIONS[action].done);
                  setAction(null);
                },
              },
            );
          }}
        >
          <h3 className="font-semibold">{ACTIONS[action].title(name)}</h3>
          <p className="text-sm text-pretty">{ACTIONS[action].body}</p>
          <Label htmlFor={reasonId}>Why? (for the audit log)</Label>
          <Input
            id={reasonId}
            value={reason}
            aria-invalid={Boolean(problem)}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          {problem ? <Notice tone="bad">{problem}</Notice> : null}
          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAction(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={action === "deactivate" ? "destructive" : "default"}
              disabled={act.isPending}
            >
              {act.isPending ? "Working…" : ACTIONS[action].button}
            </Button>
          </div>
        </form>
      ) : null}

      {done ? <Notice tone="good">{done}</Notice> : null}

      <p className="text-[13px] text-pretty text-muted-foreground">
        {data.owner
          ? "An owner cannot be deactivated: transfer ownership first, on the organisation's People tab. "
          : ""}
        Each action asks for a reason and goes in the audit log. You never see or set
        anybody&rsquo;s password, and the console does not show their courses or work.
      </p>

      {data.history.length > 0 ? (
        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-semibold">What staff have done to this account</h3>
          <ul className="mt-2 flex flex-col gap-2.5 text-sm">
            {data.history.map((event) => (
              <li key={event.id}>
                <p className="text-pretty">{event.summary}</p>
                <p className="text-[13px] text-muted-foreground">
                  {event.staffEmail} · {formatShortDate(new Date(event.createdAt))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
