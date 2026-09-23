"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Plus, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { useGroups, useSaveGroup } from "@corelearn/api-client";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";

/**
 * Groups.
 *
 * A group is two things at once: a way to find people, and a rule that enrols
 * them. The card says both — members and what joining puts you on — because a
 * group with an auto-enrol list is the main way courses get assigned at scale
 * and its consequences should not be one click away.
 */
export function AdminGroups() {
  const groups = useGroups();
  const saveGroup = useSaveGroup();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  if (groups.isPending) {
    return (
      <>
        <PageHeader title="Groups" description="How people are organised." />
        <div className="grid gap-4 md:grid-cols-2" aria-busy>
          {[0, 1, 2, 3].map((card) => (
            <Skeleton key={card} className="h-32 w-full rounded-card" />
          ))}
        </div>
      </>
    );
  }

  if (groups.error) {
    return (
      <>
        <PageHeader title="Groups" />
        <HomeError
          error={groups.error}
          onRetry={() => void groups.refetch()}
          title="Groups could not load"
        />
      </>
    );
  }

  const items = groups.data ?? [];

  return (
    <>
      <PageHeader
        title="Groups"
        description="How people are organised, and what that puts them on."
        actions={
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            New group
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<NoCoursesIllustration />}
          title="No groups yet"
          body="A group is a set of people plus the courses everyone in it takes. Field engineers, new starters, the Leeds depot."
          action={
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              <Plus weight={ICON_WEIGHT} aria-hidden />
              Create the first group
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((group) => (
            <li key={group.id}>
              <Link
                href={`/admin/groups/${group.id}` as never}
                className="group flex h-full flex-col gap-3 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:border-input"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-lg group-hover:underline">
                    {group.name}
                  </h2>
                  <Badge variant="secondary">
                    <UsersThree weight={ICON_WEIGHT} aria-hidden />
                    {group.memberIds.length}
                  </Badge>
                </div>

                {group.description.length > 0 ? (
                  <p className="text-pretty text-muted-foreground">
                    {group.description}
                  </p>
                ) : null}

                <div className="mt-auto flex items-center gap-2 pt-2 text-sm text-muted-foreground">
                  <span>
                    {group.autoEnrollCourseIds.length + group.autoEnrollPathIds.length ===
                    0
                      ? "Enrols nobody on anything"
                      : `Enrols members on ${String(
                          group.autoEnrollCourseIds.length +
                            group.autoEnrollPathIds.length,
                        )}`}
                  </span>
                  <ArrowRight
                    size={16}
                    weight={ICON_WEIGHT}
                    aria-hidden
                    className="ml-auto text-primary-strong transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New group</DialogTitle>
            <DialogDescription>
              Members and auto-enrolment are set once it exists.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim().length === 0) return;
              saveGroup.mutate(
                {
                  groupId: null,
                  name: name.trim(),
                  description: description.trim(),
                  autoEnrollCourseIds: [],
                  autoEnrollPathIds: [],
                },
                {
                  onSuccess: () => {
                    setCreating(false);
                    setName("");
                    setDescription("");
                  },
                },
              );
            }}
          >
            <div>
              <Label htmlFor="group-name">Name</Label>
              <Input
                id="group-name"
                value={name}
                className="mt-2"
                placeholder="Field engineers"
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </div>
            <div>
              <Label htmlFor="group-description">Description</Label>
              <Textarea
                id="group-description"
                rows={2}
                value={description}
                className="mt-2"
                placeholder="Who belongs in here, in a sentence."
                onChange={(event) => {
                  setDescription(event.target.value);
                }}
              />
            </div>

            {saveGroup.error ? (
              <p role="alert" className="text-sm text-destructive">
                {saveGroup.error.message}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setCreating(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={name.trim().length === 0 || saveGroup.isPending}
              >
                {saveGroup.isPending ? "Creating…" : "Create the group"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
