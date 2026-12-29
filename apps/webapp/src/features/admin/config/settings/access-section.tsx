"use client";

import { useState } from "react";
import { Crown, X } from "@phosphor-icons/react/dist/ssr";
import {
  useTransferOwnership,
  useUpdateOrganisationSettings,
  useUsers,
} from "@corelearn/api-client";
import {
  EmailDomainSchema,
  normaliseEmailDomain,
  toId,
  type OrganisationSettings,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { SettingsSection, same } from "./section";

/** Who can be let in, and who owns the place. */
export function AccessSection({ organisation }: { organisation: OrganisationSettings }) {
  return (
    <>
      <DomainsSection organisation={organisation} />
      <OwnerSection organisation={organisation} />
    </>
  );
}

function DomainsSection({ organisation }: { organisation: OrganisationSettings }) {
  const update = useUpdateOrganisationSettings();
  const initial = organisation.allowedEmailDomains;
  const [draft, setDraft] = useState<string[] | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const domains = draft ?? initial;

  function add() {
    const parsed = EmailDomainSchema.safeParse(typed);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "That is not a domain.");
      return;
    }
    setProblem(null);
    setTyped("");
    if (!domains.includes(parsed.data)) setDraft([...domains, parsed.data].sort());
  }

  return (
    <SettingsSection
      id="access"
      title="Who can join"
      description="Limit invitations to your company's email addresses, so nobody is invited at a personal or mistyped one."
      save={{
        dirty: draft !== null && !same(draft, initial),
        valid: true,
        pending: update.isPending,
        error: update.error,
        onDiscard: () => {
          setDraft(null);
          setTyped("");
          setProblem(null);
        },
        onSave: async () => {
          await update.mutateAsync({ allowedEmailDomains: domains });
          setDraft((now) => (now === draft ? null : now));
        },
      }}
    >
      <div>
        <Label htmlFor="allowed-domain">Allowed email domains</Label>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input
            id="allowed-domain"
            value={typed}
            placeholder="yourcompany.com"
            className="max-w-64"
            aria-describedby="allowed-domain-help"
            onChange={(event) => {
              setTyped(event.target.value);
              setProblem(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                if (typed.trim() !== "") add();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={normaliseEmailDomain(typed) === ""}
            onClick={add}
          >
            Add
          </Button>
        </div>
        {problem ? (
          <p role="alert" className="pt-1.5 text-sm text-destructive">
            {problem}
          </p>
        ) : null}

        {domains.length > 0 ? (
          <ul className="flex flex-wrap gap-2 pt-3" aria-label="Allowed domains">
            {domains.map((domain) => (
              <li
                key={domain}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted py-1 pr-1 pl-3 font-mono text-sm"
              >
                @{domain}
                <button
                  type="button"
                  aria-label={`Remove ${domain}`}
                  className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  onClick={() => {
                    setDraft(domains.filter((d) => d !== domain));
                  }}
                >
                  <X size={12} weight={ICON_WEIGHT} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <p
          id="allowed-domain-help"
          className="max-w-reading pt-2 text-sm text-pretty text-muted-foreground"
        >
          {domains.length === 0
            ? "Anybody can be invited right now. Add your company's domain to allow only addresses there — subdomains count too."
            : `Only addresses at ${domains.map((d) => `@${d}`).join(", ")} can be invited. People already here are not affected.`}
        </p>
      </div>
    </SettingsSection>
  );
}

function OwnerSection({ organisation }: { organisation: OrganisationSettings }) {
  const owner = organisation.owner;
  const [handing, setHanding] = useState(false);

  return (
    <SettingsSection
      id="owner"
      title="Owner"
      description="One administrator owns the organisation. Only they can hand it over, deactivate another administrator, export everything, or delete it."
    >
      <div className="flex flex-wrap items-center gap-4 rounded-control border border-border p-4">
        <Crown
          size={24}
          weight={ICON_WEIGHT}
          aria-hidden
          className="text-primary-strong"
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {owner
              ? `${owner.firstName} ${owner.lastName}`.trim() || owner.email
              : "Nobody"}
            {organisation.viewerIsOwner ? (
              <span className="text-muted-foreground"> (you)</span>
            ) : null}
          </p>
          {owner ? (
            <p className="truncate text-sm text-muted-foreground">{owner.email}</p>
          ) : null}
        </div>
        {organisation.viewerIsOwner ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setHanding(true);
            }}
          >
            Hand over ownership
          </Button>
        ) : null}
      </div>

      {handing && owner ? (
        <HandOverDialog
          ownerId={owner.id}
          onClose={() => {
            setHanding(false);
          }}
        />
      ) : null}
    </SettingsSection>
  );
}

function HandOverDialog({ ownerId, onClose }: { ownerId: string; onClose: () => void }) {
  const admins = useUsers({ role: "ADMIN", status: "ACTIVE", limit: 100 });
  const transfer = useTransferOwnership();
  const [chosen, setChosen] = useState("");
  const candidates = (admins.data?.items ?? []).filter((user) => user.id !== ownerId);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hand over ownership</DialogTitle>
          <DialogDescription>
            They become the owner straight away, and you stay an administrator. Only they
            can hand it back.
          </DialogDescription>
        </DialogHeader>

        {admins.isPending ? (
          <p className="text-sm text-muted-foreground">Finding administrators…</p>
        ) : candidates.length === 0 ? (
          <p className="text-sm text-pretty">
            There is nobody to hand it to yet. Ownership can only go to another active
            administrator. Open somebody under Users and make them one first.
          </p>
        ) : (
          <div>
            <Label htmlFor="new-owner">New owner</Label>
            <Select value={chosen} onValueChange={setChosen}>
              <SelectTrigger id="new-owner" className="mt-2 w-full">
                <SelectValue placeholder="Choose an administrator" />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.firstName} {user.lastName} · {user.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {transfer.error ? (
          <p role="alert" className="text-sm text-destructive">
            {transfer.error.message}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={chosen === "" || transfer.isPending}
            onClick={() => {
              transfer.mutate({ userId: toId(chosen) }, { onSuccess: onClose });
            }}
          >
            {transfer.isPending ? "Handing over…" : "Hand over"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
