"use client";

import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import {
  useConsoleAudit,
  useConsoleClient,
  useConsoleSession,
  useConsoleStaff,
} from "@corelearn/api-client";
import {
  AUDIT_CATEGORY_LABEL,
  AUDIT_PERIOD_LABEL,
  AuditCategorySchema,
  AuditPeriodSchema,
  hasStaffPermission,
  type AuditCategory,
  type AuditListQuery,
  type AuditPeriod,
  type SortDirection,
  type StaffAuditEvent,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";

import {
  ExportButton,
  Pager,
  SELECT_CLASS,
  SortHeading,
  formatDateTime,
  type PageSize,
} from "@/features/console/console-lists";
import { ConsoleError, ConsoleHeader, Panel } from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

/**
 * The audit log: everything staff have done in the console, and every
 * sign-in, found again by who, what, when and words.
 *
 * Read-only by construction — there is no control here that changes an entry,
 * and nothing in the API that could.
 */
export function ConsoleAudit() {
  const session = useConsoleSession();
  const client = useConsoleClient();
  const canSeeStaff = hasStaffPermission(session.data, "staff:view");
  const canExport = hasStaffPermission(session.data, "audit:export");
  const staff = useConsoleStaff(canSeeStaff);

  const [search, setSearch] = useState("");
  const [staffId, setStaffId] = useState("");
  const [category, setCategory] = useState<AuditCategory | "">("");
  const [period, setPeriod] = useState<AuditPeriod>("30d");
  const [dir, setDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const deferredSearch = useDeferredValue(search.trim());
  const ids = { search: useId(), who: useId(), what: useId(), when: useId() };

  const filters: AuditListQuery = {
    ...(deferredSearch.length > 0 ? { search: deferredSearch } : {}),
    ...(staffId ? { staffId } : {}),
    ...(category ? { category } : {}),
    period,
    dir,
  };
  const audit = useConsoleAudit({ ...filters, page, pageSize });
  const filtered =
    deferredSearch.length > 0 || staffId !== "" || category !== "" || period !== "30d";

  /** Any change to what is being asked for starts again from the first page. */
  const from = <T,>(set: (value: T) => void) => {
    return (value: T) => {
      set(value);
      setPage(1);
    };
  };

  return (
    <>
      <ConsoleHeader
        title="Audit log"
        description="Everything staff have done in the console, and every sign-in. Nothing here can be edited or removed."
        actions={
          canExport ? (
            <ExportButton fetchFile={() => client.audit.export(filters)} />
          ) : null
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[2_1_240px] flex-col gap-1.5">
          <Label htmlFor={ids.search}>Search</Label>
          <Input
            id={ids.search}
            type="search"
            placeholder="Organisation, email or words"
            value={search}
            onChange={(event) => {
              from(setSearch)(event.target.value);
            }}
          />
        </div>
        {canSeeStaff ? (
          <div className="flex flex-[1_1_150px] flex-col gap-1.5">
            <Label htmlFor={ids.who}>Who</Label>
            <select
              id={ids.who}
              className={SELECT_CLASS}
              value={staffId}
              onChange={(event) => {
                from(setStaffId)(event.target.value);
              }}
            >
              <option value="">Anybody</option>
              {(staff.data ?? []).map((member) => (
                <option key={member.id} value={member.id}>
                  {`${member.firstName} ${member.lastName}`.trim() || member.email}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="flex flex-[1_1_170px] flex-col gap-1.5">
          <Label htmlFor={ids.what}>What</Label>
          <select
            id={ids.what}
            className={SELECT_CLASS}
            value={category}
            onChange={(event) => {
              from(setCategory)(event.target.value as AuditCategory | "");
            }}
          >
            <option value="">Everything</option>
            {AuditCategorySchema.options.map((option) => (
              <option key={option} value={option}>
                {AUDIT_CATEGORY_LABEL[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-[1_1_150px] flex-col gap-1.5">
          <Label htmlFor={ids.when}>When</Label>
          <select
            id={ids.when}
            className={SELECT_CLASS}
            value={period}
            onChange={(event) => {
              from(setPeriod)(event.target.value as AuditPeriod);
            }}
          >
            {AuditPeriodSchema.options.map((option) => (
              <option key={option} value={option}>
                {AUDIT_PERIOD_LABEL[option]}
              </option>
            ))}
          </select>
        </div>
        {filtered ? (
          <Button
            variant="ghost"
            className="text-primary-strong"
            onClick={() => {
              setSearch("");
              setStaffId("");
              setCategory("");
              setPeriod("30d");
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        ) : null}
      </div>

      {audit.isPending ? (
        <Skeleton className="h-80 w-full rounded-card" aria-busy />
      ) : audit.error ? (
        <ConsoleError error={audit.error} onRetry={() => void audit.refetch()} />
      ) : (
        <Panel className="overflow-hidden">
          {audit.data.items.length === 0 ? (
            <p className="px-5 py-8 text-center text-pretty text-muted-foreground">
              {filtered
                ? "Nothing matches those filters. Try a longer period, or fewer words."
                : "Nothing in the last 30 days."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="bg-muted text-left">
                    <SortHeading
                      label="When"
                      active
                      dir={dir}
                      className="pl-5"
                      onSort={() => {
                        from(setDir)(dir === "desc" ? "asc" : "desc");
                      }}
                    />
                    <th scope="col" className="px-3 font-semibold text-muted-foreground">
                      Who
                    </th>
                    <th scope="col" className="px-3 font-semibold text-muted-foreground">
                      What happened
                    </th>
                    <th scope="col" className="px-3 font-semibold text-muted-foreground">
                      About
                    </th>
                    <th
                      scope="col"
                      className="py-0 pr-5 pl-3 font-semibold text-muted-foreground"
                    >
                      From
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.items.map((event) => (
                    <tr key={event.id} className="border-t border-border align-top">
                      <td className="py-3 pr-3 pl-5 whitespace-nowrap">
                        {formatDateTime(event.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        {event.staffEmail}
                        {event.staffRole ? (
                          <span className="block text-[13px] text-muted-foreground">
                            {event.staffRole}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-pretty">{event.summary}</td>
                      <td className="px-3 py-3">
                        <About event={event} />
                      </td>
                      <td className="py-3 pr-5 pl-3 text-muted-foreground">
                        {event.ip ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager
            page={audit.data.page}
            pageSize={pageSize}
            total={audit.data.total}
            noun={["entry", "entries"]}
            onPage={setPage}
            onPageSize={from(setPageSize)}
          />
        </Panel>
      )}
    </>
  );
}

/** What an entry is about, as a link where there is a page for it. */
function About({ event }: { event: StaffAuditEvent }) {
  if (event.targetType === "organisation" && event.targetId) {
    return (
      <Link
        href={consoleHref(`/organisations/${event.targetId}`)}
        className="font-semibold text-primary-strong underline-offset-4 hover:underline"
      >
        Organisation
      </Link>
    );
  }
  const label: Record<string, string> = {
    organisation: "Organisations",
    signup: "Sign-up request",
    pricing: "Pricing",
    staff: "Staff",
    role: "Role",
    audit: "Audit log",
  };
  return (
    <span className="text-muted-foreground">
      {label[event.targetType] ?? event.targetType}
    </span>
  );
}
