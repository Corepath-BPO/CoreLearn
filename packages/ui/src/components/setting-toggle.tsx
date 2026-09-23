"use client";

import { Label } from "@corelearn/ui/components/label";
import { cn } from "@corelearn/ui/lib/utils";

export type SettingToggleProps = {
  id: string;
  label: string;
  /** One or two sentences on what turning it off actually does. */
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  className?: string;
};

/**
 * A labelled on/off setting.
 *
 * A real `role="switch"` button rather than a checkbox: these apply the moment
 * they are pressed, and a checkbox implies a form you still have to submit.
 * The label is the button's accessible name, so the whole row is one target
 * rather than a small square next to some text.
 */
export function SettingToggle({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
  className,
}: SettingToggleProps) {
  return (
    <div
      className={cn("flex items-start justify-between gap-6 py-3", className)}
    >
      <div className="min-w-0">
        <Label htmlFor={id} className="cursor-pointer text-base font-normal">
          {label}
        </Label>
        {description ? (
          <p className="pt-0.5 text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          onChange(!checked);
        }}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          checked ? "bg-primary" : "bg-input",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "inline-block size-4 rounded-full bg-background shadow-raised transition-transform duration-150",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}
