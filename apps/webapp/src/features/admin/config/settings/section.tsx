"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

/**
 * One section of the settings page, saved on its own.
 *
 * Every section works the same way: change what you like, then Save or
 * Discard, with "Saved" once it has. The page used to save half its fields on
 * a button and the other half on every keystroke, so a typed "120" went out
 * as 1, 12 and 120 — and nobody could tell which kind of field they were in.
 */
export function SettingsSection({
  id,
  title,
  description,
  children,
  save,
  tone = "default",
}: {
  id: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
  /** Absent for a section with nothing to save — its actions are its own buttons. */
  save?: {
    dirty: boolean;
    valid: boolean;
    pending: boolean;
    error: Error | null;
    /**
     * Drops the draft once it is stored, unless it was changed while it was
     * being saved: what was typed meanwhile is still to save.
     */
    onSave: () => Promise<unknown>;
    onDiscard: () => void;
  };
  tone?: "default" | "danger";
}) {
  const [saved, setSaved] = useState(false);
  useUnsavedChangesWarning(save?.dirty ?? false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!save?.dirty || !save.valid || save.pending) return;
    try {
      await save.onSave();
      setSaved(true);
    } catch {
      // Shown below, from save.error.
    }
  }

  const body = (
    <>
      <div className="pb-5">
        <h2
          id={`${id}-heading`}
          className={cn("font-display text-lg", tone === "danger" && "text-destructive")}
        >
          {title}
        </h2>
        <p className="max-w-reading pt-1 text-sm text-pretty text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="space-y-6">{children}</div>

      {save ? (
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          <Button type="submit" disabled={!save.dirty || !save.valid || save.pending}>
            {save.pending ? "Saving…" : "Save changes"}
          </Button>
          {save.dirty ? (
            <Button
              type="button"
              variant="ghost"
              disabled={save.pending}
              onClick={() => {
                save.onDiscard();
                setSaved(false);
              }}
            >
              Discard
            </Button>
          ) : null}
          <p
            aria-live="polite"
            className="flex items-center gap-1.5 text-sm text-muted-foreground"
          >
            {save.error ? (
              <span role="alert" className="text-destructive">
                {save.error.message} Nothing was saved.
              </span>
            ) : saved && !save.dirty ? (
              <>
                <Check weight={ICON_WEIGHT} aria-hidden className="text-primary-strong" />
                Saved
              </>
            ) : save.dirty ? (
              "Unsaved changes"
            ) : null}
          </p>
        </div>
      ) : null}
    </>
  );

  const className = cn(
    "scroll-mt-24 rounded-card border bg-card p-6",
    tone === "danger" ? "border-destructive/40" : "border-border",
  );

  return save ? (
    <form
      id={id}
      aria-labelledby={`${id}-heading`}
      className={className}
      noValidate
      onSubmit={(event) => {
        setSaved(false);
        void submit(event);
      }}
      onChange={() => {
        setSaved(false);
      }}
    >
      {body}
    </form>
  ) : (
    <section id={id} aria-labelledby={`${id}-heading`} className={className}>
      {body}
    </section>
  );
}

/** A label, a control and a line saying what it does — the shape of every field here. */
export function Field({
  id,
  label,
  help,
  error,
  children,
}: {
  id: string;
  label: string;
  help?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-2">{children}</div>
      {error ? (
        <p role="alert" className="pt-1.5 text-sm text-destructive">
          {error}
        </p>
      ) : help ? (
        <p
          id={`${id}-help`}
          className="max-w-reading pt-1.5 text-sm text-pretty text-muted-foreground"
        >
          {help}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A whole number with its unit — "3 days", "90 min" — checked when saved
 * rather than clamped while typed, so typing 120 is never interrupted at 1.
 */
export function NumberSetting({
  id,
  label,
  help,
  value,
  unit,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  help: ReactNode;
  value: string;
  unit: string;
  min: number;
  max: number;
  onChange: (next: string) => void;
}) {
  const problem = numberProblem(value, min, max);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-base font-normal">
          {label}
        </Label>
        <p className="max-w-reading pt-0.5 text-sm text-pretty text-muted-foreground">
          {help}
        </p>
        {problem ? (
          <p role="alert" className="pt-1 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Input
          id={id}
          inputMode="numeric"
          className="w-24 tabular-nums"
          value={value}
          aria-invalid={problem !== null}
          onChange={(event) => {
            onChange(event.target.value.replace(/[^0-9]/g, ""));
          }}
        />
        <span className="text-sm text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

/** Why a typed number will not do, or null. */
export function numberProblem(value: string, min: number, max: number): string | null {
  if (value.trim() === "") return "Enter a number.";
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    return `Between ${String(min)} and ${String(max)}.`;
  }
  return null;
}

/** Shallow-enough equality for a section's draft: plain values and arrays of them. */
export function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
