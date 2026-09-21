import { Lock, Medal } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import {
  ICON_WEIGHT,
  ICON_WEIGHT_ACTIVE,
  type PhosphorIcon,
} from "@corelearn/ui/lib/icon";

export type BadgeMedalProps = {
  name: string;
  /** What it takes to earn it. Shown for locked badges so they are a goal. */
  criteria: string;
  earned?: boolean;
  /** Date text like "Earned 4 Mar" — only meaningful once earned. */
  earnedOn?: string;
  icon?: PhosphorIcon;
  size?: "sm" | "default";
  className?: string;
};

/**
 * A badge, earned or locked.
 *
 * Locked badges stay legible rather than being greyed into invisibility: a
 * badge you cannot read is not a goal. The lock is an icon, the wording says
 * "Locked", and the criteria are always visible.
 */
export function BadgeMedal({
  name,
  criteria,
  earned = false,
  earnedOn,
  icon: CustomIcon,
  size = "default",
  className,
}: BadgeMedalProps) {
  const MedalIcon = CustomIcon ?? Medal;
  const diameter = size === "sm" ? "size-12" : "size-16";

  return (
    <div className={cn("flex flex-col items-center gap-2 text-center", className)}>
      <div
        className={cn(
          "relative flex items-center justify-center rounded-full",
          diameter,
          earned
            ? "bg-reward text-reward-foreground"
            : "border border-dashed border-input bg-muted text-muted-foreground",
        )}
      >
        <MedalIcon
          size={size === "sm" ? 22 : 30}
          weight={earned ? ICON_WEIGHT_ACTIVE : ICON_WEIGHT}
          aria-hidden
        />
        {!earned ? (
          <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full border border-border bg-card">
            <Lock size={11} weight={ICON_WEIGHT} aria-hidden />
          </span>
        ) : null}
      </div>

      <div>
        <p className={cn("font-medium", size === "sm" ? "text-xs" : "text-sm")}>{name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {earned ? (earnedOn ?? "Earned") : criteria}
        </p>
      </div>

      {/* Earned badges already say so in the visible date line; only the
          locked state needs the word adding for assistive tech. */}
      {earned ? null : <span className="sr-only">Locked</span>}
    </div>
  );
}
