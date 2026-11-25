"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, Trash, X } from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourses,
  useAdminPath,
  useRemovePath,
  useSavePath,
} from "@corelearn/api-client";
import { toId } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { SortableList } from "@corelearn/ui/components/sortable-list";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatDuration, formatQuantity } from "@corelearn/ui/lib/format";

import { HomeError } from "@/features/home/home-error";
import { useAreaHref } from "@/lib/area";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { CertificatePicker } from "@/features/admin/delivery/certificate-picker";

function BuilderSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-64 w-full max-w-2xl rounded-card" />
    </div>
  );
}

/**
 * Building a path: which courses, in what order.
 *
 * A flat sortable list, unlike the course builder's nested one — a path has
 * one level, so `SortableList` is the right tool and the keyboard reorder it
 * already supports covers the whole interaction.
 *
 * The whole path saves in one go. Dragging a step does not fire a mutation,
 * because reordering three courses is a single decision, not three.
 */
export function PathBuilder({ pathId }: { pathId: string }) {
  const router = useRouter();
  const href = useAreaHref();
  const path = useAdminPath(pathId);
  const courses = useAdminCourses({ limit: 100 });
  const savePath = useSavePath();
  const removePath = useRemovePath();

  const [draft, setDraft] = useState<{
    title: string;
    description: string;
    courseIds: string[];
    enforceOrder: boolean;
    certificateTemplateId: string | null;
  } | null>(null);
  const [adding, setAdding] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const data = path.data;
  const current = draft ?? {
    title: data?.title ?? "",
    description: data?.description ?? "",
    courseIds: data?.courseIds ?? [],
    enforceOrder: data?.enforceOrder ?? true,
    certificateTemplateId: (data?.certificateTemplateId ?? null) as string | null,
  };

  /**
   * Worked out above the loading and error returns, because the warning it
   * feeds is a hook and a hook cannot be reached by only some renders.
   */
  const dirty =
    draft !== null &&
    data !== undefined &&
    (draft.title !== data.title ||
      draft.description !== data.description ||
      draft.enforceOrder !== data.enforceOrder ||
      draft.certificateTemplateId !== data.certificateTemplateId ||
      draft.courseIds.join() !== data.courseIds.join());

  useUnsavedChangesWarning(dirty);

  if (path.isPending) return <BuilderSkeleton />;

  if (path.error || !data) {
    return (
      <HomeError
        error={path.error ?? new Error("That path is not here.")}
        onRetry={() => void path.refetch()}
        title="This path could not load"
      />
    );
  }

  const allCourses = courses.data?.items ?? [];
  const courseById = new Map<string, (typeof allCourses)[number]>(
    allCourses.map((course) => [course.id, course]),
  );
  const steps = current.courseIds.map((id) => ({
    id,
    course: courseById.get(id),
  }));
  const available = allCourses.filter((course) => !current.courseIds.includes(course.id));

  const totalMinutes = steps.reduce(
    (sum, step) => sum + (step.course?.estimatedMinutes ?? 0),
    0,
  );

  return (
    <>
      <PageHeader
        title={data.title}
        description={`${formatQuantity(current.courseIds.length, "course")} · ${formatDuration(totalMinutes)}`}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href={href("/paths")}>
              <ArrowLeft weight={ICON_WEIGHT} />
              All paths
            </Link>
          </Button>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <a href={`/paths/${data.slug}`} target="_blank" rel="noopener noreferrer">
                Preview
              </a>
            </Button>
            <Button
              disabled={!dirty || savePath.isPending}
              onClick={() => {
                savePath.mutate(
                  {
                    pathId: toId(pathId),
                    title: current.title.trim(),
                    description: current.description.trim(),
                    courseIds: current.courseIds.map(toId),
                    enforceOrder: current.enforceOrder,
                    certificateTemplateId:
                      current.certificateTemplateId === null
                        ? null
                        : toId(current.certificateTemplateId),
                  },
                  {
                    onSuccess: () => {
                      setDraft(null);
                    },
                  },
                );
              }}
            >
              {savePath.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        }
      />

      <div className="max-w-2xl space-y-6">
        <section className="space-y-4 rounded-card border border-border bg-card p-6">
          <h2 className="font-medium">What it is</h2>
          <div>
            <Label htmlFor="path-title">Title</Label>
            <Input
              id="path-title"
              value={current.title}
              className="mt-2"
              onChange={(event) => {
                setDraft({ ...current, title: event.target.value });
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              The web address stays <span className="font-mono">/{data.slug}</span> —
              renaming does not break links people have already sent.
            </p>
          </div>
          <div>
            <Label htmlFor="path-description">Description</Label>
            <Textarea
              id="path-description"
              rows={2}
              value={current.description}
              className="mt-2"
              onChange={(event) => {
                setDraft({ ...current, description: event.target.value });
              }}
            />
          </div>
          <div className="max-w-64">
            <Label htmlFor="path-order">Order</Label>
            <Select
              value={current.enforceOrder ? "strict" : "any"}
              onValueChange={(value) => {
                setDraft({ ...current, enforceOrder: value === "strict" });
              }}
            >
              <SelectTrigger id="path-order" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="strict">Each step unlocks the next</SelectItem>
                <SelectItem value="any">Take them in any order</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <CertificatePicker
            id="path-certificate"
            value={current.certificateTemplateId}
            onChange={(templateId) => {
              setDraft({ ...current, certificateTemplateId: templateId });
            }}
          />
        </section>

        <section className="space-y-4 rounded-card border border-border bg-card p-6">
          <div>
            <h2 className="font-medium">The steps</h2>
            <p className="pt-1 text-sm text-muted-foreground">
              Drag to reorder, or use a handle and the arrow keys.
            </p>
          </div>

          {steps.length === 0 ? (
            <p className="rounded-card border border-dashed border-border px-4 py-8 text-center text-muted-foreground">
              No courses in this path yet.
            </p>
          ) : (
            <SortableList
              label="Path steps"
              items={steps}
              onReorder={(next) => {
                setDraft({ ...current, courseIds: next.map((step) => step.id) });
              }}
            >
              {(step, index) => (
                <div className="flex items-center gap-3">
                  <span className="w-5 shrink-0 text-sm text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {step.course?.title ?? "A course that no longer exists"}
                    </span>
                    {step.course ? (
                      <span className="block text-xs text-muted-foreground">
                        {formatDuration(step.course.estimatedMinutes)}
                        {step.course.status !== "PUBLISHED"
                          ? ` · ${step.course.status.toLowerCase()}`
                          : ""}
                      </span>
                    ) : null}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${step.course?.title ?? "this step"}`}
                    onClick={() => {
                      setDraft({
                        ...current,
                        courseIds: current.courseIds.filter((id) => id !== step.id),
                      });
                    }}
                  >
                    <X weight={ICON_WEIGHT} />
                  </Button>
                </div>
              )}
            </SortableList>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="path-add" className="sr-only">
              Add a course
            </Label>
            <Select
              value={adding}
              onValueChange={(value) => {
                setDraft({ ...current, courseIds: [...current.courseIds, value] });
                setAdding("");
              }}
            >
              <SelectTrigger id="path-add" className="w-64">
                <SelectValue placeholder="Add a course…" />
              </SelectTrigger>
              <SelectContent>
                {available.length === 0 ? (
                  <SelectItem value="__none__" disabled>
                    Everything is already in
                  </SelectItem>
                ) : (
                  available.map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.title}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {steps.length > 0 ? (
              <Badge variant="outline">
                <Plus weight={ICON_WEIGHT} aria-hidden />
                {formatDuration(totalMinutes)} in total
              </Badge>
            ) : null}
          </div>
        </section>

        {savePath.error ? (
          <p role="alert" className="text-sm text-destructive">
            {savePath.error.message}
          </p>
        ) : null}

        {dirty ? (
          <p className="text-sm text-muted-foreground">
            Unsaved changes. Nothing is applied until you press Save.
          </p>
        ) : null}

        <section className="rounded-card border border-destructive/40 bg-destructive/5 p-6">
          <h2 className="font-medium">Delete this path</h2>
          <p className="max-w-reading pt-1 pb-4 text-sm text-pretty text-muted-foreground">
            The path goes; the courses and everyone&rsquo;s progress on them stay. Nobody
            loses a course because the route to it was retired.
          </p>
          {confirmingDelete ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="destructive"
                disabled={removePath.isPending}
                onClick={() => {
                  removePath.mutate(pathId, {
                    onSuccess: () => {
                      router.push(href("/paths"));
                    },
                  });
                }}
              >
                {removePath.isPending ? "Deleting…" : "Yes, delete it"}
              </Button>
              <Button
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
              variant="outline"
              onClick={() => {
                setConfirmingDelete(true);
              }}
            >
              <Trash weight={ICON_WEIGHT} aria-hidden />
              Delete path
            </Button>
          )}
        </section>
      </div>
    </>
  );
}
