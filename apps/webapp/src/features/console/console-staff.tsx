"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  useConsoleRoles,
  useConsoleSession,
  useConsoleStaff,
  useInviteStaff,
} from "@corelearn/api-client";
import {
  InviteStaffRequestSchema,
  hasStaffPermission,
  type ConsoleRole,
  type StaffMember,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import { SELECT_CLASS } from "@/features/console/console-lists";
import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

/** A role as the select names it: a built-in role's key, or a custom role's id. */
const valueOf = (role: ConsoleRole) => role.id ?? role.role;

/**
 * CoreLearn's own team: who is on it.
 *
 * A list and the way in. What somebody may do is on Roles; how they sign in,
 * where they are signed in and what they have done is on their own page,
 * which a super admin opens from their name.
 */
export function ConsoleStaff() {
  const session = useConsoleSession();
  const staff = useConsoleStaff();
  const [inviting, setInviting] = useState(false);
  const [message, setMessage] = useState<{
    tone: "good" | "waiting" | "bad";
    text: string;
  } | null>(null);
  const canManage = hasStaffPermission(session.data, "staff:manage");

  return (
    <>
      <ConsoleHeader
        title="Staff"
        description={
          <>
            CoreLearn&rsquo;s own team. These accounts work only in the console and belong
            to no organisation.{" "}
            <Link
              href={consoleHref("/roles")}
              className="font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              See what each role allows
            </Link>
          </>
        }
        actions={
          canManage && !inviting ? (
            <Button
              onClick={() => {
                setInviting(true);
              }}
            >
              Invite staff
            </Button>
          ) : null
        }
      />

      {inviting ? (
        <InviteStaff
          onClose={() => {
            setInviting(false);
          }}
          onInvited={(member, emailed) => {
            setInviting(false);
            setMessage(
              emailed
                ? { tone: "good", text: `Invitation sent to ${member.email}.` }
                : {
                    tone: "waiting",
                    text: `${member.email} was added, but the invitation email could not be sent. Open their page and send it again.`,
                  },
            );
          }}
        />
      ) : null}

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      {staff.isPending ? (
        <Skeleton className="h-64 w-full rounded-card" aria-busy />
      ) : staff.error ? (
        <ConsoleError error={staff.error} onRetry={() => void staff.refetch()} />
      ) : (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-muted-foreground">
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Role
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    Two-factor
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Last active
                  </th>
                </tr>
              </thead>
              <tbody>
                {staff.data.map((member) => {
                  const name =
                    `${member.firstName} ${member.lastName}`.trim() || member.email;
                  return (
                    <tr key={member.id} className="border-t border-border">
                      <td className="px-5 py-3">
                        {canManage ? (
                          <Link
                            href={consoleHref(`/staff/${member.id}`)}
                            className="font-semibold text-primary-strong underline-offset-4 hover:underline"
                          >
                            {name}
                          </Link>
                        ) : (
                          <span className="font-semibold">{name}</span>
                        )}
                        {member.id === session.data?.staff.id ? (
                          <span className="text-muted-foreground"> (you)</span>
                        ) : null}
                        <span className="block text-[13px] text-muted-foreground">
                          {member.email}
                        </span>
                      </td>
                      <td className="px-3 py-3">{member.roleName}</td>
                      <td className="px-3 py-3">
                        {member.status === "ACTIVE" ? (
                          <Pill tone="good">Active</Pill>
                        ) : member.status === "INVITED" ? (
                          <Pill tone="info">Invited</Pill>
                        ) : (
                          <Pill tone="quiet">Deactivated</Pill>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {member.twoFactor ? (
                          "On"
                        ) : (
                          <span className="text-muted-foreground">Not set up yet</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {member.lastActiveAt
                          ? formatRelativeDay(new Date(member.lastActiveAt))
                          : "Never"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {canManage ? (
            <p className="border-t border-border px-5 py-3.5 text-[13px] text-pretty text-muted-foreground">
              Open somebody to change their role, deactivate them, reset their two-factor
              or sign them out.
            </p>
          ) : null}
        </Panel>
      )}
    </>
  );
}

function InviteStaff({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  onInvited: (member: StaffMember, emailed: boolean) => void;
}) {
  const invite = useInviteStaff();
  const roles = useConsoleRoles();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("VIEWER");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ids = { first: useId(), last: useId(), email: useId(), role: useId() };

  function submit(event: FormEvent) {
    event.preventDefault();
    const picked = roles.data?.find((option) => valueOf(option) === role);
    const parsed = InviteStaffRequestSchema.safeParse({
      firstName,
      lastName,
      email: email.trim(),
      ...(picked?.id
        ? { role: "CUSTOM", customRoleId: picked.id }
        : { role: picked?.role ?? role }),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? "email")] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    invite.mutate(parsed.data, {
      onSuccess: (result) => {
        onInvited(result.staff, result.emailed);
      },
    });
  }

  const field = (
    id: string,
    label: string,
    key: string,
    input: React.ComponentProps<typeof Input>,
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `${id}-error` : undefined}
        {...input}
      />
      {errors[key] ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  const builtIn = (roles.data ?? []).filter((option) => option.id === null);
  const custom = (roles.data ?? []).filter((option) => option.id !== null);
  // Least first: the role nobody regrets handing out by accident.
  const ordered = [...builtIn].reverse();

  return (
    <Panel className="max-w-3xl p-6">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <h2 className="font-display text-xl">Invite staff</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            They get an email with a link to choose their own password, then set up
            two-factor sign-in. The link works for 7 days.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {field(ids.first, "First name", "firstName", {
            value: firstName,
            autoComplete: "off",
            onChange: (event) => {
              setFirstName(event.target.value);
            },
          })}
          {field(ids.last, "Last name", "lastName", {
            value: lastName,
            autoComplete: "off",
            onChange: (event) => {
              setLastName(event.target.value);
            },
          })}
          {field(ids.email, "Email", "email", {
            type: "email",
            value: email,
            autoComplete: "off",
            onChange: (event) => {
              setEmail(event.target.value);
            },
          })}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={ids.role}>Role</Label>
            <select
              id={ids.role}
              className={SELECT_CLASS}
              value={role}
              disabled={!roles.data}
              onChange={(event) => {
                setRole(event.target.value);
              }}
            >
              {roles.data ? (
                <>
                  <optgroup label="Built in">
                    {ordered.map((option) => (
                      <option key={valueOf(option)} value={valueOf(option)}>
                        {option.name}
                      </option>
                    ))}
                  </optgroup>
                  {custom.length > 0 ? (
                    <optgroup label="Your own">
                      {custom.map((option) => (
                        <option key={valueOf(option)} value={valueOf(option)}>
                          {option.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </>
              ) : (
                <option value="VIEWER">Viewer</option>
              )}
            </select>
            {errors.role ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.role}
              </p>
            ) : null}
          </div>
        </div>
        {invite.error ? <Notice tone="bad">{invite.error.message}</Notice> : null}
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending ? "Sending…" : "Send invitation"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
