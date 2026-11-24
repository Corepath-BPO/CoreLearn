"use client";

import { useState } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import { useTenant, useUpdateTenant } from "@corelearn/api-client";
import type { TenantSettings } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Separator } from "@corelearn/ui/components/separator";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { BrandPreview } from "@/features/admin/config/brand-preview";
import { LogoField } from "@/features/admin/config/logo-field";
import { HomeError } from "@/features/home/home-error";

/** Same shapes the contract accepts: an address, a path, or the file itself. */
const LOGO = /^(?:https?:\/\/\S+|\/\S*)$/i;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|svg\+xml|webp);base64,[A-Za-z0-9+/=]+$/;

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Organisation settings.
 *
 * Toggles save on the spot; the name and brand colour have a Save, because
 * they are typed rather than flipped and firing a mutation per keystroke on a
 * colour field would be absurd.
 */
export function AdminSettings() {
  const tenant = useTenant();
  const updateTenant = useUpdateTenant();

  const [draft, setDraft] = useState<{
    name: string;
    productName: string;
    brandColor: string;
    logoUrl: string;
    markUrl: string;
  } | null>(null);
  const [saved, setSaved] = useState(false);

  if (tenant.isPending) {
    return (
      <>
        <PageHeader title="Settings" description="How this works here." />
        <div className="max-w-2xl space-y-4" aria-busy>
          <Skeleton className="h-40 w-full rounded-card" />
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      </>
    );
  }

  if (tenant.error || !tenant.data) {
    return (
      <>
        <PageHeader title="Settings" />
        <HomeError
          error={tenant.error ?? new Error("Nothing came back.")}
          onRetry={() => void tenant.refetch()}
          title="Settings could not load"
        />
      </>
    );
  }

  const data = tenant.data;
  const settings = data.settings;
  const current = draft ?? {
    name: data.name,
    productName: data.productName ?? "",
    brandColor: data.brandColor,
    logoUrl: data.logoUrl ?? "",
    markUrl: data.markUrl ?? "",
  };
  const colourValid = HEX.test(current.brandColor);
  // Blank means "no logo", which is a valid answer. Anything else has to be
  // somewhere a browser can fetch an image from — including the file itself,
  // since phase 1 carries an uploaded one as a data URL.
  const logo = current.logoUrl.trim();
  const logoValid = logo.length === 0 || LOGO.test(logo) || DATA_IMAGE.test(logo);
  const mark = current.markUrl.trim();
  const markValid = mark.length === 0 || LOGO.test(mark) || DATA_IMAGE.test(mark);
  const dirty =
    draft !== null &&
    (draft.name !== data.name ||
      draft.productName !== (data.productName ?? "") ||
      draft.brandColor !== data.brandColor ||
      draft.logoUrl !== (data.logoUrl ?? "") ||
      draft.markUrl !== (data.markUrl ?? ""));

  function saveSettings(next: TenantSettings) {
    updateTenant.mutate({ settings: next });
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="How this works for everyone in this organisation."
        actions={
          <p
            aria-live="polite"
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            {updateTenant.isPending ? (
              "Saving…"
            ) : saved && !dirty ? (
              <>
                <Check weight={ICON_WEIGHT} aria-hidden className="text-primary-strong" />
                Saved
              </>
            ) : (
              ""
            )}
          </p>
        }
      />

      <div className="max-w-2xl space-y-6">
        <form
          className="space-y-4 rounded-card border border-border bg-card p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!dirty || !colourValid || !logoValid || !markValid) return;
            if (current.name.trim().length === 0) return;
            updateTenant.mutate(
              {
                name: current.name.trim(),
                // Blank means "call it what the organisation is called", so it
                // is sent as null rather than as an empty product name.
                productName:
                  current.productName.trim().length === 0
                    ? null
                    : current.productName.trim(),
                brandColor: current.brandColor,
                logoUrl: logo.length === 0 ? null : logo,
                markUrl: mark.length === 0 ? null : mark,
              },
              {
                onSuccess: () => {
                  setDraft(null);
                  setSaved(true);
                },
              },
            );
          }}
        >
          <h2 className="font-medium">Your organisation</h2>

          <div>
            <Label htmlFor="tenant-name">Name</Label>
            <Input
              id="tenant-name"
              value={current.name}
              className="mt-2"
              onChange={(event) => {
                setDraft({ ...current, name: event.target.value });
                setSaved(false);
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              The organisation itself. Shown on certificates and on the public
              verification page, where it has to match who you actually are.
            </p>
          </div>

          <div>
            <Label htmlFor="tenant-product">What people call it</Label>
            <Input
              id="tenant-product"
              value={current.productName}
              className="mt-2"
              placeholder={current.name.trim().length > 0 ? current.name : "Your name"}
              onChange={(event) => {
                setDraft({ ...current, productName: event.target.value });
                setSaved(false);
              }}
            />
            <p className="max-w-reading pt-1.5 text-sm text-pretty text-muted-foreground">
              {/*
                The two fields exist because they are used for different
                things, and the help text is where that gets explained — an
                administrator should not have to discover it by putting
                "Northwind Academy" on a certificate.
              */}
              The name in the header, on the sign-in screen and in the browser tab —
              &ldquo;Northwind Academy&rdquo; rather than &ldquo;Northwind Group&rdquo;.
              Leave it blank to use the organisation&rsquo;s name.
            </p>
          </div>

          <LogoField
            id="tenant-logo"
            label="Logo"
            purpose="LOGO"
            description="Shown in the header, on certificates and on the sign-in screen, in place of the CoreLearn mark. Leave it blank to use ours."
            value={current.logoUrl}
            valid={logoValid}
            onChange={(logoUrl) => {
              setDraft({ ...current, logoUrl });
              setSaved(false);
            }}
          />

          <LogoField
            id="tenant-mark"
            label="Square mark"
            purpose="MARK"
            description="For places too narrow for a wordmark — the collapsed sidebar. Leave it blank and the logo above is shrunk to fit, which works better for some logos than others."
            value={current.markUrl}
            valid={markValid}
            square
            onChange={(markUrl) => {
              setDraft({ ...current, markUrl });
              setSaved(false);
            }}
          />

          <div>
            <Label htmlFor="tenant-colour">Brand colour</Label>
            <div className="mt-2 flex items-center gap-3">
              <span
                aria-hidden
                className="size-9 shrink-0 rounded-control border border-border"
                style={{ backgroundColor: colourValid ? current.brandColor : undefined }}
              />
              <Input
                id="tenant-colour"
                value={current.brandColor}
                className="max-w-40 font-mono"
                aria-invalid={!colourValid}
                onChange={(event) => {
                  setDraft({ ...current, brandColor: event.target.value });
                  setSaved(false);
                }}
              />
            </div>
            {!colourValid ? (
              <p role="alert" className="pt-1.5 text-sm text-destructive">
                A six-digit hex colour, like #4a7a25.
              </p>
            ) : (
              <>
                <p className="pt-1.5 text-sm text-muted-foreground">
                  Everything green in the interface becomes this colour when you save.
                  Surfaces and status colours do not change.
                </p>
                <BrandPreview brandColor={current.brandColor} />
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="submit"
              disabled={
                !dirty ||
                !colourValid ||
                !logoValid ||
                !markValid ||
                updateTenant.isPending
              }
            >
              {updateTenant.isPending ? "Saving…" : "Save changes"}
            </Button>
            {dirty ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(null);
                }}
              >
                Discard
              </Button>
            ) : null}
          </div>
        </form>

        <section className="rounded-card border border-border bg-card p-6">
          <h2 className="pb-1 font-medium">How learning works here</h2>
          <p className="pb-2 text-sm text-pretty text-muted-foreground">
            These apply to everyone. Each one saves as you set it.
          </p>

          <SettingToggle
            id="self-enrolment"
            label="Learners can enrol themselves"
            description="Turning this off empties the catalog — people only see what has been assigned to them."
            checked={settings.selfEnrolmentEnabled}
            disabled={updateTenant.isPending}
            onChange={(next) => {
              saveSettings({ ...settings, selfEnrolmentEnabled: next });
            }}
          />

          <Separator />

          <div className="flex items-start justify-between gap-6 py-3">
            <div className="min-w-0">
              <Label htmlFor="weekly-goal" className="text-base font-normal">
                Suggested weekly goal
              </Label>
              <p className="pt-0.5 text-sm text-pretty text-muted-foreground">
                What the ring on the learner&rsquo;s home page counts up to.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Input
                id="weekly-goal"
                type="number"
                min={5}
                step={5}
                className="w-24"
                value={settings.weeklyGoalMinutes}
                disabled={updateTenant.isPending}
                onChange={(event) => {
                  const value = Math.max(5, Number(event.target.value) || 5);
                  saveSettings({ ...settings, weeklyGoalMinutes: value });
                }}
              />
              <span className="text-sm text-muted-foreground">min</span>
            </div>
          </div>

          <Separator />

          <div className="flex items-start justify-between gap-6 py-3">
            <div className="min-w-0">
              <Label htmlFor="expiry-days" className="text-base font-normal">
                Warn about expiring certificates
              </Label>
              <p className="pt-0.5 text-sm text-pretty text-muted-foreground">
                How many days ahead a certificate counts as expiring soon, on the
                learner&rsquo;s list and in the admin one.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Input
                id="expiry-days"
                type="number"
                min={0}
                className="w-24"
                value={settings.certificateExpiryRemindersDays}
                disabled={updateTenant.isPending}
                onChange={(event) => {
                  const value = Math.max(0, Number(event.target.value) || 0);
                  saveSettings({
                    ...settings,
                    certificateExpiryRemindersDays: value,
                  });
                }}
              />
              <span className="text-sm text-muted-foreground">days</span>
            </div>
          </div>
        </section>

        {updateTenant.error ? (
          <p role="alert" className="text-sm text-destructive">
            {updateTenant.error.message} Your change was not saved.
          </p>
        ) : null}
      </div>
    </>
  );
}
