"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { UserGear } from "@phosphor-icons/react/dist/ssr";
import { useChangeRole, useOrganisationSettings } from "@corelearn/api-client";
import { fullName, type UserStatus, type UserSummary } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import {
  GIVEN_ROLES,
  ROLE_DOES,
  ROLE_NAME,
  aRole,
  asGivenRole,
  whatChanges,
  type GivenRole,
} from "./role-words";

/**
 * Somebody's role, and the button that changes it.
 *
 * Where the API would refuse, the card says why in place of the button: your
 * own role, the owner's, and another administrator's unless you are the
 * owner. DECISIONS 313.
 */
export function RoleCard({
  person,
  status,
  isSelf,
}: {
  person: UserSummary;
  status: UserStatus;
  isSelf: boolean;
}) {
  const organisation = useOrganisationSettings();
  const [changing, setChanging] = useState(false);
  const card = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const role = asGivenRole(person.role);
  // Nobody has a name until they accept their invitation.
  const name = status === "INVITED" ? person.email : fullName(person);
  const owner = organisation.data?.owner ?? null;
  const viewerIsOwner = organisation.data?.viewerIsOwner ?? false;
  const isOwner = owner?.id === person.id;

  let refusal: React.ReactNode = null;
  if (isSelf && isOwner) {
    refusal = (
      <>
        You own this organisation, so you stay an administrator. To change that,{" "}
        <Link href="/admin/settings#owner" className="underline underline-offset-4">
          hand over ownership
        </Link>{" "}
        first.
      </>
    );
  } else if (isSelf) {
    refusal = "You cannot change your own role. Ask another administrator to do it.";
  } else if (isOwner) {
    refusal =
      "They own this organisation, so they stay an administrator unless they hand it over.";
  } else if (role === "ADMIN" && organisation.data && !viewerIsOwner) {
    refusal = owner
      ? `Only the owner, ${fullName(owner)}, can change an administrator's role.`
      : "Only the owner can change an administrator's role.";
  }

  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-labelledby="role-heading"
      className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-card border border-border bg-card p-5 outline-none"
    >
      {/* Said aloud when it changes: the dialog that changed it has gone. */}
      <div aria-live="polite" className="min-w-0 flex-1 basis-64">
        <h2 id="role-heading" className="text-sm text-muted-foreground">
          Role
        </h2>
        <p className="pt-1 font-medium">{ROLE_NAME[role]}</p>
        <p className="max-w-reading pt-0.5 text-sm text-pretty text-muted-foreground">
          {refusal ?? ROLE_DOES[role]}
        </p>
      </div>

      {refusal ? null : (
        <Button
          ref={button}
          variant="outline"
          // Who the owner is decides what the dialog says, and whether there
          // is one. If that could not load, the API still has the last word.
          disabled={organisation.isPending}
          onClick={() => {
            setChanging(true);
          }}
        >
          <UserGear weight={ICON_WEIGHT} aria-hidden />
          Change role
        </Button>
      )}

      {changing ? (
        <ChangeRoleDialog
          userId={person.id}
          name={name}
          current={role}
          viewerIsOwner={viewerIsOwner}
          onClose={() => {
            setChanging(false);
          }}
          // The button goes once somebody is an administrator who is not
          // yours to change; the card is still there.
          onClosed={() => {
            (button.current ?? card.current)?.focus();
          }}
        />
      ) : null}
    </section>
  );
}

function ChangeRoleDialog({
  userId,
  name,
  current,
  viewerIsOwner,
  onClose,
  onClosed,
}: {
  userId: string;
  name: string;
  current: GivenRole;
  viewerIsOwner: boolean;
  onClose: () => void;
  /** Once it has gone, to put the keyboard back where it was. */
  onClosed: () => void;
}) {
  const change = useChangeRole();
  const [chosen, setChosen] = useState(current);
  const id = useId();
  const now = useRef<HTMLInputElement>(null);
  const lines = whatChanges(current, chosen, viewerIsOwner);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !change.isPending) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        // On the role they have, where the arrow keys start from. Left alone it
        // goes to the first in the list, which is not the one that is chosen.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          now.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <DialogHeader>
          <DialogTitle className="pr-6 text-balance break-words">
            Change the role of {name}
          </DialogTitle>
          <DialogDescription>
            They are {aRole(current)} now. Choose what they should be.
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={change.isPending} className="space-y-2">
          <legend className="sr-only">New role</legend>
          {GIVEN_ROLES.map((role) => (
            <label
              key={role}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-control border border-border p-3 transition-colors duration-150 hover:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring",
                chosen === role &&
                  "border-primary-strong bg-primary-soft hover:bg-primary-soft",
              )}
            >
              <input
                ref={role === current ? now : undefined}
                type="radio"
                name={id}
                value={role}
                checked={chosen === role}
                // The name alone, or the description would be read out twice.
                aria-labelledby={`${id}-${role}-name`}
                aria-describedby={`${id}-${role}`}
                onChange={() => {
                  setChosen(role);
                  change.reset();
                }}
                className="mt-1 size-4 shrink-0 accent-[var(--primary)] outline-none"
              />
              <span className="min-w-0 font-medium">
                <span id={`${id}-${role}-name`}>{ROLE_NAME[role]}</span>
                {role === current ? (
                  <span className="font-normal text-muted-foreground"> (now)</span>
                ) : null}
                <span
                  id={`${id}-${role}`}
                  className="block text-sm font-normal text-pretty text-muted-foreground"
                >
                  {ROLE_DOES[role]}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        {/* Always there, so a screen reader hears it fill as the choice changes. */}
        <div role="status">
          {lines.length > 0 ? (
            <>
              <p className="text-sm font-medium">If you make them {aRole(chosen)}:</p>
              <ul className="list-disc space-y-1 pt-1.5 pl-5 text-sm text-pretty">
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          ) : null}
        </div>

        {change.error ? (
          <p role="alert" className="text-sm text-destructive">
            {change.error.message}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={change.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={chosen === current || change.isPending}
            onClick={() => {
              change.mutate({ userId, role: chosen }, { onSuccess: onClose });
            }}
          >
            {change.isPending
              ? "Saving…"
              : chosen === current
                ? "Choose a new role"
                : `Make them ${aRole(chosen)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
