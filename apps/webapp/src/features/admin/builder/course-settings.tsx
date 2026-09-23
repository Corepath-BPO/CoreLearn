"use client";

import { useState } from "react";
import { useUpdateCourse } from "@corelearn/api-client";
import type { CourseDetail, UpdateCourseRequest } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { formatDuration } from "@corelearn/ui/lib/format";

import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const NO_DUE = "__none__";

/**
 * Everything about the course that is not its outline.
 *
 * A form with a Save rather than per-field autosave: these are decisions
 * taken together — visibility and a due date are the same thought — and
 * saving each keystroke would fire a mutation per character in the summary.
 *
 * Length and lesson count are shown but not editable. The contract calls them
 * "auto-summed from unit estimates; never entered by hand", and an input that
 * silently loses its value is worse than a number with an explanation.
 */
export function CourseSettings({
  course,
  categories,
}: {
  course: CourseDetail;
  categories: readonly string[];
}) {
  const updateCourse = useUpdateCourse(course.id);

  const [form, setForm] = useState({
    title: course.title,
    summary: course.summary,
    description: course.description,
    category: course.category,
    visibility: course.visibility,
    completionRule: course.completionRule,
    dueInDays: course.dueInDays === null ? NO_DUE : String(course.dueInDays),
  });
  const [saved, setSaved] = useState(false);

  const dirty =
    form.title !== course.title ||
    form.summary !== course.summary ||
    form.description !== course.description ||
    form.category !== course.category ||
    form.visibility !== course.visibility ||
    form.completionRule !== course.completionRule ||
    form.dueInDays !== (course.dueInDays === null ? NO_DUE : String(course.dueInDays));

  useUnsavedChangesWarning(dirty);

  function set<TKey extends keyof typeof form>(key: TKey, value: (typeof form)[TKey]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function save() {
    const input: UpdateCourseRequest = {
      title: form.title.trim(),
      summary: form.summary.trim(),
      description: form.description,
      category: form.category,
      visibility: form.visibility,
      completionRule: form.completionRule,
      dueInDays: form.dueInDays === NO_DUE ? null : Number(form.dueInDays),
    };
    updateCourse.mutate(input, {
      onSuccess: () => {
        setSaved(true);
      },
    });
  }

  return (
    <form
      className="max-w-2xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty) save();
      }}
    >
      <section className="space-y-4 rounded-card border border-border bg-card p-6">
        <h2 className="font-medium">What it is</h2>

        <div>
          <Label htmlFor="course-title">Title</Label>
          <Input
            id="course-title"
            value={form.title}
            className="mt-2"
            onChange={(event) => {
              set("title", event.target.value);
            }}
          />
        </div>

        <div>
          <Label htmlFor="course-summary">Summary</Label>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            One sentence, shown in the catalog. It has to say what the course
            covers — a course nobody can tell apart from its title does not get
            picked.
          </p>
          <Textarea
            id="course-summary"
            rows={2}
            value={form.summary}
            onChange={(event) => {
              set("summary", event.target.value);
            }}
          />
          {form.summary.trim().length > 0 && form.summary.trim().length < 20 ? (
            <p className="pt-1.5 text-sm text-warning-foreground">
              Too short to publish. The checklist will block it.
            </p>
          ) : null}
        </div>

        <div>
          {/* Not a <label>: see the note in the lesson content editor. */}
          <span className="text-sm leading-none font-medium">Description</span>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            Shown on the course page, above the outline.
          </p>
          <RichTextEditor
            label="Description"
            content={course.description}
            placeholder="Who this is for, and what they will be able to do afterwards."
            onChange={(description) => {
              set("description", description);
            }}
          />
        </div>

        <div className="max-w-56">
          <Label htmlFor="course-category">Category</Label>
          <Select
            value={form.category}
            onValueChange={(value) => {
              set("category", value);
            }}
          >
            <SelectTrigger id="course-category" className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categories.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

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
      </section>

      <section className="rounded-card border border-border bg-muted p-6">
        <h2 className="pb-1 font-medium">Worked out from the outline</h2>
        <p className="pb-4 text-sm text-pretty text-muted-foreground">
          These follow the lessons you add, so there is nothing to type.
        </p>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Lessons</dt>
            <dd className="font-medium tabular-nums">{course.unitCount}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Length</dt>
            <dd className="font-medium tabular-nums">
              {formatDuration(course.estimatedMinutes)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Web address</dt>
            <dd className="font-mono font-medium">/{course.slug}</dd>
          </div>
        </dl>
      </section>

      {updateCourse.error ? (
        <p role="alert" className="text-sm text-destructive">
          {updateCourse.error.message}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!dirty || updateCourse.isPending}>
          {updateCourse.isPending ? "Saving…" : "Save changes"}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {saved && !dirty ? "Saved" : ""}
        </p>
      </div>
    </form>
  );
}
