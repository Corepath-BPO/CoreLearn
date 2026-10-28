"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Path as PathIcon, Plus } from "@phosphor-icons/react/dist/ssr";
import { usePaths, useSavePath } from "@corelearn/api-client";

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
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { useAreaHref } from "@/lib/area";

/** Learning paths, from the authoring side. */
export function AdminPaths() {
  const router = useRouter();
  const href = useAreaHref();
  const paths = usePaths();
  const savePath = useSavePath();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");

  if (paths.isPending) {
    return (
      <>
        <PageHeader title="Learning paths" description="Courses in a deliberate order." />
        <div className="grid gap-4 md:grid-cols-2" aria-busy>
          {[0, 1, 2].map((card) => (
            <Skeleton key={card} className="h-32 w-full rounded-card" />
          ))}
        </div>
      </>
    );
  }

  if (paths.error) {
    return (
      <>
        <PageHeader title="Learning paths" />
        <HomeError
          error={paths.error}
          onRetry={() => void paths.refetch()}
          title="Paths could not load"
        />
      </>
    );
  }

  const items = paths.data ?? [];

  return (
    <>
      <PageHeader
        title="Learning paths"
        description="Courses in a deliberate order, with one certificate at the end."
        actions={
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            New path
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<NoCoursesIllustration />}
          title="No paths yet"
          body="A path strings courses into a route — everything a new starter needs, in the order to take it."
          action={
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              <Plus weight={ICON_WEIGHT} aria-hidden />
              Create the first path
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((path) => (
            <li key={path.id}>
              <Link
                href={href(`/paths/${path.id}`)}
                className="group flex h-full flex-col gap-3 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:border-input"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                  <PathIcon size={20} weight={ICON_WEIGHT} aria-hidden />
                </span>
                <h2 className="font-display text-lg group-hover:underline">
                  {path.title}
                </h2>
                <p className="text-pretty text-muted-foreground">{path.description}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">
                  <span>
                    {path.courseIds.length}{" "}
                    {path.courseIds.length === 1 ? "course" : "courses"}
                  </span>
                  <Badge variant="outline">
                    {path.enforceOrder ? "In order" : "Any order"}
                  </Badge>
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
            <DialogTitle>New path</DialogTitle>
            <DialogDescription>
              Courses and order are set once it exists.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (title.trim().length === 0) return;
              savePath.mutate(
                {
                  pathId: null,
                  title: title.trim(),
                  description: "",
                  courseIds: [],
                  enforceOrder: true,
                  certificateTemplateId: null,
                },
                {
                  onSuccess: (path) => {
                    setCreating(false);
                    setTitle("");
                    router.push(href(`/paths/${path.id}`));
                  },
                },
              );
            }}
          >
            <div>
              <Label htmlFor="path-title">Title</Label>
              <Input
                id="path-title"
                value={title}
                className="mt-2"
                placeholder="First 30 Days"
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
              />
            </div>

            {savePath.error ? (
              <p role="alert" className="text-sm text-destructive">
                {savePath.error.message}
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
                disabled={title.trim().length === 0 || savePath.isPending}
              >
                {savePath.isPending ? "Creating…" : "Create and open"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
