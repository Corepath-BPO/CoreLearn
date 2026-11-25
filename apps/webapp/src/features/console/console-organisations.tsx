"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useConsoleClient,
  useConsoleOrganisation,
  useConsoleOrganisations,
  useConsoleSession,
  useCreateOrganisation,
  useReactivateOrganisation,
  useSuspendOrganisation,
} from "@corelearn/api-client";
import {
  CreateOrganisationRequestSchema,
  hasStaffPermission,
  suggestSlug,
  type ConsoleOrganisationListQuery,
  type OrganisationSort,
  type OrganisationStatus,
  type SortDirection,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  formatCount,
  formatRelativeDay,
  formatShortDate,
} from "@corelearn/ui/lib/format";

import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import {
  ExportButton,
  Pager,
  SELECT_CLASS,
  SortHeading,
  type PageSize,
} from "@/features/console/console-lists";
import { consoleHref } from "@/lib/console";

/** Every organisation: found by name or address, and opened from here. */
export function ConsoleOrganisations() {
  const session = useConsoleSession();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrganisationStatus | "">("");
  const [creating, setCreating] = useState(false);
  const deferredSearch = useDeferredValue(search.trim());
  const searchId = useId();
  const statusId = useId();

  const [sort, setSort] = useState<OrganisationSort>("createdAt");
  const [dir, setDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const client = useConsoleClient();

  const filters: ConsoleOrganisationListQuery = {
    ...(deferredSearch.length > 0 ? { search: deferredSearch } : {}),
    ...(status ? { status } : {}),
    sort,
    dir,
  };
  const organisations = useConsoleOrganisations({ ...filters, page, pageSize });
  const canCreate = hasStaffPermission(session.data, "organisation:create");
  const rows = organisations.data?.items ?? [];
  const total = organisations.data?.total ?? 0;
  const filtered = deferredSearch.length > 0 || status !== "";

  /** A column sorts by itself; pressed again, the other way. New order, first page. */
  const sortBy = (column: OrganisationSort) => {
    if (column === sort) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(column);
      setDir(column === "createdAt" ? "desc" : "asc");
    }
    setPage(1);
  };

  return (
    <>
      <ConsoleHeader
        title="Organisations"
        description={
          organisations.data
            ? `${formatCount(total)} ${total === 1 ? "organisation" : "organisations"}${filtered ? (total === 1 ? " matches" : " match") : ""}`
            : "Everybody who uses CoreLearn."
        }
        actions={
          <div className="flex flex-wrap items-start gap-2.5">
            <ExportButton fetchFile={() => client.organisations.export(filters)} />
            {canCreate && !creating ? (
              <Button
                onClick={() => {
                  setCreating(true);
                }}
              >
                New organisation
              </Button>
            ) : null}
          </div>
        }
      />

      {creating ? (
        <NewOrganisation
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
          <Label htmlFor={searchId}>Search</Label>
          <Input
            id={searchId}
            type="search"
            placeholder="Name or address"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={statusId}>Status</Label>
          <select
            id={statusId}
            className={SELECT_CLASS}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as OrganisationStatus | "");
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {organisations.isPending ? (
        <Skeleton className="h-72 w-full rounded-card" aria-busy />
      ) : organisations.error ? (
        <ConsoleError
          error={organisations.error}
          onRetry={() => void organisations.refetch()}
        />
      ) : rows.length === 0 ? (
        <Panel className="p-8 text-center">
          <h2 className="font-display text-lg">
            {filtered ? "Nothing matches that" : "No organisations yet"}
          </h2>
          <p className="mt-1 text-pretty text-muted-foreground">
            {filtered
              ? "Try part of the name, or the address before the first dot."
              : "The first appears here when a sign-up is approved, or when you create one."}
          </p>
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-muted-foreground">
                  <SortHeading
                    label="Organisation"
                    active={sort === "name"}
                    dir={dir}
                    className="pl-5"
                    onSort={() => {
                      sortBy("name");
                    }}
                  />
                  <SortHeading
                    label="Status"
                    active={sort === "status"}
                    dir={dir}
                    onSort={() => {
                      sortBy("status");
                    }}
                  />
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Owner
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">
                    People
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">
                    Courses
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Last active
                  </th>
                  <SortHeading
                    label="Created"
                    active={sort === "createdAt"}
                    dir={dir}
                    className="pr-5"
                    onSort={() => {
                      sortBy("createdAt");
                    }}
                  />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-5 py-3.5">
                      <Link
                        href={consoleHref(`/organisations/${row.id}`)}
                        className="font-semibold text-primary-strong underline-offset-4 hover:underline"
                      >
                        {row.name}
                      </Link>
                      <div className="text-[13px] text-muted-foreground">
                        {new URL(row.url).host}
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusPill status={row.status} />
                    </td>
                    <td className="px-3 py-3.5">
                      {row.owner ? (
                        <>
                          {row.owner.name === row.owner.email
                            ? "Not accepted yet"
                            : row.owner.name}
                          <div className="text-[13px] text-muted-foreground">
                            {row.owner.email}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Nobody</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      {formatCount(row.activeUsers)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      {formatCount(row.courses)}
                    </td>
                    <td className="px-3 py-3.5 text-muted-foreground">
                      {row.lastActiveAt
                        ? formatRelativeDay(new Date(row.lastActiveAt))
                        : "Never"}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {formatShortDate(new Date(row.createdAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={page}
            pageSize={pageSize}
            total={total}
            noun={["organisation", "organisations"]}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </Panel>
      )}
    </>
  );
}

function StatusPill({ status }: { status: OrganisationStatus }) {
  return status === "ACTIVE" ? (
    <Pill tone="good">Active</Pill>
  ) : (
    <Pill tone="bad">Suspended</Pill>
  );
}

/**
 * Setting an organisation up on somebody's behalf.
 *
 * The address follows the name until it is typed in, as on the sign-up form.
 */
function NewOrganisation({ onClose }: { onClose: () => void }) {
  const create = useCreateOrganisation();
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const nameId = useId();
  const slugId = useId();
  const emailId = useId();
  const domain = process.env.NEXT_PUBLIC_APP_BASE_DOMAIN ?? "corelearn.app";

  const shownSlug = slugTouched ? slug : suggestSlug(name);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = CreateOrganisationRequestSchema.safeParse({
      name,
      slug: shownSlug,
      adminEmail: adminEmail.trim(),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? "name")] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: (organisation) => {
        router.push(consoleHref(`/organisations/${organisation.id}`));
      },
      onError: (error) => {
        if (error instanceof ApiClientError && error.fieldErrors) {
          setErrors(
            Object.fromEntries(
              Object.entries(error.fieldErrors).map(([key, messages]) => [
                key,
                messages[0] ?? "",
              ]),
            ),
          );
        }
      },
    });
  }

  const failed =
    create.error && !(create.error instanceof ApiClientError && create.error.fieldErrors)
      ? create.error.message
      : null;

  return (
    <Panel className="max-w-3xl p-6">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <h2 className="font-display text-xl">New organisation</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            For setting one up on a customer&rsquo;s behalf, without them signing up.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>Organisation name</Label>
            <Input
              id={nameId}
              value={name}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            {errors.name ? (
              <p id={`${nameId}-error`} className="text-sm text-destructive">
                {errors.name}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={slugId}>Address</Label>
            <Input
              id={slugId}
              value={shownSlug}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(errors.slug)}
              aria-describedby={`${slugId}-hint`}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value.toLowerCase());
              }}
            />
            <p
              id={`${slugId}-hint`}
              className={
                errors.slug ? "text-sm text-destructive" : "text-sm text-muted-foreground"
              }
            >
              {errors.slug ?? `${shownSlug || "address"}.${domain}`}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={emailId}>First administrator&rsquo;s email</Label>
            <Input
              id={emailId}
              type="email"
              value={adminEmail}
              aria-invalid={Boolean(errors.adminEmail)}
              aria-describedby={`${emailId}-hint`}
              onChange={(event) => {
                setAdminEmail(event.target.value);
              }}
            />
            <p
              id={`${emailId}-hint`}
              className={
                errors.adminEmail
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {errors.adminEmail ??
                "They get an invitation and choose their own password."}
            </p>
          </div>
        </div>
        {failed ? <Notice tone="bad">{failed}</Notice> : null}
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create and invite"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

/** One organisation: how much it holds, who runs it, and switching it off or on. */
export function ConsoleOrganisationDetail({ id }: { id: string }) {
  const organisation = useConsoleOrganisation(id);
  const session = useConsoleSession();
  const suspend = useSuspendOrganisation(id);
  const reactivate = useReactivateOrganisation(id);
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState("");
  const reasonId = useId();

  const back = (
    <Link
      href={consoleHref("/organisations")}
      className="flex min-h-11 items-center self-start text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
    >
      ← All organisations
    </Link>
  );

  if (organisation.isPending) {
    return (
      <>
        {back}
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-28 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
        </div>
      </>
    );
  }

  if (organisation.error) {
    return (
      <>
        {back}
        <ConsoleError
          error={organisation.error}
          onRetry={() => void organisation.refetch()}
        />
      </>
    );
  }

  const data = organisation.data;
  const canSuspend = hasStaffPermission(session.data, "organisation:suspend");
  const suspended = data.status === "SUSPENDED";
  const host = new URL(data.url).host;
  const reasonProblem =
    suspend.error instanceof ApiClientError
      ? (suspend.error.fieldErrors?.reason?.[0] ?? suspend.error.message)
      : (suspend.error?.message ?? null);

  return (
    <>
      <ConsoleHeader
        above={back}
        title={data.name}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusPill status={data.status} />
            <span>
              {host} · created {formatShortDate(new Date(data.createdAt))}
            </span>
          </span>
        }
        actions={
          canSuspend ? (
            suspended ? (
              <Button
                disabled={reactivate.isPending}
                onClick={() => {
                  reactivate.mutate();
                }}
              >
                {reactivate.isPending ? "Reactivating…" : "Reactivate"}
              </Button>
            ) : suspending ? null : (
              <Button
                variant="outline"
                onClick={() => {
                  setSuspending(true);
                }}
              >
                Suspend
              </Button>
            )
          ) : null
        }
      />

      {reactivate.error ? <Notice tone="bad">{reactivate.error.message}</Notice> : null}

      {suspended ? (
        <div className="flex flex-col gap-1 rounded-card border border-destructive px-5 py-4">
          <p className="font-semibold">
            Suspended
            {data.suspendedAt ? ` on ${formatShortDate(new Date(data.suspendedAt))}` : ""}
          </p>
          {data.suspendedReason ? <p>Reason: {data.suspendedReason}</p> : null}
          <p className="text-sm text-muted-foreground">
            Nobody there can sign in and its reminder emails are paused. Nothing has been
            deleted; reactivating puts everything back.
          </p>
        </div>
      ) : null}

      {suspending && !suspended ? (
        <Panel className="max-w-2xl p-6">
          <form
            className="flex flex-col gap-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              suspend.mutate(reason, {
                onSuccess: () => {
                  setSuspending(false);
                  setReason("");
                },
              });
            }}
          >
            <h2 className="font-display text-xl">Suspend {data.name}</h2>
            <Label htmlFor={reasonId}>Why are you suspending it?</Label>
            <Textarea
              id={reasonId}
              rows={2}
              value={reason}
              aria-describedby={`${reasonId}-hint`}
              aria-invalid={Boolean(reasonProblem)}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            <p id={`${reasonId}-hint`} className="text-sm text-muted-foreground">
              For staff only. Everybody at {host} is shut out straight away and sees a
              page saying the organisation is suspended.
            </p>
            {reasonProblem ? <Notice tone="bad">{reasonProblem}</Notice> : null}
            <div className="flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSuspending(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={suspend.isPending}>
                {suspend.isPending ? "Suspending…" : "Suspend organisation"}
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          label="People"
          value={formatCount(
            data.users.active + data.users.invited + data.users.deactivated,
          )}
          detail={`${formatCount(data.users.active)} active · ${formatCount(data.users.invited)} invited · ${formatCount(data.users.deactivated)} deactivated`}
        />
        <Figure
          label="Courses"
          value={formatCount(data.courses)}
          detail={`${formatCount(data.publishedCourses)} published`}
        />
        <Figure
          label="Enrolments"
          value={formatCount(data.enrollments)}
          detail="across all courses"
        />
        <Figure
          label="Last active"
          value={
            data.lastActiveAt ? formatRelativeDay(new Date(data.lastActiveAt)) : "Never"
          }
          detail="the last time anybody there signed in"
        />
      </dl>

      <div className="flex flex-wrap items-start gap-6">
        <Panel className="min-w-0 flex-[3_1_420px] overflow-hidden">
          <h2 className="px-5 py-4 text-[17px] font-semibold">Administrators</h2>
          {data.administrators.length === 0 ? (
            <p className="border-t border-border px-5 py-5 text-muted-foreground">
              Nobody runs this organisation.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left text-muted-foreground">
                    <th scope="col" className="px-5 py-2.5 font-semibold">
                      Name
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-2.5 font-semibold">
                      Last active
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.administrators.map((person) => (
                    <tr key={person.email} className="border-t border-border">
                      <td className="px-5 py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">
                            {person.name === person.email
                              ? "Not accepted yet"
                              : person.name}
                          </span>
                          {person.owner ? <Pill tone="info">Owner</Pill> : null}
                        </span>
                        <span className="block text-[13px] text-muted-foreground">
                          {person.email}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {person.status === "ACTIVE"
                          ? "Active"
                          : person.status === "INVITED"
                            ? "Invited"
                            : "Deactivated"}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {person.lastActiveAt
                          ? formatRelativeDay(new Date(person.lastActiveAt))
                          : "Never"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-border px-5 py-3.5 text-[13px] text-pretty text-muted-foreground">
            The console shows who runs an organisation and how much it holds. It cannot
            open their courses, learners&rsquo; work or passwords.
          </p>
        </Panel>

        <Panel className="flex min-w-0 flex-[2_1_300px] flex-col gap-3.5 px-5 py-4">
          <h2 className="text-[17px] font-semibold">History</h2>
          {data.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing staff have done to this organisation is on record.
            </p>
          ) : (
            <ul className="flex flex-col gap-3.5 text-sm">
              {data.history.map((event) => (
                <li key={event.id}>
                  <p className="text-pretty">{event.summary}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {event.staffEmail} · {formatShortDate(new Date(event.createdAt))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Figure({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-card border border-border bg-card px-5 py-4">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="font-display text-3xl leading-tight font-bold tabular-nums">
        {value}
      </dd>
      <dd className="text-[13px] text-muted-foreground">{detail}</dd>
    </div>
  );
}
