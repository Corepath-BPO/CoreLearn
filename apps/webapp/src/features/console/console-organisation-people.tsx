"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  useConsoleTransferOwnership,
  useInviteAdministrator,
  usePersonAction,
  useResendAdministratorInvitation,
} from "@corelearn/api-client";
import {
  EmailSchema,
  type ConsoleOrganisationDetail as Organisation,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { formatCount, formatRelativeDay } from "@corelearn/ui/lib/format";

import { problemOf } from "@/features/console/console-organisation";
import { Notice, Panel, Pill } from "@/features/console/console-shell";
import { consoleHref } from "@/lib/console";

type Administrator = Organisation["administrators"][number];

/**
 * Who runs the organisation, and getting them back in: an invitation again,
 * a password link, a new owner, another administrator. Everybody else there
 * is a link away, in People.
 */
export function OrganisationPeopleTab({
  data,
  canEdit,
  canSeePeople,
  canManagePeople,
}: {
  data: Organisation;
  canEdit: boolean;
  canSeePeople: boolean;
  canManagePeople: boolean;
}) {
  const resend = useResendAdministratorInvitation(data.id);
  const [newOwner, setNewOwner] = useState<Administrator | null>(null);
  const [linkFor, setLinkFor] = useState<Administrator | null>(null);
  const [inviting, setInviting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const total = data.users.active + data.users.invited + data.users.deactivated;
  const shown = canEdit || canManagePeople;

  return (
    <>
      <Panel className="overflow-hidden">
        <div className="px-5 py-4">
          <h2 className="text-[17px] font-semibold">Administrators</h2>
          <p className="mt-0.5 text-[13px] text-pretty text-muted-foreground">
            The people who run this organisation. The owner is the one who can delete it
            and manage the other administrators.
          </p>
        </div>
        {data.administrators.length === 0 ? (
          <p className="border-t border-border px-5 py-5 text-muted-foreground">
            Nobody runs this organisation.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5 font-semibold">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Last active
                  </th>
                  {shown ? (
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {data.administrators.map((person) => (
                  <tr key={person.id} className="border-t border-border">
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
                      {person.status === "ACTIVE" ? (
                        "Active"
                      ) : person.status === "INVITED" ? (
                        <Pill tone="info">
                          Invited{" "}
                          {formatRelativeDay(new Date(person.createdAt)).toLowerCase()}
                        </Pill>
                      ) : (
                        <Pill tone="quiet">Deactivated</Pill>
                      )}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {person.lastActiveAt
                        ? formatRelativeDay(new Date(person.lastActiveAt))
                        : "Never"}
                    </td>
                    {shown ? (
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          {canEdit && person.status === "ACTIVE" && !person.owner ? (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setMessage(null);
                                setLinkFor(null);
                                setNewOwner(person);
                              }}
                            >
                              Make owner
                            </Button>
                          ) : null}
                          {canManagePeople && person.status === "ACTIVE" ? (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setMessage(null);
                                setNewOwner(null);
                                setLinkFor(person);
                              }}
                            >
                              Send a password link
                            </Button>
                          ) : null}
                          {canEdit && person.status === "INVITED" ? (
                            <Button
                              variant="outline"
                              disabled={resend.isPending}
                              onClick={() => {
                                setMessage(null);
                                resend.mutate(person.id, {
                                  onSuccess: () => {
                                    setMessage(
                                      `A new invitation is on its way to ${person.email}.`,
                                    );
                                  },
                                });
                              }}
                            >
                              Send invitation again
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canEdit ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border px-5 py-3.5">
            <span className="text-[13px] text-muted-foreground">
              An organisation locked out of its own settings? Add an administrator for
              them.
            </span>
            {inviting ? null : (
              <Button
                variant="outline"
                onClick={() => {
                  setMessage(null);
                  setInviting(true);
                }}
              >
                Invite an administrator
              </Button>
            )}
          </div>
        ) : null}
      </Panel>

      {resend.error ? <Notice tone="bad">{resend.error.message}</Notice> : null}
      {message ? <Notice tone="good">{message}</Notice> : null}

      {inviting ? (
        <InviteAdministrator
          data={data}
          onClose={() => {
            setInviting(false);
          }}
          onDone={(email) => {
            setInviting(false);
            setMessage(`An invitation is on its way to ${email}.`);
          }}
        />
      ) : null}

      {newOwner ? (
        <MakeOwner
          key={newOwner.id}
          data={data}
          person={newOwner}
          onClose={() => {
            setNewOwner(null);
          }}
          onDone={() => {
            setMessage(
              `${newOwner.name} now owns ${data.name}. Both they and the owner before have been emailed.`,
            );
            setNewOwner(null);
          }}
        />
      ) : null}

      {linkFor ? (
        <PasswordLink
          key={linkFor.id}
          person={linkFor}
          onClose={() => {
            setLinkFor(null);
          }}
          onDone={() => {
            setMessage(
              `A link to choose a new password is on its way to ${linkFor.email}.`,
            );
            setLinkFor(null);
          }}
        />
      ) : null}

      <Panel className="flex flex-wrap items-center justify-between gap-5 px-6 py-5">
        <div className="min-w-0 flex-[1_1_360px]">
          <h2 className="text-[17px] font-semibold">Everybody at {data.name}</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            {formatCount(total)} {total === 1 ? "person" : "people"}:{" "}
            {formatCount(data.users.active)} active, {formatCount(data.users.invited)}{" "}
            invited, {formatCount(data.users.deactivated)} deactivated. Of those not
            deactivated, {formatCount(data.roles.administrators)}{" "}
            {data.roles.administrators === 1 ? "administrator" : "administrators"},{" "}
            {formatCount(data.roles.instructors)}{" "}
            {data.roles.instructors === 1 ? "instructor" : "instructors"} and{" "}
            {formatCount(data.roles.learners)}{" "}
            {data.roles.learners === 1 ? "learner" : "learners"}.
          </p>
        </div>
        {canSeePeople ? (
          <Link
            href={consoleHref(`/people?organisation=${data.id}`)}
            className="inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            See them in People
          </Link>
        ) : null}
      </Panel>

      <p className="max-w-3xl text-[13px] text-pretty text-muted-foreground">
        The console shows who is in an organisation and can help them get back in. It
        still cannot open their courses, learners&rsquo; work or passwords.
      </p>
    </>
  );
}

function MakeOwner({
  data,
  person,
  onClose,
  onDone,
}: {
  data: Organisation;
  person: Administrator;
  onClose: () => void;
  onDone: () => void;
}) {
  const transfer = useConsoleTransferOwnership(data.id);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const problem = problemOf(transfer.error, "reason");
  const before = data.owner
    ? data.owner.name === data.owner.email
      ? data.owner.email
      : data.owner.name
    : null;

  return (
    <Panel className="max-w-3xl px-6 py-5">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          transfer.mutate({ userId: person.id, reason }, { onSuccess: onDone });
        }}
      >
        <h2 className="text-[19px] font-semibold">Make {person.name} the owner?</h2>
        <p className="text-pretty">
          {person.name} becomes the one who can delete the organisation and manage its
          other administrators.{" "}
          {before ? `${before} stays an administrator. Both are told by email.` : ""}
        </p>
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
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={transfer.isPending}>
            {transfer.isPending ? "Transferring…" : "Transfer ownership"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function PasswordLink({
  person,
  onClose,
  onDone,
}: {
  person: Administrator;
  onClose: () => void;
  onDone: () => void;
}) {
  const act = usePersonAction(person.id);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const problem = problemOf(act.error, "reason");

  return (
    <Panel className="max-w-3xl px-6 py-5">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          act.mutate({ action: "password-link", reason }, { onSuccess: onDone });
        }}
      >
        <h2 className="text-[19px] font-semibold">Send {person.name} a password link?</h2>
        <p className="text-pretty">
          They are emailed a link to choose a new password, at {person.email}. It works
          for one hour. You never see the link, and their current password keeps working
          until they use it.
        </p>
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
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={act.isPending}>
            {act.isPending ? "Sending…" : "Send the link"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function InviteAdministrator({
  data,
  onClose,
  onDone,
}: {
  data: Organisation;
  onClose: () => void;
  onDone: (email: string) => void;
}) {
  const invite = useInviteAdministrator(data.id);
  const [email, setEmail] = useState("");
  const [typo, setTypo] = useState<string | null>(null);
  const emailId = useId();
  const problem = typo ?? problemOf(invite.error, "email");

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = EmailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setTypo("Enter their email address.");
      return;
    }
    setTypo(null);
    invite.mutate(parsed.data, {
      onSuccess: () => {
        onDone(parsed.data);
      },
    });
  }

  return (
    <Panel className="max-w-3xl px-6 py-5">
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <h2 className="text-[19px] font-semibold">Invite an administrator</h2>
        <p className="text-pretty text-muted-foreground">
          They get the organisation&rsquo;s ordinary invitation and choose their own name
          and password. They take one of its places, like anybody else.
        </p>
        <Label htmlFor={emailId}>Their email address</Label>
        <Input
          id={emailId}
          type="email"
          value={email}
          aria-invalid={Boolean(problem)}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        {problem ? <Notice tone="bad">{problem}</Notice> : null}
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending ? "Inviting…" : "Send invitation"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
