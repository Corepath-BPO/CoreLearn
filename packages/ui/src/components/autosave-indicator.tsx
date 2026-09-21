import {
  CheckCircle,
  CircleNotch,
  CloudSlash,
  Warning,
} from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

export type AutosaveState = "idle" | "saving" | "saved" | "offline" | "error";

export type AutosaveIndicatorProps = {
  state: AutosaveState;
  /** e.g. "Saved 2 min ago". Replaces the default wording when given. */
  detail?: string;
  className?: string;
};

const STATES: Record<
  AutosaveState,
  { label: string; icon: PhosphorIcon | null; className: string; spin?: boolean }
> = {
  idle: {
    label: "All changes saved",
    icon: CheckCircle,
    className: "text-muted-foreground",
  },
  saving: {
    label: "Saving…",
    icon: CircleNotch,
    className: "text-muted-foreground",
    spin: true,
  },
  saved: { label: "Saved", icon: CheckCircle, className: "text-primary-strong" },
  offline: {
    label: "Offline, changes kept",
    icon: CloudSlash,
    className: "text-warning-foreground",
  },
  error: {
    label: "Could not save. Retrying…",
    icon: Warning,
    className: "text-destructive",
  },
};

/**
 * Autosave status for the course builder.
 *
 * Announced politely rather than assertively: the state changes on every
 * keystroke pause, and an assertive region would interrupt whatever the
 * author is dictating or reading.
 */
export function AutosaveIndicator({ state, detail, className }: AutosaveIndicatorProps) {
  const config = STATES[state];
  const Icon = config.icon;

  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        config.className,
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {Icon ? (
        <Icon
          size={14}
          weight={ICON_WEIGHT}
          className={cn(config.spin === true && "animate-spin")}
          aria-hidden
        />
      ) : null}
      {detail ?? config.label}
    </p>
  );
}
