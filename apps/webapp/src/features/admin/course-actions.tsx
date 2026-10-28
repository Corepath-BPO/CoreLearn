"use client";

import Link from "next/link";
import {
  Archive,
  ArrowCounterClockwise,
  DotsThree,
  PencilSimple,
  Trash,
} from "@phosphor-icons/react/dist/ssr";
import {
  useArchiveCourse,
  useCourseDeleteCheck,
  useDeleteCourse,
  usePublishCourse,
  useSession,
} from "@corelearn/api-client";
import {
  hasPermission,
  type CourseDeleteCheck,
  type CourseStatus,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatUnitCount } from "@corelearn/ui/lib/format";

import { useAreaHref } from "@/lib/area";

/** What a course action needs to know about the course it is for. */
export type ActionCourse = {
  id: string;
  title: string;
  status: CourseStatus;
  unitCount: number;
};

export type CourseAction = "archive" | "restore" | "delete";

/** Which of the three this person may do, as the API decides it. */
export function useCourseActionRights() {
  const session = useSession();
  const can = (permission: Parameters<typeof hasPermission>[1]) =>
    session.data ? hasPermission(session.data, permission) : false;

  return {
    archive: can("course:publish") || can("course:delete"),
    restore: can("course:publish"),
    delete: can("course:delete"),
  };
}

/** A course row's "…": open it, archive or restore it, delete it. */
export function CourseActionsMenu({
  course,
  onChoose,
}: {
  course: ActionCourse;
  onChoose: (action: CourseAction) => void;
}) {
  const rights = useCourseActionRights();
  const href = useAreaHref();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${course.title}`}>
          <DotsThree weight="bold" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={href(`/courses/${course.id}`)}>
            <PencilSimple weight={ICON_WEIGHT} aria-hidden />
            Open in the builder
          </Link>
        </DropdownMenuItem>
        {course.status === "PUBLISHED" && rights.archive ? (
          <DropdownMenuItem
            onSelect={() => {
              onChoose("archive");
            }}
          >
            <Archive weight={ICON_WEIGHT} aria-hidden />
            Archive
          </DropdownMenuItem>
        ) : null}
        {course.status === "ARCHIVED" && rights.restore ? (
          <DropdownMenuItem
            onSelect={() => {
              onChoose("restore");
            }}
          >
            <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
            Restore
          </DropdownMenuItem>
        ) : null}
        {rights.delete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onChoose("delete");
              }}
            >
              <Trash weight={ICON_WEIGHT} aria-hidden />
              Delete course
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${String(n)} ${many}`;
}

/** What else goes when the course does, a sentence each; empty when nothing. */
function alsoUndone(check: CourseDeleteCheck): string {
  return [
    check.paths > 0
      ? `It comes out of ${count(check.paths, "learning path", "learning paths")}.`
      : "",
    check.groups > 0
      ? `${count(check.groups, "group stops", "groups stop")} enrolling new members on it.`
      : "",
    check.dependents > 0
      ? `${count(check.dependents, "course stops", "courses stop")} asking for it to be finished first.`
      : "",
  ]
    .filter((sentence) => sentence.length > 0)
    .join(" ");
}

function whatGoes(course: ActionCourse): string {
  if (course.unitCount === 0) return "It has no lessons yet.";
  if (course.unitCount === 1) return "Its one lesson goes with it.";
  return `Its ${formatUnitCount(course.unitCount)} go with it, quizzes and assignments included.`;
}

/**
 * The question each action asks before it is done.
 *
 * Archive and Restore ask too, here, though the builder's Archive does not:
 * from a list, a slip of the pointer lands on the wrong row, and the dialog
 * is also where a refusal is shown — Restore runs the publishing checklist,
 * which an archived course may no longer pass.
 *
 * Delete asks the API first what deleting would take. A course somebody has
 * been enrolled on cannot be deleted at all, and the question becomes why,
 * with Archive offered instead while it is not archived already.
 */
export function CourseActionDialog({
  course,
  action,
  onClose,
  onDeleted,
}: {
  course: ActionCourse | null;
  action: CourseAction | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const courseId = course?.id ?? "";
  const archive = useArchiveCourse(courseId);
  const restore = usePublishCourse(courseId);
  const remove = useDeleteCourse();
  const check = useCourseDeleteCheck(courseId, course !== null && action === "delete");

  function close() {
    archive.reset();
    restore.reset();
    remove.reset();
    onClose();
  }

  const open = course !== null && action !== null;
  const title = course?.title ?? "this course";

  if (action === "archive" || action === "restore") {
    const archiving = action === "archive";
    const mutation = archiving ? archive : restore;
    return (
      <ConfirmDialog
        open={open}
        tone="default"
        title={archiving ? `Archive “${title}”?` : `Restore “${title}”?`}
        body={
          archiving
            ? "It leaves the catalogue and nobody new can be enrolled. Everyone already on it keeps their place and their record."
            : "It goes back to being published, as it was before it was archived. It has to pass the publishing checklist again."
        }
        confirmLabel={archiving ? "Archive course" : "Restore course"}
        pendingLabel={archiving ? "Archiving…" : "Restoring…"}
        pending={mutation.isPending}
        error={mutation.error?.message ?? null}
        onConfirm={() => {
          mutation.mutate(undefined, { onSuccess: close });
        }}
        onCancel={close}
      />
    );
  }

  if (!course || !check.data) {
    return (
      <ConfirmDialog
        open={open}
        title={`Delete “${title}”?`}
        body={
          check.error
            ? "Whether it can be deleted could not be checked."
            : "Checking whether anybody has been enrolled on it…"
        }
        confirmLabel="Delete course"
        pendingLabel="Deleting…"
        confirmDisabled
        error={check.error?.message ?? null}
        onConfirm={() => undefined}
        onCancel={close}
      />
    );
  }

  if (!check.data.canDelete) {
    const why =
      check.data.enrolments > 0
        ? `${count(check.data.enrolments, "person has", "people have")} been enrolled on it, and their progress and certificates refer to it, so it cannot be deleted.`
        : "Certificates have been awarded for it, so it cannot be deleted.";

    if (course.status === "ARCHIVED") {
      return (
        <ConfirmDialog
          open={open}
          title={`“${title}” cannot be deleted`}
          body={`${why} It is archived, which is as far as it goes: out of the catalogue, with everyone’s record kept.`}
          cancelLabel="Close"
          onCancel={close}
        />
      );
    }

    return (
      <ConfirmDialog
        open={open}
        tone="default"
        title={`“${title}” cannot be deleted`}
        body={`${why} Archive it instead: it leaves the catalogue, and everyone’s record stays.`}
        confirmLabel="Archive instead"
        pendingLabel="Archiving…"
        pending={archive.isPending}
        error={archive.error?.message ?? null}
        onConfirm={() => {
          archive.mutate(undefined, { onSuccess: close });
        }}
        onCancel={close}
      />
    );
  }

  return (
    <ConfirmDialog
      open={open}
      title={`Delete “${title}”?`}
      body={[whatGoes(course), alsoUndone(check.data), "This cannot be undone."]
        .filter((sentence) => sentence.length > 0)
        .join(" ")}
      confirmLabel="Delete course"
      pendingLabel="Deleting…"
      pending={remove.isPending}
      error={remove.error?.message ?? null}
      onConfirm={() => {
        remove.mutate(course.id, {
          onSuccess: () => {
            close();
            onDeleted?.();
          },
        });
      }}
      onCancel={close}
    />
  );
}
