"use client";

import { useSession, useUsers } from "@corelearn/api-client";
import { fullName, type User } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { cn } from "@corelearn/ui/lib/utils";

/** "Ada", "Ada and Bo", "Ada, Bo and Cleo". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

function byName(a: User, b: User): number {
  return fullName(a).localeCompare(fullName(b));
}

/**
 * Who teaches the course: they build it, mark its work and see its learners
 * in the instructor area.
 *
 * An administrator ticks them, from the instructors and administrators — the
 * people who can teach. Everybody else sees the names, since it is an
 * administrator's decision. DECISIONS 217.
 */
export function InstructorsField({
  value,
  onChange,
}: {
  value: readonly string[];
  onChange: (instructorIds: string[]) => void;
}) {
  const session = useSession();
  const role = session.data?.user.role;
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
  const instructors = useUsers({ role: "INSTRUCTOR", limit: 100 });
  const admins = useUsers({ role: "ADMIN", limit: 100 });

  const chosen = new Set(value);
  const people = [...(instructors.data?.items ?? []), ...(admins.data?.items ?? [])]
    // A deactivated person is only listed while they are still on it, so
    // they can be taken off.
    .filter((person) => person.status !== "DEACTIVATED" || chosen.has(person.id))
    .sort(byName);

  if (instructors.isPending || admins.isPending) {
    return <Skeleton className="h-24 w-full" />;
  }

  if (!isAdmin) {
    const names = people.filter((person) => chosen.has(person.id)).map(fullName);
    return (
      <p className="text-sm text-pretty text-muted-foreground">
        {names.length === 0 ? "Nobody is teaching it." : `Taught by ${listOf(names)}.`} An
        administrator decides who teaches a course.
      </p>
    );
  }

  return (
    <fieldset>
      <legend className="sr-only">Instructors</legend>
      <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-card border border-border">
        {people.map((person) => {
          const teaches = chosen.has(person.id);
          return (
            <li key={person.id}>
              <label
                className={cn(
                  "flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-muted",
                  teaches && "bg-primary-soft hover:bg-primary-soft",
                )}
              >
                <Checkbox
                  checked={teaches}
                  onCheckedChange={(checked) => {
                    onChange(
                      checked === true
                        ? [...value, person.id]
                        : value.filter((id) => id !== person.id),
                    );
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {fullName(person)}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {person.email}
                  </span>
                </span>
                <Badge variant="outline">
                  {person.role === "INSTRUCTOR" ? "Instructor" : "Admin"}
                </Badge>
              </label>
            </li>
          );
        })}
      </ul>
      {people.length === 0 ? (
        <p className="pt-2 text-sm text-muted-foreground">
          Nobody here can teach yet. Invite somebody as an instructor first.
        </p>
      ) : null}
    </fieldset>
  );
}
