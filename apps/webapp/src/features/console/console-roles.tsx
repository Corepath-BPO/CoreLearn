"use client";

import { useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useConsoleRoles,
  useConsoleSession,
  useDeleteRole,
  useSaveRole,
} from "@corelearn/api-client";
import {
  SaveRoleRequestSchema,
  STAFF_PERMISSION_GROUPS,
  SUPER_ADMIN_ONLY_PERMISSIONS,
  hasStaffPermission,
  peopleCount,
  type ConsoleRole,
  type StaffPermission,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { cn } from "@corelearn/ui/lib/utils";

import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
} from "@/features/console/console-shell";

/** Which role the right-hand side shows: one that exists, or a new one being made. */
type Selection = { kind: "role"; key: string } | { kind: "new" };

const keyOf = (role: ConsoleRole) => role.id ?? role.role;

/**
 * The roles staff can hold.
 *
 * Three are built in and shown as they are. The rest are staff's own: a name
 * and a checklist of the same permissions, which a super admin edits here.
 * Two of the boxes cannot be ticked for any custom role — whoever can change
 * roles or the people in them can give themselves the rest, so both stay with
 * super admins.
 */
export function ConsoleRoles() {
  const session = useConsoleSession();
  const roles = useConsoleRoles();
  const canManage = hasStaffPermission(session.data, "role:manage");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const header = (
    <ConsoleHeader
      title="Roles"
      description="What each member of staff may do in the console. Three roles are built in; make your own for anything in between."
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setMessage(null);
              setSelection({ kind: "new" });
            }}
          >
            New role
          </Button>
        ) : null
      }
    />
  );

  if (roles.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-96 w-full rounded-card" aria-busy />
      </>
    );
  }
  if (roles.error) {
    return (
      <>
        {header}
        <ConsoleError error={roles.error} onRetry={() => void roles.refetch()} />
      </>
    );
  }

  const builtIn = roles.data.filter((role) => role.id === null);
  const custom = roles.data.filter((role) => role.id !== null);
  // Until something is picked: the first of your own, else Manager.
  const first = custom[0] ?? builtIn[1] ?? builtIn[0];
  const chosen: Selection =
    selection ?? (first ? { kind: "role", key: keyOf(first) } : { kind: "new" });
  const shown =
    chosen.kind === "role"
      ? (roles.data.find((role) => keyOf(role) === chosen.key) ?? null)
      : null;

  const roleButton = (role: ConsoleRole) => {
    const selected = chosen.kind === "role" && chosen.key === keyOf(role);
    return (
      <li key={keyOf(role)}>
        <button
          type="button"
          aria-pressed={selected}
          onClick={() => {
            setMessage(null);
            setSelection({ kind: "role", key: keyOf(role) });
          }}
          className={cn(
            "flex w-full flex-col gap-0.5 rounded-card border px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selected
              ? "border-primary-strong bg-primary-soft text-primary-soft-foreground"
              : "border-border bg-card hover:border-input",
          )}
        >
          <span className="flex justify-between gap-2">
            <strong className="font-semibold">{role.name}</strong>
            <span className={cn("text-[13px]", !selected && "text-muted-foreground")}>
              {role.members === 0 ? "Nobody yet" : peopleCount(role.members)}
            </span>
          </span>
          <span className={cn("text-[13px]", !selected && "text-muted-foreground")}>
            {role.description || "No description."}
          </span>
        </button>
      </li>
    );
  };

  return (
    <>
      {header}
      {message ? <Notice tone="good">{message}</Notice> : null}

      <div className="flex flex-wrap items-start gap-6">
        <nav
          aria-label="Roles"
          className="flex min-w-0 flex-[1_1_280px] flex-col gap-2.5"
        >
          <h2 className="text-[13px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Built in
          </h2>
          <ul className="flex flex-col gap-2.5">{builtIn.map(roleButton)}</ul>
          <h2 className="mt-2.5 text-[13px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Your own
          </h2>
          {custom.length === 0 ? (
            <p className="text-sm text-pretty text-muted-foreground">
              None yet.
              {canManage
                ? " Make one for a job the built-in roles do not fit: support, sales, finance."
                : ""}
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">{custom.map(roleButton)}</ul>
          )}
        </nav>

        <div className="min-w-0 flex-[3_1_520px]">
          {chosen.kind === "new" ? (
            <RoleEditor
              // A fresh form each time New role is pressed.
              key="new"
              existing={null}
              onSaved={(saved) => {
                setSelection({ kind: "role", key: keyOf(saved) });
                setMessage(`Made the role ${saved.name}.`);
              }}
              onClosed={() => {
                setSelection(null);
              }}
            />
          ) : shown?.id && canManage ? (
            <RoleEditor
              key={shown.id}
              existing={shown}
              onSaved={(saved) => {
                setMessage(`Saved ${saved.name}.`);
              }}
              onClosed={(deleted) => {
                setSelection(null);
                if (deleted) setMessage(`Deleted the role ${shown.name}.`);
              }}
            />
          ) : shown ? (
            <RoleSummary role={shown} />
          ) : null}
        </div>
      </div>
    </>
  );
}

/** A role that cannot be edited here, shown as the checklist it amounts to. */
function RoleSummary({ role }: { role: ConsoleRole }) {
  return (
    <Panel className="flex flex-col gap-5 p-6">
      <div>
        <h2 className="font-display text-xl">{role.name}</h2>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {role.description}
          {role.id === null ? " Built in: it cannot be edited or deleted." : ""}
        </p>
      </div>
      {STAFF_PERMISSION_GROUPS.map((group) => (
        <div key={group.label}>
          <h3 className="text-[15px] font-semibold">{group.label}</h3>
          <ul className="mt-1.5 flex flex-col gap-1.5 text-sm">
            {group.permissions.map((permission) => {
              const allowed = role.permissions.includes(permission.key);
              return (
                <li key={permission.key} className="flex gap-2.5">
                  <span
                    className={cn(
                      "w-8 shrink-0 font-semibold",
                      allowed ? "text-primary-strong" : "text-muted-foreground",
                    )}
                  >
                    {allowed ? "Yes" : "No"}
                  </span>
                  <span className={allowed ? undefined : "text-muted-foreground"}>
                    {permission.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Panel>
  );
}

function RoleEditor({
  existing: role,
  onSaved,
  onClosed,
}: {
  /** The custom role being edited, or null for a new one. */
  existing: ConsoleRole | null;
  onSaved: (role: ConsoleRole) => void;
  onClosed: (deleted: boolean) => void;
}) {
  const save = useSaveRole();
  const remove = useDeleteRole();
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState<readonly StaffPermission[]>(
    role?.permissions ?? ["organisation:view"],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const nameId = useId();
  const descriptionId = useId();
  const busy = save.isPending || remove.isPending;

  const toggle = (key: StaffPermission, checked: boolean) => {
    setPermissions(
      checked
        ? [...permissions, key]
        : permissions.filter((permission) => permission !== key),
    );
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = SaveRoleRequestSchema.safeParse({ name, description, permissions });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? "name")] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    save.mutate(
      { id: role?.id ?? null, role: parsed.data },
      {
        onSuccess: onSaved,
        onError: (error) => {
          if (error instanceof ApiClientError && error.fieldErrors) {
            setErrors(
              Object.fromEntries(
                Object.entries(error.fieldErrors).map(([key, messages]) => [
                  key.split(".")[0] ?? key,
                  messages[0] ?? "",
                ]),
              ),
            );
          }
        },
      },
    );
  }

  const failed =
    (save.error && !(save.error instanceof ApiClientError && save.error.fieldErrors)
      ? save.error.message
      : null) ??
    remove.error?.message ??
    null;

  return (
    <Panel className="p-6">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {role === null ? <h2 className="font-display text-xl">New role</h2> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>Role name</Label>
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
              <p id={`${nameId}-error`} role="alert" className="text-sm text-destructive">
                {errors.name}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={descriptionId}>What it is for</Label>
            <Input
              id={descriptionId}
              value={description}
              aria-invalid={Boolean(errors.description)}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
            />
            {errors.description ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.description}
              </p>
            ) : null}
          </div>
        </div>

        {STAFF_PERMISSION_GROUPS.map((group, index) => (
          <fieldset
            key={group.label}
            className={cn(
              "flex flex-col gap-1",
              index > 0 && "border-t border-border pt-4",
            )}
          >
            <legend className="text-[17px] font-semibold">{group.label}</legend>
            {group.permissions.map((permission) => {
              const reserved = SUPER_ADMIN_ONLY_PERMISSIONS.includes(permission.key);
              return (
                <label
                  key={permission.key}
                  className={cn(
                    "flex min-h-11 items-center gap-2.5",
                    reserved && "text-muted-foreground",
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    disabled={reserved || busy}
                    checked={!reserved && permissions.includes(permission.key)}
                    onChange={(event) => {
                      toggle(permission.key, event.target.checked);
                    }}
                  />
                  <span>
                    {permission.label}
                    {reserved ? (
                      <span className="text-[13px]"> · super admins only</span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </fieldset>
        ))}
        {errors.permissions ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.permissions}
          </p>
        ) : null}

        {role && role.members > 0 ? (
          <Notice tone="waiting">
            Saving changes what {peopleCount(role.members)} can do straight away, without
            them signing in again.
          </Notice>
        ) : null}
        {failed ? <Notice tone="bad">{failed}</Notice> : null}

        <div className="flex flex-wrap justify-between gap-2.5">
          {role?.id ? (
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              disabled={busy || role.members > 0}
              title={
                role.members > 0 ? "Move its people to another role first" : undefined
              }
              onClick={() => {
                if (role.id === null) return;
                remove.mutate(role.id, {
                  onSuccess: () => {
                    onClosed(true);
                  },
                });
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete role"}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2.5">
            {role === null ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onClosed(false);
                }}
              >
                Cancel
              </Button>
            ) : null}
            <Button type="submit" disabled={busy}>
              {save.isPending ? "Saving…" : role === null ? "Make role" : "Save role"}
            </Button>
          </div>
        </div>
        <p className="text-[13px] text-pretty text-muted-foreground">
          A role with people in it cannot be deleted: move them to another role first.
          Every change to a role is written to the audit log.
        </p>
      </form>
    </Panel>
  );
}
