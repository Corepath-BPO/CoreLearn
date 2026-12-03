"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { useUpdateCourse } from "@corelearn/api-client";
import { toId, type CourseDetail, type UpdateCourseRequest } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Label } from "@corelearn/ui/components/label";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";

import { InstructorsField } from "@/features/admin/builder/instructors-field";
import type { EditorHandle } from "@/features/admin/builder/unit-editor";
import { CertificatePicker } from "@/features/admin/delivery/certificate-picker";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const NO_DUE = "__none__";

/** The same people, in any order. */
function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/**
 * How the course is delivered and who teaches it.
 *
 * What the course *is* — title, summary, cover, category — moved to Course
 * home, where learners read it (DECISIONS 276). What is left here is what
 * learners never see written down but feel: who can find it, what finishing
 * means, whether lessons unlock in order, when it is due, the certificate.
 *
 * A form with a Save rather than per-field autosave: these are decisions
 * taken together — visibility and a due date are the same thought.
 *
 * It tells the builder when it has unsaved changes, so leaving for a lesson
 * asks first. As a tab it did not, and switching to the outline lost them.
 */
export function CourseSettings({
  course,
  handle,
  onDirtyChange,
}: {
  course: CourseDetail;
  handle?: Ref<EditorHandle>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const updateCourse = useUpdateCourse(course.id);

  const [form, setForm] = useState({
    visibility: course.visibility,
    completionRule: course.completionRule,
    dueInDays: course.dueInDays === null ? NO_DUE : String(course.dueInDays),
    lessonsInOrder: course.lessonsInOrder,
    certificateTemplateId: course.certificateTemplateId as string | null,
    instructorIds: course.instructorIds.map(String),
  });
  const [saved, setSaved] = useState(false);

  const dirty =
    form.visibility !== course.visibility ||
    form.completionRule !== course.completionRule ||
    form.dueInDays !== (course.dueInDays === null ? NO_DUE : String(course.dueInDays)) ||
    form.lessonsInOrder !== course.lessonsInOrder ||
    form.certificateTemplateId !== course.certificateTemplateId ||
    !sameMembers(form.instructorIds, course.instructorIds);

  useUnsavedChangesWarning(dirty);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(
    () => () => {
      onDirtyChange(false);
    },
    [onDirtyChange],
  );

  function set<TKey extends keyof typeof form>(key: TKey, value: (typeof form)[TKey]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function save() {
    // Only this page's fields: what the course is lives on Course home, and
    // sending it from here would undo a change made there. DECISIONS 276.
    const input: UpdateCourseRequest = {
      visibility: form.visibility,
      completionRule: form.completionRule,
      dueInDays: form.dueInDays === NO_DUE ? null : Number(form.dueInDays),
      lessonsInOrder: form.lessonsInOrder,
      certificateTemplateId:
        form.certificateTemplateId === null ? null : toId(form.certificateTemplateId),
      // Only when changed: it is an administrator's to change, and sending it
      // unchanged from an instructor's form would be refused. DECISIONS 217.
      ...(sameMembers(form.instructorIds, course.instructorIds)
        ? {}
        : { instructorIds: form.instructorIds.map(toId) }),
    };
    await updateCourse.mutateAsync(input);
    setSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        // The error is on the mutation and shown above the button.
        if (dirty) save().catch(() => undefined);
      }}
    >
      <section className="space-y-4 rounded-card border border-border bg-card p-6">
        <h2 className="font-medium">How it is delivered</h2>

        <div className="max-w-64">
          <Label htmlFor="course-visibility">Who can find it</Label>
          <Select
            value={form.visibility}
            onValueChange={(value) => {
              set("visibility", value as CourseDetail["visibility"]);
            }}
          >
            <SelectTrigger id="course-visibility" className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CATALOG">Anyone, from the catalog</SelectItem>
              <SelectItem value="ASSIGNED_ONLY">Only people it is assigned to</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="max-w-80">
          <Label htmlFor="course-completion">What counts as finished</Label>
          <Select
            value={form.completionRule}
            onValueChange={(value) => {
              set("completionRule", value as CourseDetail["completionRule"]);
            }}
          >
            <SelectTrigger id="course-completion" className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL_UNITS">Every lesson done</SelectItem>
              <SelectItem value="ALL_UNITS_AND_PASS_QUIZZES">
                Every lesson done and every quiz passed
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* DECISIONS 267. Saved with the rest of the form, like every setting here. */}
        <div className="rounded-card border border-primary/30 bg-primary-soft/50 px-4 py-1">
          <SettingToggle
            id="course-lessons-in-order"
            label="Lessons unlock in order"
            description="Each lesson opens once the one before it is finished: a page read to the end, its must-watch video watched, a quiz passed, work handed in. Finished lessons stay open to look back at."
            checked={form.lessonsInOrder}
            onChange={(next) => {
              set("lessonsInOrder", next);
            }}
          />
          {form.lessonsInOrder ? (
            <p className="pb-3 text-sm text-pretty text-primary-soft-foreground">
              People already part-way through keep what they have finished. Everything
              after their first unfinished lesson locks until they finish it.
            </p>
          ) : null}
        </div>

        <div className="max-w-56">
          <Label htmlFor="course-due">Due</Label>
          <Select
            value={form.dueInDays}
            onValueChange={(value) => {
              set("dueInDays", value);
            }}
          >
            <SelectTrigger id="course-due" className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_DUE}>No due date</SelectItem>
              <SelectItem value="7">A week after it is assigned</SelectItem>
              <SelectItem value="14">Two weeks after</SelectItem>
              <SelectItem value="30">A month after</SelectItem>
              <SelectItem value="90">Three months after</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <CertificatePicker
          id="course-certificate"
          value={form.certificateTemplateId}
          onChange={(templateId) => {
            set("certificateTemplateId", templateId);
          }}
        />
      </section>

      <section className="space-y-3 rounded-card border border-border bg-card p-6">
        <div>
          <h2 className="font-medium">Who teaches it</h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            They can change it, mark its work and see how its learners are doing, in the
            instructor area.
          </p>
        </div>
        <InstructorsField
          value={form.instructorIds}
          onChange={(instructorIds) => {
            set("instructorIds", instructorIds);
          }}
        />
      </section>

      {/* Pinned, like the lesson editor's: the form is two cards long. */}
      <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
        {updateCourse.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {updateCourse.error.message}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || updateCourse.isPending}>
            {updateCourse.isPending ? "Saving…" : "Save changes"}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {dirty ? "Unsaved changes" : saved ? "Saved" : ""}
          </p>
        </div>
      </div>
    </form>
  );
}
