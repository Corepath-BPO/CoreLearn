import { cn } from "@corelearn/ui/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@corelearn/ui/components/avatar";

export type AvatarGroupPerson = {
  readonly name: string;
  readonly avatarUrl?: string;
};

export type AvatarGroupProps = {
  people: readonly AvatarGroupPerson[];
  /** Beyond this, the rest collapse into a "+N" chip. */
  max?: number;
  size?: "sm" | "default";
  className?: string;
};

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Overlapping avatars for a group's members.
 *
 * The visible stack is decorative — the full list of names is in the
 * accessible label, because a screen reader reading five sets of initials is
 * worse than useless.
 */
export function AvatarGroup({
  people,
  max = 4,
  size = "default",
  className,
}: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const overflow = people.length - shown.length;
  const dimension = size === "sm" ? "size-7" : "size-9";

  return (
    <div
      className={cn("flex items-center", className)}
      role="img"
      aria-label={
        people.length === 0
          ? "No members"
          : `${String(people.length)} members: ${people.map((p) => p.name).join(", ")}`
      }
    >
      {shown.map((person, index) => (
        <Avatar
          key={`${person.name}-${String(index)}`}
          className={cn(
            dimension,
            "ring-2 ring-card",
            index > 0 && (size === "sm" ? "-ml-2" : "-ml-2.5"),
          )}
        >
          {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-primary-soft text-xs text-primary-soft-foreground">
            {initials(person.name)}
          </AvatarFallback>
        </Avatar>
      ))}

      {overflow > 0 ? (
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground tabular-nums ring-2 ring-card",
            dimension,
            size === "sm" ? "-ml-2" : "-ml-2.5",
          )}
          aria-hidden
        >
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}
