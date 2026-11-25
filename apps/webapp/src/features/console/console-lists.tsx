"use client";

import { useId, useState } from "react";
import type { SortDirection, StaffSessionInfo } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { formatCount } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

/**
 * What every long list in the console shares: paging, sorting and saving a
 * copy. The server does all three — a list is asked for a page at a time, in
 * the order wanted — so nothing here ever holds more rows than it shows.
 */

export const SELECT_CLASS =
  "h-11 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** "1–25 of 312", the rows-per-page choice, and Previous / Next. */
export function Pager({
  page,
  pageSize,
  total,
  noun,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: PageSize;
  total: number;
  /** "entry"/"entries", "organisation"/"organisations". */
  noun: readonly [singular: string, plural: string];
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
}) {
  const sizeId = useId();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm">
      <p className="text-muted-foreground" role="status">
        {total === 0
          ? `No ${noun[1]}`
          : `${formatCount(first)}–${formatCount(last)} of ${formatCount(total)} ${total === 1 ? noun[0] : noun[1]}`}
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor={sizeId} className="text-muted-foreground">
          Rows
        </label>
        <select
          id={sizeId}
          className={SELECT_CLASS}
          value={pageSize}
          onChange={(event) => {
            onPageSize(Number(event.target.value) as PageSize);
          }}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => {
            onPage(page - 1);
          }}
        >
          Previous
        </Button>
        <span>
          Page {formatCount(page)} of {formatCount(pages)}
        </span>
        <Button
          variant="outline"
          disabled={page >= pages}
          onClick={() => {
            onPage(page + 1);
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

/** A column heading that sorts by its column, and says which way it is sorted now. */
export function SortHeading({
  label,
  active,
  dir,
  onSort,
  className,
}: {
  label: string;
  active: boolean;
  dir: SortDirection;
  onSort: () => void;
  className?: string;
}) {
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("px-3 font-semibold", className)}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "flex min-h-11 items-center gap-1 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {label}
        <span aria-hidden>{active ? (dir === "asc" ? "↑" : "↓") : ""}</span>
      </button>
    </th>
  );
}

/** Hands a downloaded file to the browser to save, under the name the API gave it. */
export function saveFile(file: { fileName: string; data: Blob }): void {
  const url = URL.createObjectURL(file.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * An "Export CSV" button: fetches the file with the screen's current filters
 * and saves it. Says so if it could not.
 */
export function ExportButton({
  fetchFile,
}: {
  fetchFile: () => Promise<{ fileName: string; data: Blob }>;
}) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        disabled={state === "busy"}
        onClick={() => {
          setState("busy");
          fetchFile().then(
            (file) => {
              saveFile(file);
              setState("idle");
            },
            () => {
              setState("failed");
            },
          );
        }}
      >
        {state === "busy" ? "Exporting…" : "Export CSV"}
      </Button>
      {state === "failed" ? (
        <p role="alert" className="text-sm text-destructive">
          The export could not be made. Try again.
        </p>
      ) : null}
    </div>
  );
}

/**
 * "Chrome on Windows", from a User-Agent header.
 *
 * Deliberately rough: enough for somebody to recognise their own laptop and
 * phone in a list, and to notice one that is neither. Anything unrecognised
 * is shown as it came, cut short.
 */
export function describeBrowser(userAgent: string | null): string {
  if (!userAgent) return "Unknown browser";

  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\/|Opera/.test(userAgent)
      ? "Opera"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Chrome\//.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : null;
  const system = /iPhone|iPad|iPod/.test(userAgent)
    ? /iPad/.test(userAgent)
      ? "iPad"
      : "iPhone"
    : /Android/.test(userAgent)
      ? "Android"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : null;

  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? userAgent.slice(0, 40);
}

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "26 Nov 2026, 10:14", in the reader's own time zone. */
export function formatDateTime(value: string): string {
  return DATE_TIME.format(new Date(value));
}

/** The sessions table shared by Your security and a member of staff's page. */
export function SessionsTable({
  sessions,
  busy,
  onSignOut,
}: {
  sessions: readonly StaffSessionInfo[];
  busy: boolean;
  onSignOut: (session: StaffSessionInfo) => void;
}) {
  if (sessions.length === 0) {
    return (
      <p className="border-t border-border px-5 py-5 text-muted-foreground">
        Not signed in anywhere.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="bg-muted text-left text-muted-foreground">
            <th scope="col" className="px-5 py-2.5 font-semibold">
              Device
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Address
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Signed in
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Last used
            </th>
            <th scope="col" className="px-5 py-2.5 text-right font-semibold">
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.id} className="border-t border-border">
              <td className="px-5 py-3">
                <span className="font-semibold">
                  {describeBrowser(session.userAgent)}
                </span>
                {session.current ? (
                  <span className="ml-2 inline-flex rounded-full bg-primary-soft px-2 py-px text-xs font-semibold text-primary-soft-foreground">
                    This one
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-3">{session.ip ?? "Unknown"}</td>
              <td className="px-3 py-3 text-muted-foreground">
                {formatDateTime(session.createdAt)}
              </td>
              <td className="px-3 py-3 text-muted-foreground">
                {formatDateTime(session.lastSeenAt)}
              </td>
              <td className="px-5 py-3 text-right">
                {session.current ? (
                  <span className="text-[13px] text-muted-foreground">Use Sign out</span>
                ) : (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      onSignOut(session);
                    }}
                  >
                    Sign out
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
