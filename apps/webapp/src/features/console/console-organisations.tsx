"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useConsoleClient,
  useConsoleOrganisations,
  useConsoleSession,
  useCreateOrganisation,
  useOrganisationTags,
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
  const tagId = useId();
  const [tag, setTag] = useState("");
  const tags = useOrganisationTags();

  const [sort, setSort] = useState<OrganisationSort>("createdAt");
  const [dir, setDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const client = useConsoleClient();

  const filters: ConsoleOrganisationListQuery = {
    ...(deferredSearch.length > 0 ? { search: deferredSearch } : {}),
    ...(status ? { status } : {}),
    ...(tag ? { tag } : {}),
    sort,
    dir,
  };
  const organisations = useConsoleOrganisations({ ...filters, page, pageSize });
  const canCreate = hasStaffPermission(session.data, "organisation:create");
  const rows = organisations.data?.items ?? [];
  const total = organisations.data?.total ?? 0;
  const filtered = deferredSearch.length > 0 || status !== "" || tag !== "";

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
        {(tags.data?.length ?? 0) > 0 || tag !== "" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={tagId}>Tag</Label>
            <select
              id={tagId}
              className={SELECT_CLASS}
              value={tag}
              onChange={(event) => {
                setTag(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Any tag</option>
              {(tags.data ?? []).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </div>
        ) : null}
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
            <table className="w-full min-w-[960px] border-collapse text-sm">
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
                    Tags
                  </th>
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
                      {row.tags.length === 0 ? (
                        <span className="text-muted-foreground">None</span>
                      ) : (
                        <span className="flex max-w-[220px] flex-wrap gap-1.5">
                          {row.tags.map((entry) => (
                            <Pill key={entry} tone="quiet">
                              {entry}
                            </Pill>
                          ))}
                        </span>
                      )}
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

export function StatusPill({ status }: { status: OrganisationStatus }) {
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
