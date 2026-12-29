"use client";

import { useState } from "react";
import Link from "next/link";
import {
  useCertificateTemplates,
  useUpdateOrganisationSettings,
  useUpdateTenant,
} from "@corelearn/api-client";
import { toId, type OrganisationSettings, type Tenant } from "@corelearn/contracts";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { Separator } from "@corelearn/ui/components/separator";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";

import { describeExpiry } from "@/features/admin/delivery/certificate-templates";

import { Field, NumberSetting, SettingsSection, numberProblem, same } from "./section";

const NONE = "__none__";

/** How learning works here: who may enrol, what to aim for, what finishing earns. */
export function LearningSection({
  tenant,
  organisation,
}: {
  tenant: Tenant;
  organisation: OrganisationSettings;
}) {
  const updateTenant = useUpdateTenant();
  const updateOrganisation = useUpdateOrganisationSettings();
  const templates = useCertificateTemplates();

  const initial = {
    selfEnrolment: tenant.settings.selfEnrolmentEnabled,
    weeklyGoal: String(tenant.settings.weeklyGoalMinutes),
    defaultCertificate:
      (organisation.defaultCertificateTemplateId as string | null) ?? NONE,
  };
  const [draft, setDraft] = useState<typeof initial | null>(null);
  const current = draft ?? initial;
  const set = (patch: Partial<typeof initial>) => {
    setDraft({ ...current, ...patch });
  };

  return (
    <SettingsSection
      id="learning"
      title="Learning"
      description={
        <>
          How learning works for everybody here. Points, badges and leaderboards are under{" "}
          <Link
            href="/admin/gamification"
            className="font-medium text-primary-strong hover:underline"
          >
            Gamification
          </Link>
          .
        </>
      }
      save={{
        dirty: draft !== null && !same(draft, initial),
        valid: numberProblem(current.weeklyGoal, 5, 1200) === null,
        pending: updateTenant.isPending || updateOrganisation.isPending,
        error: updateTenant.error ?? updateOrganisation.error,
        onDiscard: () => {
          setDraft(null);
        },
        onSave: async () => {
          if (
            current.selfEnrolment !== initial.selfEnrolment ||
            current.weeklyGoal !== initial.weeklyGoal
          ) {
            await updateTenant.mutateAsync({
              settings: {
                ...tenant.settings,
                selfEnrolmentEnabled: current.selfEnrolment,
                weeklyGoalMinutes: Number(current.weeklyGoal),
              },
            });
          }
          if (current.defaultCertificate !== initial.defaultCertificate) {
            await updateOrganisation.mutateAsync({
              defaultCertificateTemplateId:
                current.defaultCertificate === NONE
                  ? null
                  : toId(current.defaultCertificate),
            });
          }
          setDraft((now) => (now === draft ? null : now));
        },
      }}
    >
      <div>
        <SettingToggle
          id="self-enrolment"
          label="People can enrol themselves"
          description="Courses you open to the catalog can be joined by anybody here. Off, people only see what they have been given."
          checked={current.selfEnrolment}
          onChange={(selfEnrolment) => {
            set({ selfEnrolment });
          }}
        />
        <Separator />
        <div className="pt-3">
          <NumberSetting
            id="weekly-goal"
            label="Weekly learning goal"
            help="The target on everybody's home page, which fills up as they learn during the week."
            value={current.weeklyGoal}
            unit="min"
            min={5}
            max={1200}
            onChange={(weeklyGoal) => {
              set({ weeklyGoal });
            }}
          />
        </div>
      </div>

      <Field
        id="default-certificate"
        label="Default certificate"
        help={
          <>
            New courses award this until you choose otherwise in their settings. Change
            what it says and how long it lasts under{" "}
            <Link
              href="/admin/certificates"
              className="font-medium text-primary-strong hover:underline"
            >
              Certificates
            </Link>
            .
          </>
        }
      >
        <Select
          value={current.defaultCertificate}
          disabled={templates.isPending}
          onValueChange={(defaultCertificate) => {
            set({ defaultCertificate });
          }}
        >
          <SelectTrigger id="default-certificate" className="max-w-80">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No certificate</SelectItem>
            {(templates.data ?? []).map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name} ·{" "}
                {describeExpiry(template.expiresAfterDays).toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </SettingsSection>
  );
}
