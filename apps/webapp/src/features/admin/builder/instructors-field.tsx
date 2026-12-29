"use client";

import { useState } from "react";
import { useSession, useUser, useUsers } from "@corelearn/api-client";
import { fullName, type User, type UserSummary } from "@corelearn/contracts";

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
 *
 * Somebody on the list who has since been made a learner is still shown, so an
 * administrator can see that nobody is teaching it, or take them off. They
 * have no rights to the course meanwhile. DECISIONS 313.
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
  // Whoever was on it when this opened, so that taking somebody off leaves a
  // row to put them back with.
  const [initial] = useState(value);
  const people = [...(instructors.data?.items ?? []), ...(admins.data?.items ?? [])]
    // A deactivated person is only listed while they are still on it, so
    // they can be taken off.
    .filter((person) => person.status !== "DEACTIVATED" || chosen.has(person.id))
    .sort(byName);
  const listed = new Set<string>(people.map((person) => person.id));
  const others = initial.filter((id) => !listed.has(id));

  function toggle(personId: string, teaches: boolean) {
    onChange(teaches ? [...value, personId] : value.filter((id) => id !== personId));
  }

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
    // A fieldset is otherwise as wide as its longest line, off a phone's screen.
    <fieldset className="min-w-0">
      <legend className="sr-only">Instructors</legend>
      <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-card border border-border">
        {others.map((personId) => (
          <OtherPerson
            key={personId}
            personId={personId}
            teaches={chosen.has(personId)}
            onToggle={(teaches) => {
              toggle(personId, teaches);
            }}
          />
        ))}
        {people.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            teaches={chosen.has(person.id)}
            onToggle={(teaches) => {
              toggle(person.id, teaches);
            }}
          />
        ))}
      </ul>
      {people.length === 0 && others.length === 0 ? (
        <p className="pt-2 text-sm text-muted-foreground">
          Nobody here can teach yet. Invite somebody as an instructor first.
        </p>
      ) : null}
    </fieldset>
  );
}

function PersonRow({
  person,
  teaches,
  onToggle,
}: {
  person: Pick<UserSummary, "firstName" | "lastName" | "email" | "role">;
  teaches: boolean;
  onToggle: (teaches: boolean) => void;
}) {
  return (
    <li>
      <label
        className={cn(
          "flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-muted",
          teaches && "bg-primary-soft hover:bg-primary-soft",
        )}
      >
        <Checkbox
          checked={teaches}
          onCheckedChange={(checked) => {
            onToggle(checked === true);
          }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{fullName(person)}</span>
          {person.role === "LEARNER" ? (
            <span className="block text-xs text-pretty text-muted-foreground">
              A learner now, so they cannot teach it
            </span>
          ) : (
            <span className="block truncate text-xs text-muted-foreground">
              {person.email}
            </span>
          )}
        </span>
        <Badge variant="outline">
          {person.role === "LEARNER"
            ? "Learner"
            : person.role === "INSTRUCTOR"
              ? "Instructor"
              : "Admin"}
        </Badge>
      </label>
    </li>
  );
}

/** Somebody on the course whom neither list of people who can teach has. */
function OtherPerson({
  personId,
  teaches,
  onToggle,
}: {
  personId: string;
  teaches: boolean;
  onToggle: (teaches: boolean) => void;
}) {
  const person = useUser(personId);
  if (!person.data) return null;
  return <PersonRow person={person.data.user} teaches={teaches} onToggle={onToggle} />;
}
