"use client";

import { useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useConsoleSession,
  useConsoleStaff,
  useInviteStaff,
  useResendStaffInvitation,
  useUpdateStaff,
} from "@corelearn/api-client";
import {
  hasStaffPermission,
  InviteStaffRequestSchema,
  STAFF_ROLE_LABEL,
  StaffRoleSchema,
  type StaffMember,
  type StaffRole,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
  Pill,
} from "@/features/console/console-shell";

const SELECT_CLASS =
  "h-11 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

const ROLES: readonly StaffRole[] = StaffRoleSchema.options;

/** What each role may do, as the table at the foot of the page says it. */
const ABILITIES: readonly { label: string; roles: readonly StaffRole[] }[] = [
  {
    label: "See organisations, sign-up requests and the website's prices",
    roles: ["VIEWER", "MANAGER", "SUPER_ADMIN"],
  },
  { label: "Approve or reject sign-up requests", roles: ["MANAGER", "SUPER_ADMIN"] },
  {
    label: "Create, suspend and reactivate organisations",
    roles: ["MANAGER", "SUPER_ADMIN"],
  },
  { label: "Change the website's prices", roles: ["MANAGER", "SUPER_ADMIN"] },
  { label: "See the record of what staff did", roles: ["MANAGER", "SUPER_ADMIN"] },
  { label: "Invite staff, change roles, deactivate accounts", roles: ["SUPER_ADMIN"] },
];

/** CoreLearn's own team: who is on it, and what each of them may do. */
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
        description="CoreLearn's own team. These accounts work only in the console and belong to no organisation."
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
                    text: `${member.email} was added, but the invitation email could not be sent. Use "Send invitation again".`,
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
                    Last active
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {staff.data.map((member) => (
                  <StaffRow
                    key={member.id}
                    member={member}
                    isSelf={member.id === session.data?.staff.id}
                    canManage={canManage}
                    onMessage={setMessage}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-[19px] font-semibold">What each role can do</h2>
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead>
              <tr className="bg-muted text-left text-muted-foreground">
                <th scope="col" className="px-5 py-2.5 font-semibold">
                  Can they…
                </th>
                {(["VIEWER", "MANAGER", "SUPER_ADMIN"] as const).map((role) => (
                  <th
                    key={role}
                    scope="col"
                    className="px-3 py-2.5 text-center font-semibold"
                  >
                    {STAFF_ROLE_LABEL[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ABILITIES.map((ability) => (
                <tr key={ability.label} className="border-t border-border">
                  <th scope="row" className="px-5 py-2.5 text-left font-normal">
                    {ability.label}
                  </th>
                  {(["VIEWER", "MANAGER", "SUPER_ADMIN"] as const).map((role) => (
                    <td key={role} className="px-3 py-2.5 text-center">
                      {ability.roles.includes(role) ? (
                        <span className="font-semibold text-primary-strong">Yes</span>
                      ) : (
                        <span className="text-muted-foreground">No</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </section>
    </>
  );
}

function StaffRow({
  member,
  isSelf,
  canManage,
  onMessage,
}: {
  member: StaffMember;
  isSelf: boolean;
  canManage: boolean;
  onMessage: (message: { tone: "good" | "waiting" | "bad"; text: string }) => void;
}) {
  const update = useUpdateStaff();
  const resend = useResendStaffInvitation();
  const roleId = useId();
  const name = `${member.firstName} ${member.lastName}`.trim() || member.email;
  const busy = update.isPending || resend.isPending;
  const editable = canManage && !isSelf;

  const change = (input: Parameters<typeof update.mutate>[0]["change"], done: string) => {
    update.mutate(
      { id: member.id, change: input },
      {
        onSuccess: () => {
          onMessage({ tone: "good", text: done });
        },
        onError: (error) => {
          onMessage({ tone: "bad", text: error.message });
        },
      },
    );
  };

  return (
    <tr className="border-t border-border">
      <td className="px-5 py-3">
        <span className="font-semibold">{name}</span>
        {isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
        <span className="block text-[13px] text-muted-foreground">{member.email}</span>
      </td>
      <td className="px-3 py-3">
        {editable && member.status !== "DEACTIVATED" ? (
          <>
            <label htmlFor={roleId} className="sr-only">
              Role for {name}
            </label>
            <select
              id={roleId}
              className={SELECT_CLASS}
              value={member.role}
              disabled={busy}
              onChange={(event) => {
                const role = event.target.value as StaffRole;
                change({ role }, `${name} is now ${STAFF_ROLE_LABEL[role]}.`);
              }}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {STAFF_ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </>
        ) : (
          STAFF_ROLE_LABEL[member.role]
        )}
      </td>
      <td className="px-3 py-3">
        {member.status === "ACTIVE" ? (
          <Pill tone="good">Active</Pill>
        ) : member.status === "INVITED" ? (
          <Pill tone="info">Invited</Pill>
        ) : (
          <Pill tone="quiet">Deactivated</Pill>
        )}
      </td>
      <td className="px-3 py-3 text-muted-foreground">
        {member.lastActiveAt ? formatRelativeDay(new Date(member.lastActiveAt)) : "Never"}
      </td>
      <td className="px-5 py-3 text-right">
        {isSelf ? (
          <span className="text-[13px] text-muted-foreground">
            You cannot change your own account
          </span>
        ) : !canManage ? null : member.status === "INVITED" ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              resend.mutate(member.id, {
                onSuccess: (result) => {
                  onMessage(
                    result.emailed
                      ? {
                          tone: "good",
                          text: `Invitation sent again to ${member.email}.`,
                        }
                      : {
                          tone: "bad",
                          text: `The invitation to ${member.email} could not be sent. Try again shortly.`,
                        },
                  );
                },
                onError: (error) => {
                  onMessage({ tone: "bad", text: error.message });
                },
              });
            }}
          >
            Send invitation again
          </Button>
        ) : member.status === "ACTIVE" ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              change(
                { status: "DEACTIVATED" },
                `${name} is deactivated and signed out everywhere.`,
              );
            }}
          >
            Deactivate
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              change({ status: "ACTIVE" }, `${name} can sign in again.`);
            }}
          >
            Reactivate
          </Button>
        )}
      </td>
    </tr>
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
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("VIEWER");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ids = { first: useId(), last: useId(), email: useId(), role: useId() };

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = InviteStaffRequestSchema.safeParse({
      firstName,
      lastName,
      email: email.trim(),
      role,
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

  const failed =
    invite.error instanceof ApiClientError || invite.error ? invite.error.message : null;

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
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  return (
    <Panel className="max-w-3xl p-6">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <h2 className="font-display text-xl">Invite staff</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            They get an email with a link to choose their own password. The link works for
            7 days.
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
              onChange={(event) => {
                setRole(event.target.value as StaffRole);
              }}
            >
              {(["VIEWER", "MANAGER", "SUPER_ADMIN"] as const).map((option) => (
                <option key={option} value={option}>
                  {STAFF_ROLE_LABEL[option]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {failed ? <Notice tone="bad">{failed}</Notice> : null}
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
