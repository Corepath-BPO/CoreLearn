"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Check,
  EnvelopeSimple,
  GraduationCap,
  PaperPlaneTilt,
  Prohibit,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import {
  useDeactivateUsers,
  useGroups,
  useInviteUsers,
  useOrganisationSettings,
  useResendInvitation,
  useResendInvitations,
  useSeats,
  useSession,
  useSetGroupMembers,
  useSetUserActive,
  useUsers,
} from "@corelearn/api-client";
import {
  CORELEARN_SUPPORT_EMAIL,
  UserStatusSchema,
  emailDomainAllowed,
  fullName,
  toId,
  type InviteUsersRequest,
  type Role,
  type User,
  type UserStatus,
} from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { DataTable, type DataTableColumn } from "@corelearn/ui/components/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { NoResultsIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatCount, formatRelativeDay } from "@corelearn/ui/lib/format";

import { BulkActionDialog } from "@/features/admin/bulk-action-dialog";
import { EnrolDialog } from "@/features/admin/people/admin-enrollments";
import { useFilterParam } from "@/lib/use-filter-param";

const ALL = "__all__";

const ROLE_LABEL: Record<Role, string> = {
  // SUPER_ADMIN is a CoreLearn-staff role, not an organisation one, so it
  // never appears in the invite menu — but a seeded user could still carry it
  // and the table has to be able to name them.
  SUPER_ADMIN: "CoreLearn staff",
  ADMIN: "Admin",
  INSTRUCTOR: "Instructor",
  LEARNER: "Learner",
};

const STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: "Active",
  INVITED: "Invited",
  DEACTIVATED: "Deactivated",
};

/**
 * Inviting people.
 *
 * Addresses are pasted into a textarea rather than added one chip at a time,
 * because the realistic input is a column copied out of a spreadsheet. They
 * are split on anything that is not part of an address, so commas, newlines
 * and semicolons all work without anyone being told which one to use.
 */
function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const invite = useInviteUsers();
  const groups = useGroups();

  const [raw, setRaw] = useState("");
  const [role, setRole] = useState<InviteUsersRequest["role"]>("LEARNER");
  const [groupIds, setGroupIds] = useState<string[]>([]);

  const emails = raw
    .split(/[\s,;]+/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const invalid = emails.filter((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
  const allowedDomains = useOrganisationSettings().data?.allowedEmailDomains ?? [];
  const outside = emails.filter(
    (email) => !invalid.includes(email) && !emailDomainAllowed(email, allowedDomains),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite people</DialogTitle>
          <DialogDescription>
            They get an email with a link. Nothing is assigned until they accept, unless
            you put them in a group that enrols them.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (emails.length === 0 || invalid.length > 0 || outside.length > 0) return;
            invite.mutate(
              { emails, role, groupIds: groupIds.map(toId) },
              {
                onSuccess: () => {
                  onOpenChange(false);
                  setRaw("");
                  setGroupIds([]);
                },
              },
            );
          }}
        >
          <div>
            <Label htmlFor="invite-emails">Email addresses</Label>
            <p className="pt-1 pb-2 text-sm text-muted-foreground">
              One per line, or separated by commas.
              {allowedDomains.length > 0
                ? ` Only ${allowedDomains.map((d) => `@${d}`).join(", ")} addresses can be invited.`
                : ""}
            </p>
            <Textarea
              id="invite-emails"
              rows={5}
              value={raw}
              placeholder={"ana@yourcompany.com\nsam@yourcompany.com"}
              onChange={(event) => {
                setRaw(event.target.value);
              }}
            />
            {invalid.length > 0 ? (
              <p role="alert" className="pt-2 text-sm text-destructive">
                {invalid.length === 1
                  ? `"${invalid[0] ?? ""}" is not an email address.`
                  : `${String(invalid.length)} of these are not email addresses.`}
              </p>
            ) : outside.length > 0 ? (
              <p role="alert" className="pt-2 text-sm text-destructive">
                {outside.join(", ")} {outside.length === 1 ? "is" : "are"} not at an
                allowed domain. Change the allowed domains under Settings to invite{" "}
                {outside.length === 1 ? "them" : "these people"}.
              </p>
            ) : emails.length > 0 ? (
              <p className="pt-2 text-sm text-muted-foreground">
                {emails.length === 1 ? "1 person" : `${String(emails.length)} people`}
              </p>
            ) : null}
          </div>

          <div className="max-w-48">
            <Label htmlFor="invite-role">Role</Label>
            <Select
              value={role}
              onValueChange={(value) => {
                setRole(value as InviteUsersRequest["role"]);
              }}
            >
              <SelectTrigger id="invite-role" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="LEARNER">Learner</SelectItem>
                <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(groups.data ?? []).length > 0 ? (
            <fieldset>
              <legend className="pb-2 text-sm font-medium">Add them to groups</legend>
              <div className="max-h-40 space-y-2 overflow-y-auto rounded-card border border-border p-3">
                {(groups.data ?? []).map((group) => (
                  <label key={group.id} className="flex items-center gap-3">
                    <Checkbox
                      checked={groupIds.includes(group.id)}
                      onCheckedChange={(checked) => {
                        setGroupIds((current) =>
                          checked
                            ? [...current, group.id]
                            : current.filter((id) => id !== group.id),
                        );
                      }}
                    />
                    <span className="text-sm">{group.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {invite.error ? (
            <p role="alert" className="text-sm text-destructive">
              {invite.error.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                emails.length === 0 ||
                invalid.length > 0 ||
                outside.length > 0 ||
                invite.isPending
              }
            >
              {invite.isPending
                ? "Sending…"
                : emails.length <= 1
                  ? "Send the invite"
                  : `Send ${String(emails.length)} invites`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Everyone in the organisation.
 *
 * Deactivating is the destructive action and it is deliberately not a bulk
 * one: the row you meant and the row above it look identical in a table, and
 * locking the wrong person out of their compliance training is not a mistake
 * worth making fast.
 *
 * Somebody still Invited can be sent their invitation again from their row,
 * or several people at once from the rows ticked. Once sent, the row's
 * button says so and stays pressed: the API refuses another for a few
 * minutes anyway (DECISIONS 266).
 */
export function AdminUsers() {
  const [role, setRole] = useState(ALL);
  // In the address, so "invitations unanswered → See who" opens on them.
  const [status, setStatus] = useFilterParam("status", UserStatusSchema.options, ALL);
  const [groupId, setGroupId] = useState(ALL);
  const [inviting, setInviting] = useState(false);

  const users = useUsers({
    ...(role === ALL ? {} : { role: role as Role }),
    ...(status === ALL ? {} : { status: status as UserStatus }),
    ...(groupId === ALL ? {} : { groupId: toId(groupId) }),
    limit: 100,
  });
  const groups = useGroups();
  const setActive = useSetUserActive();
  const myId = useSession().data?.user.id;
  const organisation = useOrganisationSettings().data;
  const ownerId = organisation?.owner?.id;
  const viewerIsOwner = organisation?.viewerIsOwner ?? false;
  // Several people at once, from the rows ticked. DECISIONS 217.
  const [bulk, setBulk] = useState<{
    action: "enrol" | "group" | "deactivate" | "resend";
    ids: string[];
    clear: () => void;
  } | null>(null);
  const deactivateUsers = useDeactivateUsers();
  const resend = useResendInvitation();
  const resendInvitations = useResendInvitations();
  const [resentIds, setResentIds] = useState<ReadonlySet<string>>(new Set());
  const [resentNote, setResentNote] = useState<string | null>(null);

  const columns = useMemo<DataTableColumn<User>[]>(
    () => [
      {
        id: "name",
        accessorFn: (row) => `${row.firstName} ${row.lastName}`,
        header: "Name",
        cell: ({ row }) => (
          <Link
            href={`/admin/users/${row.original.id}` as never}
            className="font-medium underline-offset-4 hover:underline"
          >
            {row.original.firstName} {row.original.lastName}
            {row.original.id === ownerId ? (
              <Badge variant="outline" className="ml-2 align-middle">
                Owner
              </Badge>
            ) : null}
          </Link>
        ),
      },
      {
        id: "email",
        accessorKey: "email",
        header: "Email",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.email}</span>
        ),
      },
      {
        id: "role",
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => ROLE_LABEL[row.original.role],
      },
      {
        id: "status",
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === "ACTIVE"
                ? "default"
                : row.original.status === "INVITED"
                  ? "secondary"
                  : "outline"
            }
          >
            {STATUS_LABEL[row.original.status]}
          </Badge>
        ),
      },
      {
        id: "lastActiveAt",
        accessorKey: "lastActiveAt",
        header: "Last seen",
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.lastActiveAt === null
              ? "Never"
              : formatRelativeDay(new Date(row.original.lastActiveAt))}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const person = row.original;
          const canResend = person.status === "INVITED";
          /*
           * Not on your own row: the API refuses it, and an organisation whose
           * only administrator deactivated themselves has nobody to undo it.
           * The owner is nobody's to deactivate, and another administrator
           * only the owner's — the API says the same, this just does not
           * offer it.
           */
          const canSetActive =
            person.id !== myId &&
            person.id !== ownerId &&
            (person.role !== "ADMIN" || viewerIsOwner);
          if (!canResend && !canSetActive) return null;

          const active = person.status !== "DEACTIVATED";
          const sending = resend.isPending && resend.variables === person.id;
          const sent = resentIds.has(person.id);
          return (
            // Right-aligned, so Deactivate stays in one column whether or not
            // the row also offers to resend.
            <div className="flex items-center justify-end gap-1">
              {canResend ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={resend.isPending || sent}
                  onClick={() => {
                    setResentNote(null);
                    resend.mutate(person.id, {
                      onSuccess: () => {
                        setResentIds((current) => new Set(current).add(person.id));
                        setResentNote(
                          `A new invitation is on its way to ${person.email}. The link in any earlier one no longer works.`,
                        );
                      },
                    });
                  }}
                >
                  {sent ? (
                    <Check weight={ICON_WEIGHT} aria-hidden />
                  ) : (
                    <PaperPlaneTilt weight={ICON_WEIGHT} aria-hidden />
                  )}
                  {sending ? "Sending…" : sent ? "Sent" : "Resend invite"}
                  <span className="sr-only"> to {person.email}</span>
                </Button>
              ) : null}
              {canSetActive ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={setActive.isPending}
                  onClick={() => {
                    setActive.mutate({ userId: person.id, active: !active });
                  }}
                >
                  {active ? (
                    <>
                      <Prohibit weight={ICON_WEIGHT} aria-hidden />
                      Deactivate
                    </>
                  ) : (
                    "Reactivate"
                  )}
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [setActive, resend, resentIds, myId, ownerId, viewerIsOwner],
  );

  const filtered = role !== ALL || status !== ALL || groupId !== ALL;

  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone with an account, and what they can reach."
        actions={
          <Button
            onClick={() => {
              setInviting(true);
            }}
          >
            <UserPlus weight={ICON_WEIGHT} aria-hidden />
            Invite people
          </Button>
        }
      />

      <SeatsNotice />

      {setActive.error ? (
        <p role="alert" className="pb-4 text-sm text-destructive">
          {setActive.error.message}
        </p>
      ) : null}

      {resend.error ? (
        <p role="alert" className="pb-4 text-sm text-destructive">
          {resend.error.message}
        </p>
      ) : null}

      {/* Always there, so a screen reader is listening before it fills. */}
      <p role="status" className="text-sm [&:not(:empty)]:pb-4">
        {resentNote}
      </p>

      <DataTable
        columns={columns}
        data={users.data?.items ?? []}
        getRowId={(row) => row.id}
        getRowLabel={(row) => fullName(row)}
        bulkActions={(ids, clear) => (
          <>
            {/* Only when somebody ticked is still waiting on an invitation. */}
            {(users.data?.items ?? []).some(
              (user) => ids.includes(user.id) && user.status === "INVITED",
            ) ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setBulk({ action: "resend", ids, clear });
                }}
              >
                <PaperPlaneTilt weight={ICON_WEIGHT} aria-hidden />
                Resend invites
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setBulk({ action: "enrol", ids, clear });
              }}
            >
              <GraduationCap weight={ICON_WEIGHT} aria-hidden />
              Enrol on…
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setBulk({ action: "group", ids, clear });
              }}
            >
              <UsersThree weight={ICON_WEIGHT} aria-hidden />
              Add to group
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                setBulk({ action: "deactivate", ids, clear });
              }}
            >
              <Prohibit weight={ICON_WEIGHT} aria-hidden />
              Deactivate
            </Button>
          </>
        )}
        density="compact"
        pageSize={25}
        searchPlaceholder="Search by name or email"
        loading={users.isPending}
        {...(users.error
          ? {
              error: {
                message: users.error.message,
                retry: () => void users.refetch(),
              },
            }
          : {})}
        toolbar={
          <>
            <Label htmlFor="user-role" className="sr-only">
              Role
            </Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger id="user-role" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any role</SelectItem>
                <SelectItem value="LEARNER">Learner</SelectItem>
                <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
              </SelectContent>
            </Select>

            <Label htmlFor="user-status" className="sr-only">
              Status
            </Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="user-status" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INVITED">Invited</SelectItem>
                <SelectItem value="DEACTIVATED">Deactivated</SelectItem>
              </SelectContent>
            </Select>

            <Label htmlFor="user-group" className="sr-only">
              Group
            </Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger id="user-group" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any group</SelectItem>
                {(groups.data ?? []).map((group) => (
                  <SelectItem key={group.id} value={group.id}>
                    {group.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        emptyState={
          filtered ? (
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nobody matches those filters"
              body="Try a different role, status or group."
              action={
                <Button
                  onClick={() => {
                    setRole(ALL);
                    setStatus(ALL);
                    setGroupId(ALL);
                  }}
                >
                  Clear the filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              size="sm"
              illustration={<NoResultsIllustration size={72} />}
              title="Nobody here yet"
              body="Invite the first people and they will appear as soon as they are sent."
              action={
                <Button
                  onClick={() => {
                    setInviting(true);
                  }}
                >
                  <EnvelopeSimple weight={ICON_WEIGHT} aria-hidden />
                  Invite people
                </Button>
              }
            />
          )
        }
        noResultsState={
          <EmptyState
            size="sm"
            illustration={<NoResultsIllustration size={72} />}
            title="Nothing matches that search"
            body="Try part of a name, or the start of an email address."
          />
        }
      />

      <InviteDialog open={inviting} onOpenChange={setInviting} />

      {bulk?.action === "enrol" ? (
        <EnrolDialog
          open
          initialUserIds={bulk.ids}
          onOpenChange={(open) => {
            if (!open) {
              bulk.clear();
              setBulk(null);
            }
          }}
        />
      ) : null}

      {bulk?.action === "group" ? (
        <AddToGroupDialog
          userIds={bulk.ids}
          onDone={() => {
            bulk.clear();
            setBulk(null);
          }}
          onCancel={() => {
            setBulk(null);
          }}
        />
      ) : null}

      {bulk?.action === "resend"
        ? (() => {
            // Only the people still Invited: anybody else has nothing to resend.
            const people = (users.data?.items ?? []).filter((user) =>
              bulk.ids.includes(user.id),
            );
            const eligible = people.filter((user) => user.status === "INVITED");
            const skipped = people.length - eligible.length;
            return (
              <BulkActionDialog
                open
                title={`Send ${plural(eligible.length, "invitation", "invitations")} again?`}
                body={[
                  "Each gets a new link, good for two weeks, and the link in any earlier invitation stops working.",
                  skipped > 0
                    ? `${plural(skipped, "of those ticked is", "of those ticked are")} left out: they have already accepted, or are deactivated.`
                    : "",
                ]
                  .filter((sentence) => sentence.length > 0)
                  .join(" ")}
                confirmLabel="Send again"
                cancelLabel="Not now"
                pendingLabel="Sending…"
                doneVerb="Sent"
                // Addresses, not names: an invitee is often still "Invited person".
                names={new Map(people.map((user) => [user.id as string, user.email]))}
                run={async () => {
                  const result = await resendInvitations.mutateAsync(
                    eligible.map((user) => user.id),
                  );
                  setResentIds((current) => new Set([...current, ...result.done]));
                  const only = eligible.find((user) => user.id === result.done[0]);
                  setResentNote(
                    result.done.length === 0
                      ? null
                      : result.done.length === 1 && only
                        ? `A new invitation is on its way to ${only.email}. The link in any earlier one no longer works.`
                        : `New invitations are on their way to ${plural(result.done.length, "person", "people")}. The link in any earlier one no longer works.`,
                  );
                  bulk.clear();
                  return result;
                }}
                onClose={() => {
                  setBulk(null);
                }}
              />
            );
          })()
        : null}

      {bulk?.action === "deactivate"
        ? (() => {
            /*
             * The same people the row's own button is offered for: never
             * yourself, never the owner, and another administrator only when
             * you are the owner. Already deactivated is already done.
             */
            const people = (users.data?.items ?? []).filter((user) =>
              bulk.ids.includes(user.id),
            );
            const eligible = people.filter(
              (user) =>
                user.status !== "DEACTIVATED" &&
                user.id !== myId &&
                user.id !== ownerId &&
                (user.role !== "ADMIN" || viewerIsOwner),
            );
            const skipped = people.length - eligible.length;
            return (
              <BulkActionDialog
                open
                tone="destructive"
                title={`Deactivate ${plural(eligible.length, "person", "people")}?`}
                body={[
                  "They can no longer sign in, and drop out of reminders and the leaderboard. Their records stay, and they can be reactivated.",
                  skipped > 0
                    ? `${plural(skipped, "of those ticked is", "of those ticked are")} left as they are: yourself, the owner, other administrators unless you own the organisation, or people already deactivated.`
                    : "",
                ]
                  .filter((sentence) => sentence.length > 0)
                  .join(" ")}
                confirmLabel="Deactivate"
                pendingLabel="Deactivating…"
                doneVerb="Deactivated"
                names={new Map(people.map((user) => [user.id as string, fullName(user)]))}
                run={async () => {
                  const result = await deactivateUsers.mutateAsync(
                    eligible.map((user) => user.id),
                  );
                  bulk.clear();
                  return result;
                }}
                onClose={() => {
                  setBulk(null);
                }}
              />
            );
          })()
        : null}
    </>
  );
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${String(count)} ${many}`;
}

/**
 * Adds the ticked people to one group, keeping everybody already in it — the
 * group's own screen sets the whole membership, so this adds to it rather
 * than replacing it. Anyone joining is enrolled on what the group enrols.
 */
function AddToGroupDialog({
  userIds,
  onDone,
  onCancel,
}: {
  userIds: readonly string[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const groups = useGroups();
  const setMembers = useSetGroupMembers();
  const [groupId, setGroupId] = useState("");
  const group = (groups.data ?? []).find((candidate) => candidate.id === groupId);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Add {plural(userIds.length, "person", "people")} to a group
          </DialogTitle>
          <DialogDescription>
            Everyone already in the group stays. Anybody new is enrolled on whatever the
            group enrols its members on.
          </DialogDescription>
        </DialogHeader>

        <div>
          <Label htmlFor="bulk-group">Group</Label>
          <Select value={groupId} onValueChange={setGroupId}>
            <SelectTrigger id="bulk-group" className="mt-2 w-full">
              <SelectValue placeholder="Choose a group" />
            </SelectTrigger>
            <SelectContent>
              {(groups.data ?? []).map((candidate) => (
                <SelectItem key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {setMembers.error ? (
          <p role="alert" className="text-sm text-destructive">
            {setMembers.error.message}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={!group || setMembers.isPending}
            onClick={() => {
              if (!group) return;
              setMembers.mutate(
                {
                  groupId: group.id,
                  userIds: [...new Set([...group.memberIds, ...userIds])].map(toId),
                },
                { onSuccess: onDone },
              );
            }}
          >
            {setMembers.isPending ? "Adding…" : "Add to group"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * How close the organisation is to its limit on people, once it is close:
 * nine places in ten taken, or none left. Nothing while there is room, and
 * nothing at all for an organisation with no limit (DECISIONS 262).
 */
function SeatsNotice() {
  const seats = useSeats();
  const limit = seats.data?.limit ?? null;
  if (!seats.data || limit === null) return null;

  const left = Math.max(0, limit - seats.data.used);
  if (left > 0 && seats.data.used / limit < 0.9) return null;

  return (
    <p
      role="status"
      className="mb-4 rounded-card bg-warning-soft px-4 py-3.5 text-pretty text-warning-foreground"
    >
      <strong>
        {left === 0
          ? `All ${formatCount(limit)} places are taken.`
          : `${formatCount(seats.data.used)} of ${formatCount(limit)} places are taken.`}
      </strong>{" "}
      {left === 0
        ? "Nobody can be invited or reactivated until somebody is deactivated."
        : `You can invite ${formatCount(left)} more ${left === 1 ? "person" : "people"}.`}{" "}
      To add more, write to{" "}
      <a
        href={`mailto:${CORELEARN_SUPPORT_EMAIL}`}
        className="font-semibold underline underline-offset-4"
      >
        {CORELEARN_SUPPORT_EMAIL}
      </a>
      .
    </p>
  );
}
