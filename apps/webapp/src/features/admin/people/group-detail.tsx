"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, MagnifyingGlass, Trash, Warning } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourses,
  useGroup,
  usePaths,
  useRemoveGroup,
  useSaveGroup,
  useSetGroupMembers,
  useUsers,
} from "@corelearn/api-client";
import { toId } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

type Tab = "members" | "enrolment";

function DetailSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-64 w-full max-w-3xl rounded-card" />
    </div>
  );
}

/**
 * One group: who is in it, and what that puts them on.
 *
 * Membership is a list of checkboxes over everyone rather than a search-and-add
 * flow, because the common edit is "everyone at the Leeds depot except Sam"
 * and a picker that only adds makes removals invisible.
 */
export function GroupDetailView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const group = useGroup(groupId);
  const users = useUsers({ limit: 200 });
  const courses = useAdminCourses({ limit: 100 });
  const paths = usePaths();

  const saveGroup = useSaveGroup();
  const setMembers = useSetGroupMembers();
  const removeGroup = useRemoveGroup();

  const [tab, setTab] = useState<Tab>("members");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<{
    name: string;
    description: string;
    courseIds: string[];
    pathIds: string[];
  } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const data = group.data;
  const current = draft ?? {
    name: data?.name ?? "",
    description: data?.description ?? "",
    courseIds: data?.autoEnrollCourseIds ?? [],
    pathIds: data?.autoEnrollPathIds ?? [],
  };

  const members = useMemo(
    () => new Set(data?.memberIds ?? []),
    [data?.memberIds],
  );

  const people = (users.data?.items ?? []).filter((person) => {
    if (search.trim().length === 0) return true;
    const needle = search.toLowerCase();
    return (
      `${person.firstName} ${person.lastName}`.toLowerCase().includes(needle) ||
      person.email.toLowerCase().includes(needle)
    );
  });

  /**
   * Worked out above the loading and error returns, because the warning it
   * feeds is a hook and a hook cannot be reached by only some renders.
   */
  const dirty =
    draft !== null &&
    data !== undefined &&
    (draft.name !== data.name ||
      draft.description !== data.description ||
      draft.courseIds.join() !== data.autoEnrollCourseIds.join() ||
      draft.pathIds.join() !== data.autoEnrollPathIds.join());

  useUnsavedChangesWarning(dirty);

  if (group.isPending) return <DetailSkeleton />;

  if (group.error || !data) {
    return (
      <HomeError
        error={group.error ?? new Error("That group is not here.")}
        onRetry={() => void group.refetch()}
        title="This group could not load"
      />
    );
  }

  function toggleMember(userId: string, joining: boolean) {
    const next = joining
      ? [...members, userId]
      : [...members].filter((id) => id !== userId);
    setMembers.mutate({ groupId: toId(groupId), userIds: next.map(toId) });
  }

  return (
    <>
      <PageHeader
        title={data.name}
        description={data.description.length > 0 ? data.description : undefined}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/admin/groups">
              <ArrowLeft weight={ICON_WEIGHT} />
              All groups
            </Link>
          </Button>
        }
        actions={
          <Badge variant="secondary">
            {data.memberIds.length === 1
              ? "1 member"
              : `${String(data.memberIds.length)} members`}
          </Badge>
        }
        below={
          <SegmentedControl
            label="What to edit"
            options={[
              { value: "members", label: "Members" },
              { value: "enrolment", label: "Enrolment and name" },
            ]}
            value={tab}
            onValueChange={setTab}
          />
        }
      />

      {tab === "members" ? (
        <div className="max-w-2xl">
          <div className="pb-4">
            <Label htmlFor="member-search" className="sr-only">
              Search people
            </Label>
            <div className="relative">
              <MagnifyingGlass
                size={18}
                weight={ICON_WEIGHT}
                aria-hidden
                className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="member-search"
                type="search"
                value={search}
                className="pl-9"
                placeholder="Search by name or email"
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
              />
            </div>
          </div>

          {setMembers.error ? (
            <p role="alert" className="pb-3 text-sm text-destructive">
              {setMembers.error.message}
            </p>
          ) : null}

          <ul className="divide-y divide-border rounded-card border border-border bg-card">
            {people.map((person) => {
              const isMember = members.has(person.id);
              return (
                <li key={person.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted",
                      isMember && "bg-primary-soft hover:bg-primary-soft",
                    )}
                  >
                    <Checkbox
                      checked={isMember}
                      disabled={setMembers.isPending}
                      onCheckedChange={(checked) => {
                        toggleMember(person.id, checked === true);
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {person.firstName} {person.lastName}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {person.email}
                      </span>
                    </span>
                    {person.status === "DEACTIVATED" ? (
                      <Badge variant="outline">Deactivated</Badge>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>

          {people.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              Nobody matches that search.
            </p>
          ) : null}

          {(data.autoEnrollCourseIds.length > 0 ||
            data.autoEnrollPathIds.length > 0) && (
            <p className="flex items-start gap-2 pt-4 text-sm text-muted-foreground">
              <Warning
                size={16}
                weight={ICON_WEIGHT}
                aria-hidden
                className="mt-0.5 shrink-0"
              />
              Adding somebody enrols them on what this group carries. Removing
              them leaves those courses with them — people keep what they were
              given.
            </p>
          )}
        </div>
      ) : (
        <form
          className="max-w-2xl space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!dirty || current.name.trim().length === 0) return;
            saveGroup.mutate(
              {
                groupId: toId(groupId),
                name: current.name.trim(),
                description: current.description.trim(),
                autoEnrollCourseIds: current.courseIds.map(toId),
                autoEnrollPathIds: current.pathIds.map(toId),
              },
              {
                onSuccess: () => {
                  setDraft(null);
                },
              },
            );
          }}
        >
          <section className="space-y-4 rounded-card border border-border bg-card p-6">
            <h2 className="font-medium">What it is called</h2>
            <div>
              <Label htmlFor="group-name">Name</Label>
              <Input
                id="group-name"
                value={current.name}
                className="mt-2"
                onChange={(event) => {
                  setDraft({ ...current, name: event.target.value });
                }}
              />
            </div>
            <div>
              <Label htmlFor="group-description">Description</Label>
              <Textarea
                id="group-description"
                rows={2}
                value={current.description}
                className="mt-2"
                onChange={(event) => {
                  setDraft({ ...current, description: event.target.value });
                }}
              />
            </div>
          </section>

          <section className="space-y-4 rounded-card border border-border bg-card p-6">
            <div>
              <h2 className="font-medium">Everyone in this group takes</h2>
              <p className="pt-1 text-sm text-pretty text-muted-foreground">
                Saving applies this to the people already in the group, not just
                to whoever joins next.
              </p>
            </div>

            <fieldset>
              <legend className="pb-2 text-sm font-medium">Courses</legend>
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-card border border-border p-3">
                {(courses.data?.items ?? []).map((course) => (
                  <label key={course.id} className="flex items-center gap-3">
                    <Checkbox
                      checked={current.courseIds.includes(course.id)}
                      onCheckedChange={(checked) => {
                        setDraft({
                          ...current,
                          courseIds: checked
                            ? [...current.courseIds, course.id]
                            : current.courseIds.filter((id) => id !== course.id),
                        });
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {course.title}
                    </span>
                    {course.status !== "PUBLISHED" ? (
                      <Badge variant="outline">{course.status.toLowerCase()}</Badge>
                    ) : null}
                  </label>
                ))}
              </div>
            </fieldset>

            {(paths.data ?? []).length > 0 ? (
              <fieldset>
                <legend className="pb-2 text-sm font-medium">Paths</legend>
                <div className="space-y-2 rounded-card border border-border p-3">
                  {(paths.data ?? []).map((path) => (
                    <label key={path.id} className="flex items-center gap-3">
                      <Checkbox
                        checked={current.pathIds.includes(path.id)}
                        onCheckedChange={(checked) => {
                          setDraft({
                            ...current,
                            pathIds: checked
                              ? [...current.pathIds, path.id]
                              : current.pathIds.filter((id) => id !== path.id),
                          });
                        }}
                      />
                      <span className="text-sm">{path.title}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </section>

          {saveGroup.error ? (
            <p role="alert" className="text-sm text-destructive">
              {saveGroup.error.message}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!dirty || saveGroup.isPending}>
              {saveGroup.isPending ? "Saving…" : "Save changes"}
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

          <section className="rounded-card border border-destructive/40 bg-destructive/5 p-6">
            <h2 className="font-medium">Delete this group</h2>
            <p className="max-w-reading pt-1 pb-4 text-sm text-pretty text-muted-foreground">
              The group goes; the people and their enrolments stay. Nobody loses
              a course because the group that gave it to them was tidied away.
            </p>
            {confirmingDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={removeGroup.isPending}
                  onClick={() => {
                    removeGroup.mutate(groupId, {
                      onSuccess: () => {
                        router.push("/admin/groups");
                      },
                    });
                  }}
                >
                  {removeGroup.isPending ? "Deleting…" : "Yes, delete it"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setConfirmingDelete(false);
                  }}
                >
                  Keep it
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setConfirmingDelete(true);
                }}
              >
                <Trash weight={ICON_WEIGHT} aria-hidden />
                Delete group
              </Button>
            )}
          </section>
        </form>
      )}
    </>
  );
}
