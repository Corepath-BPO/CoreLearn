"use client";

import { useState } from "react";
import { useUpdateOrganisationSettings, useUpdateTenant } from "@corelearn/api-client";
import {
  EmailSchema,
  type OrganisationSettings,
  type Tenant,
} from "@corelearn/contracts";

import { Input } from "@corelearn/ui/components/input";
import { Separator } from "@corelearn/ui/components/separator";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";

import { Field, NumberSetting, SettingsSection, numberProblem, same } from "./section";

/**
 * What the platform sends: who it is from, where replies go, and when the
 * reminders go out.
 */
export function EmailSection({
  tenant,
  organisation,
}: {
  tenant: Tenant;
  organisation: OrganisationSettings;
}) {
  const updateTenant = useUpdateTenant();
  const updateOrganisation = useUpdateOrganisationSettings();
  const platformName = tenant.productName ?? tenant.name;

  const initial = {
    fromName: organisation.emailFromName ?? "",
    replyTo: organisation.replyToEmail ?? "",
    dueSoonDays: String(tenant.settings.dueSoonDays),
    expiryDays: String(tenant.settings.certificateExpiryRemindersDays),
    weeklySummary: tenant.settings.weeklySummaryEnabled,
  };
  const [draft, setDraft] = useState<typeof initial | null>(null);
  const current = draft ?? initial;
  const set = (patch: Partial<typeof initial>) => {
    setDraft({ ...current, ...patch });
  };

  const replyProblem =
    current.replyTo.trim() !== "" &&
    !EmailSchema.safeParse(current.replyTo.trim()).success
      ? "Enter an email address, like training@yourcompany.com."
      : null;
  const valid =
    replyProblem === null &&
    numberProblem(current.dueSoonDays, 1, 30) === null &&
    numberProblem(current.expiryDays, 1, 365) === null;

  return (
    <SettingsSection
      id="email"
      title="Email and reminders"
      description="What people receive from the platform, and when. Each person can still turn off the kinds of email they do not want, under their own preferences."
      save={{
        dirty: draft !== null && !same(draft, initial),
        valid,
        pending: updateTenant.isPending || updateOrganisation.isPending,
        error: updateTenant.error ?? updateOrganisation.error,
        onDiscard: () => {
          setDraft(null);
        },
        onSave: async () => {
          if (
            current.fromName !== initial.fromName ||
            current.replyTo !== initial.replyTo
          ) {
            await updateOrganisation.mutateAsync({
              emailFromName:
                current.fromName.trim() === "" ? null : current.fromName.trim(),
              replyToEmail: current.replyTo.trim() === "" ? null : current.replyTo.trim(),
            });
          }
          if (
            current.dueSoonDays !== initial.dueSoonDays ||
            current.expiryDays !== initial.expiryDays ||
            current.weeklySummary !== initial.weeklySummary
          ) {
            await updateTenant.mutateAsync({
              settings: {
                ...tenant.settings,
                dueSoonDays: Number(current.dueSoonDays),
                certificateExpiryRemindersDays: Number(current.expiryDays),
                weeklySummaryEnabled: current.weeklySummary,
              },
            });
          }
          setDraft(null);
        },
      }}
    >
      <Field
        id="email-from"
        label="Sender name"
        help={`The name emails arrive from. Leave it blank to use "${platformName}".`}
      >
        <Input
          id="email-from"
          value={current.fromName}
          placeholder={platformName}
          className="max-w-96"
          onChange={(event) => {
            set({ fromName: event.target.value });
          }}
        />
      </Field>

      <Field
        id="email-reply"
        label="Reply-to address"
        error={replyProblem}
        help={
          tenant.supportEmail
            ? `When somebody replies to an email, it goes here. Leave it blank to send replies to your help contact, ${tenant.supportEmail}.`
            : "When somebody replies to an email, it goes here. Leave it blank and replies go nowhere anybody reads."
        }
      >
        <Input
          id="email-reply"
          type="email"
          value={current.replyTo}
          placeholder={tenant.supportEmail ?? "training@yourcompany.com"}
          className="max-w-96"
          onChange={(event) => {
            set({ replyTo: event.target.value });
          }}
        />
      </Field>

      <div className="space-y-4">
        <NumberSetting
          id="due-soon-days"
          label="Remind about due dates"
          help="How many days before something is due people get a reminder, and see it marked as due soon."
          value={current.dueSoonDays}
          unit="days before"
          min={1}
          max={30}
          onChange={(dueSoonDays) => {
            set({ dueSoonDays });
          }}
        />
        <Separator />
        <NumberSetting
          id="expiry-days"
          label="Warn about expiring certificates"
          help="How many days before a certificate runs out its holder is reminded, and it shows as expiring soon."
          value={current.expiryDays}
          unit="days before"
          min={1}
          max={365}
          onChange={(expiryDays) => {
            set({ expiryDays });
          }}
        />
        <Separator />
        <SettingToggle
          id="weekly-summary"
          label="Weekly summary email"
          description="A Monday email to each person about their week's learning. Off, nobody gets it, whatever their own preference."
          checked={current.weeklySummary}
          onChange={(weeklySummary) => {
            set({ weeklySummary });
          }}
        />
      </div>
    </SettingsSection>
  );
}
