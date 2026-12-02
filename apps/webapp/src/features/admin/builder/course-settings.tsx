"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { useCourseStagesAndLevels, useUpdateCourse } from "@corelearn/api-client";
import {
  COURSE_SUMMARY_PLACEHOLDER,
  FILE_RULES,
  toId,
  type CourseDetail,
  type UpdateCourseRequest,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { formatDuration } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { CategoryField } from "@/features/admin/builder/category-field";
import { InstructorsField } from "@/features/admin/builder/instructors-field";
import {
  labelOrNull,
  levelOptions,
  stageOptions,
} from "@/features/admin/builder/stage-level-options";
import { SuggestionField } from "@/features/admin/builder/suggestion-field";
import type { EditorHandle } from "@/features/admin/builder/unit-editor";
import { CertificatePicker } from "@/features/admin/delivery/certificate-picker";
import { UploadButton } from "@/features/files/upload-button";
import { describeRules } from "@/lib/check-upload";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const NO_DUE = "__none__";

/** The same people, in any order. */
function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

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
 *
 * It tells the builder when it has unsaved changes, so leaving for a lesson
 * asks first. As a tab it did not, and switching to the outline lost them.
 */
export function CourseSettings({
  course,
  categories,
  handle,
  onDirtyChange,
}: {
  course: CourseDetail;
  categories: readonly string[];
  handle?: Ref<EditorHandle>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const updateCourse = useUpdateCourse(course.id);
  const stagesAndLevels = useCourseStagesAndLevels();

  // The stand-in a new course is created with is shown as an empty box, not
  // as a summary somebody wrote — which is what it looked like.
  const storedSummary =
    course.summary === COURSE_SUMMARY_PLACEHOLDER ? "" : course.summary;

  const [form, setForm] = useState({
    title: course.title,
    summary: storedSummary,
    description: course.description,
    category: course.category,
    stage: course.stage ?? "",
    level: course.level ?? "",
    coverImageUrl: course.coverImageUrl ?? "",
    visibility: course.visibility,
    completionRule: course.completionRule,
    dueInDays: course.dueInDays === null ? NO_DUE : String(course.dueInDays),
    lessonsInOrder: course.lessonsInOrder,
    certificateTemplateId: course.certificateTemplateId as string | null,
    instructorIds: course.instructorIds.map(String),
  });
  const [saved, setSaved] = useState(false);

  const dirty =
    form.title !== course.title ||
    form.summary !== storedSummary ||
    form.description !== course.description ||
    form.category !== course.category ||
    labelOrNull(form.stage) !== course.stage ||
    labelOrNull(form.level) !== course.level ||
    form.coverImageUrl !== (course.coverImageUrl ?? "") ||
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
    const input: UpdateCourseRequest = {
      title: form.title.trim(),
      // Left blank, the stand-in stays: a course always has a summary.
      summary: form.summary.trim() === "" ? undefined : form.summary.trim(),
      description: form.description,
      category: form.category.trim(),
      // Blank is none. DECISIONS 272.
      stage: labelOrNull(form.stage),
      level: labelOrNull(form.level),
      coverImageUrl: form.coverImageUrl === "" ? null : form.coverImageUrl,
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
        if (dirty && form.category.trim().length > 0) save().catch(() => undefined);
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
            One sentence, shown in the catalog. It has to say what the course covers — a
            course nobody can tell apart from its title does not get picked.
          </p>
          <Textarea
            id="course-summary"
            rows={2}
            value={form.summary}
            placeholder="What somebody will be able to do after it, in one sentence."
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

        {/* The id is where the publish checklist's "Add one" lands. */}
        <div id="course-cover-field" className="scroll-mt-24">
          {/* Labelled by the upload control below; this names the group. */}
          <span className="text-sm leading-none font-medium">Cover image</span>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            Shown on the course card in the catalog. Without one, the card uses the
            course&apos;s initials. {describeRules(FILE_RULES.COURSE_COVER)}.
          </p>
          {form.coverImageUrl !== "" ? (
            // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image
            <img
              src={form.coverImageUrl}
              alt="The course's cover"
              className="mb-3 aspect-video w-full max-w-sm rounded-card border border-border object-cover"
            />
          ) : null}
          <div className="flex flex-wrap items-start gap-2">
            <UploadButton
              id="course-cover"
              label={
                form.coverImageUrl === ""
                  ? "Upload a cover image"
                  : "Replace the cover image"
              }
              params={{ purpose: "COURSE_COVER" }}
              rules={FILE_RULES.COURSE_COVER}
              onUploaded={(file) => {
                set("coverImageUrl", file.url);
              }}
            >
              {form.coverImageUrl === "" ? "Upload a cover" : "Replace the cover"}
            </UploadButton>
            {form.coverImageUrl !== "" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  set("coverImageUrl", "");
                }}
              >
                <Trash weight={ICON_WEIGHT} aria-hidden />
                Remove
              </Button>
            ) : null}
          </div>
        </div>

        <div>
          <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="course-category">Category</Label>
              <CategoryField
                id="course-category"
                value={form.category}
                known={categories}
                onChange={(value) => {
                  set("category", value);
                }}
              />
              {form.category.trim().length === 0 ? (
                <p className="pt-1.5 text-sm text-destructive">
                  Give the course a category.
                </p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="course-stage">Stage</Label>
              <SuggestionField
                id="course-stage"
                value={form.stage}
                options={stageOptions(stagesAndLevels.data?.stages ?? [])}
                placeholder="Optional"
                onChange={(value) => {
                  set("stage", value);
                }}
              />
            </div>

            <div>
              <Label htmlFor="course-level">Level</Label>
              <SuggestionField
                id="course-level"
                value={form.level}
                options={levelOptions(stagesAndLevels.data?.levels ?? [])}
                placeholder="Optional"
                onChange={(value) => {
                  set("level", value);
                }}
              />
            </div>
          </div>
          <p className="pt-2 text-sm text-muted-foreground">
            Stage is where in someone&apos;s development it belongs; level is the career
            level it is for. Both show in the courses list, and you can filter by them.
          </p>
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

      {/* Pinned, like the lesson editor's: the form is three cards long. */}
      <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
        {updateCourse.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {updateCourse.error.message}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          <Button
            type="submit"
            disabled={
              !dirty || form.category.trim().length === 0 || updateCourse.isPending
            }
          >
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
