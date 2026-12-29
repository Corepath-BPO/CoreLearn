"use client";

import { useState } from "react";
import { Copy, Check } from "@phosphor-icons/react/dist/ssr";
import { useUpdateTenant } from "@corelearn/api-client";
import { EmailSchema, isTimeZone, type Tenant } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { Field, SettingsSection, same } from "./section";

/** Every IANA zone the browser knows, for the suggestions list. */
function allTimeZones(): string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => string[];
  };
  return intl.supportedValuesOf?.("timeZone") ?? ["UTC"];
}

/**
 * Who the organisation is, where it lives, and who to ask.
 */
export function GeneralSection({ tenant }: { tenant: Tenant }) {
  const update = useUpdateTenant();
  const initial = {
    name: tenant.name,
    productName: tenant.productName ?? "",
    supportEmail: tenant.supportEmail ?? "",
    timeZone: tenant.timeZone,
  };
  const [draft, setDraft] = useState<typeof initial | null>(null);
  const current = draft ?? initial;
  const set = (patch: Partial<typeof initial>) => {
    setDraft({ ...current, ...patch });
  };

  const nameProblem =
    current.name.trim() === "" ? "The organisation needs a name." : null;
  const emailProblem =
    current.supportEmail.trim() !== "" &&
    !EmailSchema.safeParse(current.supportEmail.trim()).success
      ? "Enter an email address, like help@yourcompany.com."
      : null;
  const zoneProblem = isTimeZone(current.timeZone.trim())
    ? null
    : "Choose a time zone from the list, like America/Chicago.";

  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <SettingsSection
      id="general"
      title="General"
      description="Who your organisation is, where people sign in, and who they ask for help."
      save={{
        dirty: draft !== null && !same(draft, initial),
        valid: !nameProblem && !emailProblem && !zoneProblem,
        pending: update.isPending,
        error: update.error,
        onDiscard: () => {
          setDraft(null);
        },
        onSave: async () => {
          await update.mutateAsync({
            name: current.name.trim(),
            productName:
              current.productName.trim() === "" ? null : current.productName.trim(),
            supportEmail:
              current.supportEmail.trim() === "" ? null : current.supportEmail.trim(),
            timeZone: current.timeZone.trim(),
          });
          setDraft((now) => (now === draft ? null : now));
        },
      }}
    >
      <Field
        id="org-name"
        label="Organisation name"
        error={nameProblem}
        help="Your organisation's real name. It appears on certificates and on the page anyone can use to check one, so it should match who you are."
      >
        <Input
          id="org-name"
          value={current.name}
          onChange={(event) => {
            set({ name: event.target.value });
          }}
        />
      </Field>

      <Field
        id="org-product"
        label="Platform name"
        help={
          "What your people call this place, shown in the header, on the sign-in page, in the browser tab and in emails. A company called Acme Ltd might call it Acme Academy. Leave it blank to use the organisation name."
        }
      >
        <Input
          id="org-product"
          value={current.productName}
          placeholder={current.name.trim() || "Your organisation's name"}
          onChange={(event) => {
            set({ productName: event.target.value });
          }}
        />
      </Field>

      <SignInAddress />

      <Field
        id="org-support"
        label="Help contact"
        error={emailProblem}
        help="Shown on the sign-in page, so people stuck there know who to email. Replies to the platform's emails go here too, unless you set a reply-to address under Email."
      >
        <Input
          id="org-support"
          type="email"
          value={current.supportEmail}
          placeholder="help@yourcompany.com"
          onChange={(event) => {
            set({ supportEmail: event.target.value });
          }}
        />
      </Field>

      <Field
        id="org-timezone"
        label="Time zone"
        error={zoneProblem}
        help="Due dates and expiry dates in emails are written in this time zone."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="org-timezone"
            list="org-timezone-list"
            value={current.timeZone}
            autoComplete="off"
            className="max-w-72"
            onChange={(event) => {
              set({ timeZone: event.target.value });
            }}
          />
          <datalist id="org-timezone-list">
            {allTimeZones().map((zone) => (
              <option key={zone} value={zone} />
            ))}
          </datalist>
          {browserZone && browserZone !== current.timeZone ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                set({ timeZone: browserZone });
              }}
            >
              Use mine ({browserZone})
            </Button>
          ) : null}
        </div>
      </Field>
    </SettingsSection>
  );
}

/** Where people sign in: this page's own origin, which is the organisation's address. */
function SignInAddress() {
  const [copied, setCopied] = useState(false);
  const address = window.location.origin;

  return (
    <Field
      id="org-address"
      label="Sign-in address"
      help="Where your people sign in. Invitations link here; share it anywhere else they might look."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input id="org-address" value={address} readOnly className="max-w-80 font-mono" />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(address).then(() => {
              setCopied(true);
              setTimeout(() => {
                setCopied(false);
              }, 2000);
            });
          }}
        >
          {copied ? (
            <Check weight={ICON_WEIGHT} aria-hidden />
          ) : (
            <Copy weight={ICON_WEIGHT} aria-hidden />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </Field>
  );
}
