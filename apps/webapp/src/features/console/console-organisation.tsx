"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useId, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiClientError,
  useAddOrganisationNote,
  useAddressAvailable,
  useChangeOrganisationAddress,
  useConsoleClient,
  useConsoleDeleteOrganisation,
  useConsoleOrganisation,
  useConsoleSession,
  useReactivateOrganisation,
  useSetOrganisationTags,
  useSuspendOrganisation,
  useUpdateOrganisation,
} from "@corelearn/api-client";
import {
  BYTES_PER_GB,
  hasStaffPermission,
  OrganisationTagSchema,
  UpdateOrganisationRequestSchema,
  type ConsoleOrganisationDetail as Organisation,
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
import { cn } from "@corelearn/ui/lib/utils";

import { ExportButton, formatDateTime } from "@/features/console/console-lists";
import { OrganisationLimitsTab } from "@/features/console/console-organisation-limits";
import { OrganisationPeopleTab } from "@/features/console/console-organisation-people";
import { StatusPill } from "@/features/console/console-organisations";
import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "people", label: "People" },
  { key: "limits", label: "Limits and features" },
  { key: "settings", label: "Settings" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** What a failed change said, whether about one field or the whole thing. */
export function problemOf(error: Error | null, field?: string): string | null {
  if (!error) return null;
  if (error instanceof ApiClientError && field) {
    return error.fieldErrors?.[field]?.[0] ?? error.message;
  }
  return error.message;
}

/** "6.4 GB", "512 MB": how much is stored, as a person reads it. */
export function formatStorage(bytes: number): string {
  if (bytes >= BYTES_PER_GB / 10) {
    const gb = bytes / BYTES_PER_GB;
    return `${gb >= 10 ? Math.round(gb).toString() : gb.toFixed(1)} GB`;
  }
  return `${Math.round(bytes / 1024 ** 2).toString()} MB`;
}

/**
 * One organisation, in four tabs: what it holds, who is in it, what it may
 * hold, and its settings. The tab is in the address, so a link can open the
 * one it means.
 */
export function ConsoleOrganisationDetail({ id }: { id: string }) {
  const organisation = useConsoleOrganisation(id);
  const session = useConsoleSession();
  const router = useRouter();
  const search = useSearchParams();
  const asked = search.get("tab");
  const tab: TabKey = TABS.some((entry) => entry.key === asked)
    ? (asked as TabKey)
    : "overview";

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
  const can = {
    suspend: hasStaffPermission(session.data, "organisation:suspend"),
    edit: hasStaffPermission(session.data, "organisation:edit"),
    limits: hasStaffPermission(session.data, "organisation:limits"),
    remove: hasStaffPermission(session.data, "organisation:delete"),
    people: hasStaffPermission(session.data, "people:view"),
    managePeople: hasStaffPermission(session.data, "people:manage"),
  };

  return (
    <>
      <OrganisationHeader data={data} back={back} canSuspend={can.suspend} />
      <TagRow data={data} canEdit={can.edit} />

      <div
        role="tablist"
        aria-label="Organisation sections"
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            role="tab"
            id={`organisation-tab-${entry.key}`}
            aria-selected={tab === entry.key}
            aria-controls="organisation-panel"
            className={cn(
              "-mb-px flex min-h-11 items-center border-b-[3px] px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tab === entry.key
                ? "border-primary-strong font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              router.replace(
                consoleHref(
                  `/organisations/${id}${entry.key === "overview" ? "" : `?tab=${entry.key}`}`,
                ),
                { scroll: false },
              );
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="organisation-panel"
        aria-labelledby={`organisation-tab-${tab}`}
        className="flex flex-col gap-6"
      >
        {tab === "overview" ? <OverviewTab data={data} canEdit={can.edit} /> : null}
        {tab === "people" ? (
          <OrganisationPeopleTab
            data={data}
            canEdit={can.edit}
            canSeePeople={can.people}
            canManagePeople={can.managePeople}
          />
        ) : null}
        {tab === "limits" ? (
          <OrganisationLimitsTab data={data} canEdit={can.limits} />
        ) : null}
        {tab === "settings" ? (
          <SettingsTab data={data} canEdit={can.edit} canDelete={can.remove} />
        ) : null}
      </div>
    </>
  );
}

function OrganisationHeader({
  data,
  back,
  canSuspend,
}: {
  data: Organisation;
  back: ReactNode;
  canSuspend: boolean;
}) {
  const suspend = useSuspendOrganisation(data.id);
  const reactivate = useReactivateOrganisation(data.id);
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const suspended = data.status === "SUSPENDED";
  const host = new URL(data.url).host;
  const reasonProblem = problemOf(suspend.error, "reason");

  return (
    <>
      <ConsoleHeader
        above={back}
        title={data.name}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusPill status={data.status} />
            <span>
              <a
                href={data.url}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-primary-strong underline-offset-4 hover:underline"
              >
                {host}
              </a>{" "}
              · created {formatShortDate(new Date(data.createdAt))}
              {data.owner
                ? ` · owner ${data.owner.name === data.owner.email ? data.owner.email : data.owner.name}`
                : " · no owner"}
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
    </>
  );
}

/** Staff's own labels for the organisation, and the way to change them. */
function TagRow({ data, canEdit }: { data: Organisation; canEdit: boolean }) {
  const setTags = useSetOrganisationTags(data.id);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const inputId = useId();

  if (!editing) {
    return (
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        {data.tags.length === 0 ? (
          <span className="text-sm text-muted-foreground">No tags</span>
        ) : (
          data.tags.map((tag) => (
            <Pill key={tag} tone="quiet">
              {tag}
            </Pill>
          ))
        )}
        {canEdit ? (
          <button
            type="button"
            className="flex min-h-11 items-center px-1 text-sm font-semibold text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              setText(data.tags.join(", "));
              setProblem(null);
              setEditing(true);
            }}
          >
            Edit tags
          </button>
        ) : null}
      </div>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const tags = text
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
    const bad = tags.find((tag) => !OrganisationTagSchema.safeParse(tag).success);
    if (bad) {
      setProblem(`"${bad}" is too long. Keep each tag to 30 characters or fewer.`);
      return;
    }
    setProblem(null);
    setTags.mutate(tags, {
      onSuccess: () => {
        setEditing(false);
      },
    });
  }

  const failed = problem ?? problemOf(setTags.error, "tags");

  return (
    <form onSubmit={submit} className="-mt-2 flex max-w-2xl flex-col gap-2" noValidate>
      <Label htmlFor={inputId}>Tags</Label>
      <div className="flex flex-wrap items-start gap-2.5">
        <Input
          id={inputId}
          className="min-w-0 flex-[1_1_260px]"
          value={text}
          aria-describedby={`${inputId}-hint`}
          aria-invalid={Boolean(failed)}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <Button type="submit" disabled={setTags.isPending}>
          {setTags.isPending ? "Saving…" : "Save tags"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setEditing(false);
          }}
        >
          Cancel
        </Button>
      </div>
      <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
        Separate them with commas. Tags are for staff: the organisation never sees them.
      </p>
      {failed ? <Notice tone="bad">{failed}</Notice> : null}
    </form>
  );
}

function OverviewTab({ data, canEdit }: { data: Organisation; canEdit: boolean }) {
  const people = data.users.active + data.users.invited + data.users.deactivated;

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <UsageFigure
          label="People"
          used={data.usage.seats}
          limit={data.limits.seatLimit}
          value={formatCount(data.usage.seats)}
          limitText={
            data.limits.seatLimit === null ? null : formatCount(data.limits.seatLimit)
          }
          detail={`${formatCount(data.users.active)} active · ${formatCount(data.users.invited)} invited · ${formatCount(data.users.deactivated)} deactivated`}
        />
        <UsageFigure
          label="Storage"
          used={data.usage.storageBytes}
          limit={
            data.limits.storageLimitGb === null
              ? null
              : data.limits.storageLimitGb * BYTES_PER_GB
          }
          value={formatStorage(data.usage.storageBytes)}
          limitText={
            data.limits.storageLimitGb === null
              ? null
              : `${formatCount(data.limits.storageLimitGb)} GB`
          }
          detail="videos, documents and images"
        />
        <UsageFigure
          label="Published courses"
          used={data.usage.publishedCourses}
          limit={data.limits.publishedCourseLimit}
          value={formatCount(data.usage.publishedCourses)}
          limitText={
            data.limits.publishedCourseLimit === null
              ? null
              : formatCount(data.limits.publishedCourseLimit)
          }
          detail={`${formatCount(data.courses)} in all, drafts included`}
        />
        <UsageFigure
          label="Active, last 30 days"
          used={data.activeLast30Days}
          limit={null}
          value={formatCount(data.activeLast30Days)}
          limitText={formatCount(data.users.active)}
          detail={
            data.lastActiveAt
              ? `last activity ${formatRelativeDay(new Date(data.lastActiveAt)).toLowerCase()}`
              : "nobody has signed in yet"
          }
        />
      </dl>
      <p className="-mt-3 text-[13px] text-muted-foreground">
        {formatCount(people)} {people === 1 ? "person" : "people"} ·{" "}
        {formatCount(data.enrollments)}{" "}
        {data.enrollments === 1 ? "enrolment" : "enrolments"} across all courses.
      </p>

      <div className="flex flex-wrap items-start gap-6">
        <NotesPanel data={data} canEdit={canEdit} />
        <HistoryPanel data={data} />
      </div>
    </>
  );
}

/** A number against its limit, with a bar that turns amber when it is nearly reached. */
function UsageFigure({
  label,
  used,
  limit,
  value,
  limitText,
  detail,
}: {
  label: string;
  used: number;
  limit: number | null;
  value: string;
  limitText: string | null;
  detail: string;
}) {
  const share = limit === null || limit === 0 ? null : Math.min(1, used / limit);
  const close = share !== null && share >= 0.9;

  return (
    <div className="flex flex-col gap-1 rounded-card border border-border bg-card px-5 py-4">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="font-display text-3xl leading-tight font-bold tabular-nums">
        {value}
        {limitText ? (
          <span className="text-base font-medium text-muted-foreground">
            {" "}
            of {limitText}
          </span>
        ) : null}
      </dd>
      {share !== null ? (
        <dd>
          <div
            role="progressbar"
            aria-label={`${label} used`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <span
              className={cn(
                "block h-full rounded-full",
                close ? "bg-warning" : "bg-primary",
              )}
              style={{ width: `${String(Math.round(share * 100))}%` }}
            />
          </div>
        </dd>
      ) : null}
      <dd className="text-[13px] text-muted-foreground">
        {limit === null && limitText === null ? `No limit · ${detail}` : detail}
      </dd>
    </div>
  );
}

function NotesPanel({ data, canEdit }: { data: Organisation; canEdit: boolean }) {
  const addNote = useAddOrganisationNote(data.id);
  const [body, setBody] = useState("");
  const noteId = useId();
  const problem = problemOf(addNote.error, "body");

  return (
    <Panel className="flex min-w-0 flex-[3_1_420px] flex-col gap-4 px-5 py-4">
      <div>
        <h2 className="text-[17px] font-semibold">Notes</h2>
        <p className="text-[13px] text-muted-foreground">
          For staff only: who you spoke to, what was agreed. The organisation never sees
          these.
        </p>
      </div>
      {canEdit ? (
        <form
          className="flex flex-col gap-2"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            addNote.mutate(body, {
              onSuccess: () => {
                setBody("");
              },
            });
          }}
        >
          <Label htmlFor={noteId}>Add a note</Label>
          <Textarea
            id={noteId}
            rows={2}
            value={body}
            aria-invalid={Boolean(problem)}
            onChange={(event) => {
              setBody(event.target.value);
            }}
          />
          {problem ? <Notice tone="bad">{problem}</Notice> : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={addNote.isPending || body.trim().length === 0}
            >
              {addNote.isPending ? "Adding…" : "Add note"}
            </Button>
          </div>
        </form>
      ) : null}
      {data.notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ul className="flex flex-col gap-4 text-sm">
          {data.notes.map((note) => (
            <li key={note.id} className="border-t border-border pt-3">
              <p className="text-pretty whitespace-pre-wrap">{note.body}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {note.staffEmail} · {formatDateTime(note.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function HistoryPanel({ data }: { data: Organisation }) {
  return (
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
  );
}

function SettingsTab({
  data,
  canEdit,
  canDelete,
}: {
  data: Organisation;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const client = useConsoleClient();

  return (
    <>
      <DetailsForm data={data} canEdit={canEdit} />
      {canEdit ? <AddressForm data={data} /> : null}

      <Panel className="flex max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div className="min-w-0 flex-[1_1_340px]">
          <h2 className="text-[19px] font-semibold">
            Export this organisation&rsquo;s record
          </h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            A spreadsheet of its details, people (name, email, role, status), limits,
            notes and history. It does not include courses or learners&rsquo; work.
          </p>
        </div>
        <ExportButton fetchFile={() => client.organisations.exportRecord(data.id)} />
      </Panel>

      {canDelete ? <DeleteForm data={data} /> : null}
    </>
  );
}

function DetailsForm({ data, canEdit }: { data: Organisation; canEdit: boolean }) {
  const update = useUpdateOrganisation(data.id);
  const [name, setName] = useState(data.name);
  const [contact, setContact] = useState(data.contactEmail ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const nameId = useId();
  const contactId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const parsed = UpdateOrganisationRequestSchema.safeParse({
      name,
      contactEmail: contact.trim().length === 0 ? null : contact.trim(),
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
    update.mutate(parsed.data, {
      onSuccess: () => {
        setSaved(true);
      },
    });
  }

  const failed =
    update.error && !(update.error instanceof ApiClientError && update.error.fieldErrors)
      ? update.error.message
      : null;
  const nameProblem = errors.name ?? fieldProblem(update.error, "name");
  const contactProblem =
    errors.contactEmail ?? fieldProblem(update.error, "contactEmail");

  return (
    <Panel className="max-w-3xl px-6 py-5">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-[19px] font-semibold">Details</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={nameId}>Name</Label>
          <Input
            id={nameId}
            value={name}
            disabled={!canEdit}
            aria-invalid={Boolean(nameProblem)}
            aria-describedby={`${nameId}-hint`}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
          <p
            id={`${nameId}-hint`}
            className={cn(
              "text-sm",
              nameProblem ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {nameProblem ??
              "Shown to their people on the site, in emails and on certificates."}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={contactId}>Who we contact</Label>
          <Input
            id={contactId}
            type="email"
            value={contact}
            disabled={!canEdit}
            placeholder={data.owner?.email ?? ""}
            aria-invalid={Boolean(contactProblem)}
            aria-describedby={`${contactId}-hint`}
            onChange={(event) => {
              setContact(event.target.value);
            }}
          />
          <p
            id={`${contactId}-hint`}
            className={cn(
              "text-sm",
              contactProblem ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {contactProblem ??
              "Who staff write to about the account. Leave it empty to use the owner."}
          </p>
        </div>
        {failed ? <Notice tone="bad">{failed}</Notice> : null}
        {saved ? <Notice tone="good">Saved.</Notice> : null}
        {canEdit ? (
          <div className="flex justify-end">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save details"}
            </Button>
          </div>
        ) : null}
      </form>
    </Panel>
  );
}

function fieldProblem(error: Error | null, field: string): string | undefined {
  return error instanceof ApiClientError ? error.fieldErrors?.[field]?.[0] : undefined;
}

function AddressForm({ data }: { data: Organisation }) {
  const change = useChangeOrganisationAddress(data.id);
  const [slug, setSlug] = useState(data.slug);
  const [notify, setNotify] = useState(true);
  const [moved, setMoved] = useState<string | null>(null);
  const slugId = useId();
  const domain = new URL(data.url).host.slice(data.slug.length + 1);

  const typed = slug.trim().toLowerCase();
  const asked = useDeferredValue(typed);
  const different = typed.length > 0 && typed !== data.slug;
  const availability = useAddressAvailable(data.id, different ? asked : "");
  const checked = different && asked === typed ? availability.data : undefined;
  const submitProblem = fieldProblem(change.error, "slug");
  const failed =
    change.error && submitProblem === undefined ? change.error.message : null;

  return (
    <Panel className="max-w-3xl px-6 py-5">
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setMoved(null);
          change.mutate(
            { slug: typed, notify },
            {
              onSuccess: (result) => {
                setMoved(
                  `Moved. Everybody there has been signed out.${
                    notify
                      ? ` ${String(result.emailed)} ${result.emailed === 1 ? "administrator was" : "administrators were"} emailed the new address.`
                      : ""
                  }`,
                );
              },
            },
          );
        }}
      >
        <div>
          <h2 className="text-[19px] font-semibold">Web address</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Where their people sign in.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={slugId}>Address</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id={slugId}
              className="min-w-0 flex-[1_1_200px]"
              value={slug}
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={`${slugId}-hint`}
              aria-invalid={Boolean(submitProblem) || checked?.available === false}
              onChange={(event) => {
                setSlug(event.target.value.toLowerCase());
              }}
            />
            <span className="text-muted-foreground">.{domain}</span>
          </div>
          <p
            id={`${slugId}-hint`}
            role="status"
            className={cn(
              "text-sm",
              submitProblem || checked?.available === false
                ? "text-destructive"
                : checked?.available
                  ? "font-semibold text-primary-soft-foreground"
                  : "text-muted-foreground",
            )}
          >
            {submitProblem ??
              (!different
                ? "Type a new address to move the organisation."
                : checked === undefined
                  ? "Checking…"
                  : checked.available
                    ? `${typed}.${domain} is free.`
                    : checked.problem)}
          </p>
        </div>

        {different ? (
          <div
            role="note"
            className="rounded-lg bg-warning-soft px-4 py-3.5 text-sm text-pretty text-warning-foreground"
          >
            <strong>The old address stops working at once.</strong> Bookmarks, links in
            emails already sent and invitations not yet accepted all point at {data.slug}.
            {domain} and will show &ldquo;not found&rdquo;. Everybody is signed out. Agree
            a time with the organisation first, and send invitations again afterwards.
          </div>
        ) : null}

        {failed ? <Notice tone="bad">{failed}</Notice> : null}
        {moved ? <Notice tone="good">{moved}</Notice> : null}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              className="size-5 accent-[var(--color-primary-strong)]"
              checked={notify}
              onChange={(event) => {
                setNotify(event.target.checked);
              }}
            />
            Email the new address to their administrators
          </label>
          <Button
            type="submit"
            variant="outline"
            disabled={change.isPending || !different || checked?.available !== true}
          >
            {change.isPending ? "Moving…" : "Change the address"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function DeleteForm({ data }: { data: Organisation }) {
  const remove = useConsoleDeleteOrganisation(data.id);
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const reasonId = useId();
  const confirmId = useId();
  const codeId = useId();

  const people = data.users.active + data.users.invited + data.users.deactivated;
  const ready =
    reason.trim().length >= 3 &&
    confirm.trim().toLowerCase() === data.slug &&
    code.trim().length >= 6;
  const failed =
    remove.error && !(remove.error instanceof ApiClientError && remove.error.fieldErrors)
      ? remove.error.message
      : null;

  return (
    <Panel className="max-w-3xl border-destructive/50 px-6 py-5">
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          remove.mutate(
            { reason: reason.trim(), confirm: confirm.trim(), code: code.trim() },
            {
              onSuccess: () => {
                router.push(consoleHref("/organisations"));
              },
            },
          );
        }}
      >
        <div>
          <h2 className="text-[19px] font-semibold">Delete this organisation</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Super admins only. Suspending is the reversible choice: it locks everybody out
            and keeps everything.
          </p>
        </div>
        <p className="text-pretty">
          Deleting removes {data.name} for good: its {formatCount(people)}{" "}
          {people === 1 ? "person" : "people"}, {formatCount(data.courses)}{" "}
          {data.courses === 1 ? "course" : "courses"}, every learner&rsquo;s progress and
          certificates, and {formatStorage(data.usage.storageBytes)} of files.{" "}
          <strong>It cannot be undone, and we cannot bring it back.</strong> The address
          becomes free for somebody else. The audit log keeps a record that it existed and
          who deleted it.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={reasonId}>Why? (for the audit log)</Label>
          <Input
            id={reasonId}
            value={reason}
            aria-invalid={Boolean(fieldProblem(remove.error, "reason"))}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          {fieldProblem(remove.error, "reason") ? (
            <p className="text-sm text-destructive">
              {fieldProblem(remove.error, "reason")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1.5">
            <Label htmlFor={confirmId}>
              Type the address to confirm:{" "}
              <span className="font-mono font-medium">{data.slug}</span>
            </Label>
            <Input
              id={confirmId}
              value={confirm}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(fieldProblem(remove.error, "confirm"))}
              onChange={(event) => {
                setConfirm(event.target.value);
              }}
            />
            {fieldProblem(remove.error, "confirm") ? (
              <p className="text-sm text-destructive">
                {fieldProblem(remove.error, "confirm")}
              </p>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5">
            <Label htmlFor={codeId}>Code from your authenticator app</Label>
            <Input
              id={codeId}
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-invalid={Boolean(fieldProblem(remove.error, "code"))}
              onChange={(event) => {
                setCode(event.target.value);
              }}
            />
            {fieldProblem(remove.error, "code") ? (
              <p className="text-sm text-destructive">
                {fieldProblem(remove.error, "code")}
              </p>
            ) : null}
          </div>
        </div>
        {failed ? <Notice tone="bad">{failed}</Notice> : null}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[13px] text-muted-foreground">
            The button works once there is a reason, the address matches and a code is
            entered.
          </span>
          <Button
            type="submit"
            variant="destructive"
            aria-disabled={!ready}
            disabled={remove.isPending}
            className={ready ? undefined : "cursor-not-allowed opacity-60"}
          >
            {remove.isPending ? "Deleting…" : "Delete for good"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
