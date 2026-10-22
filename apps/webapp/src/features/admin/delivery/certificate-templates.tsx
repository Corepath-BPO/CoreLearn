"use client";

import { useState } from "react";
import { PencilSimple, Plus } from "@phosphor-icons/react/dist/ssr";
import {
  useCertificateTemplates,
  useSaveCertificateTemplate,
} from "@corelearn/api-client";
import type { CertificateTemplateSummary } from "@corelearn/contracts";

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
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/** "Never expires", "Lasts a year", "Lasts 90 days". */
export function describeExpiry(days: number | null): string {
  if (days === null) return "Never expires";
  if (days === 365) return "Lasts a year";
  return `Lasts ${String(days)} ${days === 1 ? "day" : "days"}`;
}

/**
 * What the organisation can award, by name and lifetime.
 *
 * A course or path names one of these in its settings, and finishing it
 * issues a certificate from it. Every organisation starts with one; this is
 * where more are added and where a lifetime is set — a forklift licence that
 * lapses after a year is a different certificate from an induction that never
 * does. The layout is the standard one for now; see docs/DECISIONS.md 195.
 */
export function CertificateTemplates() {
  const templates = useCertificateTemplates();
  const [editing, setEditing] = useState<CertificateTemplateSummary | "new" | null>(null);

  return (
    <section
      aria-labelledby="templates-heading"
      className="mt-10 max-w-3xl rounded-card border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
        <div>
          <h2 id="templates-heading" className="font-medium">
            Templates
          </h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            What a course or path awards. Choose one in a course&rsquo;s settings or in
            the path builder.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditing("new");
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          New template
        </Button>
      </div>

      {templates.isPending ? (
        <div className="space-y-2" aria-busy>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : templates.error ? (
        <p role="alert" className="text-sm text-destructive">
          {templates.error.message}
        </p>
      ) : templates.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No templates yet. Add one, and courses can start awarding certificates.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-control border border-border">
          {templates.data.map((template) => (
            <li key={template.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{template.name}</p>
                <p className="text-sm text-muted-foreground">
                  {describeExpiry(template.expiresAfterDays)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${template.name}`}
                onClick={() => {
                  setEditing(template);
                }}
              >
                <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing !== null ? (
        <TemplateDialog
          key={editing === "new" ? "new" : editing.id}
          template={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
    </section>
  );
}

function TemplateDialog({
  template,
  onClose,
}: {
  template: CertificateTemplateSummary | null;
  onClose: () => void;
}) {
  const save = useSaveCertificateTemplate();
  const [name, setName] = useState(template?.name ?? "Certificate of completion");
  const [expires, setExpires] = useState(template?.expiresAfterDays != null);
  const [days, setDays] = useState(String(template?.expiresAfterDays ?? 365));

  const dayCount = Number(days);
  const daysValid =
    !expires || (Number.isInteger(dayCount) && dayCount >= 1 && dayCount <= 3650);
  const canSave = name.trim().length > 0 && daysValid && !save.isPending;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
          <DialogDescription>
            {template
              ? "Certificates already issued keep the expiry they were issued with."
              : "It uses the standard layout: the learner's name, the course, the date and a code anybody can check."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSave) return;
            save.mutate(
              {
                templateId: template?.id ?? null,
                input: { name: name.trim(), expiresAfterDays: expires ? dayCount : null },
              },
              { onSuccess: onClose },
            );
          }}
        >
          <div>
            <Label htmlFor="template-name">Name</Label>
            <Input
              id="template-name"
              value={name}
              className="mt-2"
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={expires}
                className="size-4 accent-[var(--primary)]"
                onChange={(event) => {
                  setExpires(event.target.checked);
                }}
              />
              Certificates from this expire
            </label>
            {expires ? (
              <div className="max-w-40">
                <Label htmlFor="template-days">After how many days</Label>
                <Input
                  id="template-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={days}
                  className="mt-2"
                  aria-invalid={!daysValid}
                  onChange={(event) => {
                    setDays(event.target.value);
                  }}
                />
                {!daysValid ? (
                  <p className="pt-1.5 text-sm text-destructive">
                    Between 1 and 3650 days.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {save.error ? (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              {save.isPending ? "Saving…" : template ? "Save changes" : "Create template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
