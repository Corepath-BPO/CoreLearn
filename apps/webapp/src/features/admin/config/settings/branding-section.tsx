"use client";

import { useState } from "react";
import { useUpdateTenant } from "@corelearn/api-client";
import type { Tenant } from "@corelearn/contracts";

import { Input } from "@corelearn/ui/components/input";

import { BrandPreview } from "@/features/admin/config/brand-preview";
import { LogoField } from "@/features/admin/config/logo-field";

import { Field, SettingsSection, same } from "./section";

const LOGO = /^(?:https?:\/\/\S+|\/\S*)$/i;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|svg\+xml|webp);base64,[A-Za-z0-9+/=]+$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Blank, an address, or a picture carried as itself. */
const logoOk = (value: string) => {
  const v = value.trim();
  return v === "" || LOGO.test(v) || DATA_IMAGE.test(v);
};

/**
 * How the platform looks: the organisation's logo, a small square version of
 * it, and its colour.
 */
export function BrandingSection({ tenant }: { tenant: Tenant }) {
  const update = useUpdateTenant();
  const initial = {
    logoUrl: tenant.logoUrl ?? "",
    markUrl: tenant.markUrl ?? "",
    brandColor: tenant.brandColor,
  };
  const [draft, setDraft] = useState<typeof initial | null>(null);
  const current = draft ?? initial;
  const set = (patch: Partial<typeof initial>) => {
    setDraft({ ...current, ...patch });
  };

  const colourValid = HEX.test(current.brandColor);

  return (
    <SettingsSection
      id="branding"
      title="Branding"
      description="Your logo and colour, in place of CoreLearn's — on every screen, on the sign-in page, in emails and on certificates."
      save={{
        dirty: draft !== null && !same(draft, initial),
        valid: colourValid && logoOk(current.logoUrl) && logoOk(current.markUrl),
        pending: update.isPending,
        error: update.error,
        onDiscard: () => {
          setDraft(null);
        },
        onSave: async () => {
          await update.mutateAsync({
            logoUrl: current.logoUrl.trim() === "" ? null : current.logoUrl.trim(),
            markUrl: current.markUrl.trim() === "" ? null : current.markUrl.trim(),
            brandColor: current.brandColor.toLowerCase(),
          });
          setDraft((now) => (now === draft ? null : now));
        },
      }}
    >
      <LogoField
        id="tenant-logo"
        label="Logo"
        purpose="LOGO"
        description="Shown in the header and on the sign-in page. A wide logo stands on its own in the header; a square one has your platform name beside it. Leave it blank to show just the name."
        value={current.logoUrl}
        valid={logoOk(current.logoUrl)}
        onChange={(logoUrl) => {
          set({ logoUrl });
        }}
      />

      <LogoField
        id="tenant-mark"
        label="Small logo"
        purpose="MARK"
        description="A square version for tight spaces, like the collapsed sidebar and the browser tab. Leave it blank and your logo is shrunk to fit."
        value={current.markUrl}
        valid={logoOk(current.markUrl)}
        square
        onChange={(markUrl) => {
          set({ markUrl });
        }}
      />

      <Field
        id="tenant-colour"
        label="Brand colour"
        error={colourValid ? null : "A six-digit colour code, like #4a7a25."}
        help="Buttons, links and highlights take this colour."
      >
        <div className="flex items-center gap-3">
          <input
            type="color"
            aria-label="Colour picker"
            value={colourValid ? current.brandColor : initial.brandColor}
            className="size-10 shrink-0 cursor-pointer rounded-control border border-border bg-transparent p-0.5"
            onChange={(event) => {
              set({ brandColor: event.target.value });
            }}
          />
          <Input
            id="tenant-colour"
            value={current.brandColor}
            className="max-w-36 font-mono"
            aria-invalid={!colourValid}
            onChange={(event) => {
              set({ brandColor: event.target.value.trim() });
            }}
          />
        </div>
        {colourValid ? <BrandPreview brandColor={current.brandColor} /> : null}
      </Field>
    </SettingsSection>
  );
}
