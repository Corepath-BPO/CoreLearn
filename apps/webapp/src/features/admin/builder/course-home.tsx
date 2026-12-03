"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import {
  ArrowRight,
  CheckCircle,
  ImageSquare,
  Info,
  ListDashes,
  Trash,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  useCourseStagesAndLevels,
  usePublishCheck,
  useUpdateCourse,
} from "@corelearn/api-client";
import {
  COURSE_SUMMARY_PLACEHOLDER,
  FILE_RULES,
  type CourseDetail,
  type PublishIssue,
  type UpdateCourseRequest,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { formatDuration, formatUnitCount } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { CategoryField } from "@/features/admin/builder/category-field";
import { labelOrNull, levelOptions, stageOptions } from "@/lib/course-labels";
import { SuggestionField } from "@/features/admin/builder/suggestion-field";
import type { EditorHandle } from "@/features/admin/builder/unit-editor";
import { UploadButton } from "@/features/files/upload-button";
import { describeRules } from "@/lib/check-upload";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

/** What each kind of issue's button says; where it goes is the builder's to decide. */
const FIX_LABELS: Record<PublishIssue["code"], string> = {
  NO_SUMMARY: "Write it",
  NO_COVER_IMAGE: "Add one",
  EMPTY_SECTION: "Show me",
  EMPTY_UNIT: "Open the lesson",
  QUIZ_WITHOUT_CORRECT_ANSWER: "Open the quiz",
};

/**
 * The pre-publish checklist.
 *
 * Blocking items first, because a warning read before a blocker wastes the
 * reader's attention on the thing that was not stopping them. Each item says
 * what is wrong in the author's own terms rather than naming a rule.
 */
function PublishPanel({
  courseId,
  onFix,
}: {
  courseId: string;
  /** Takes the author to the thing that needs fixing. */
  onFix: (issue: PublishIssue) => void;
}) {
  const check = usePublishCheck(courseId);

  if (check.isPending) return <Skeleton className="h-28 w-full rounded-card" />;
  if (!check.data) return null;

  const { issues, canPublish } = check.data;
  const blocking = issues.filter((issue) => issue.blocking);
  const warnings = issues.filter((issue) => !issue.blocking);

  if (issues.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-primary bg-primary-soft p-4">
        <CheckCircle
          size={20}
          weight="fill"
          aria-hidden
          className="mt-0.5 shrink-0 text-primary-strong"
        />
        <div>
          <p className="font-medium">Ready to publish</p>
          <p className="pt-0.5 text-sm text-muted-foreground">
            Nothing on the checklist. Publishing makes it visible to learners.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-card border p-4",
        canPublish
          ? "border-border bg-card"
          : "border-warning-foreground/30 bg-warning-soft",
      )}
    >
      <p className="pb-3 font-medium">
        {canPublish
          ? `${String(warnings.length)} thing${warnings.length === 1 ? "" : "s"} worth fixing`
          : `${String(blocking.length)} thing${blocking.length === 1 ? "" : "s"} to fix before publishing`}
      </p>

      <ul className="space-y-2">
        {[...blocking, ...warnings].map((issue) => (
          <li
            key={`${issue.code}-${issue.unitId ?? issue.sectionId ?? "course"}-${issue.message}`}
            className="flex gap-3"
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5 shrink-0",
                issue.blocking ? "text-warning-foreground" : "text-muted-foreground",
              )}
            >
              {issue.blocking ? (
                <Warning size={16} weight={ICON_WEIGHT} />
              ) : (
                <Info size={16} weight={ICON_WEIGHT} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-pretty">
                {issue.message}
                {!issue.blocking ? (
                  <span className="text-muted-foreground">{" Not blocking."}</span>
                ) : null}
              </p>
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary-strong underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => {
                  onFix(issue);
                }}
              >
                {FIX_LABELS[issue.code]}
                <ArrowRight size={14} weight={ICON_WEIGHT} aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Course home: the page learners see before they start, edited in place, with
 * the publish checklist beside it. DECISIONS 276.
 *
 * It replaces the builder's Overview, which repeated the title and summary
 * and sent the author to Settings to change them. What the course *is* —
 * cover, category, stage, level, title, summary, description — is edited
 * where learners will read it; Settings keeps how it is delivered.
 *
 * One Save for the page, like the lesson editor: a summary typed a character
 * at a time should not be a request a character at a time. It tells the
 * builder when it has unsaved changes, so leaving asks first.
 */
export function CourseHome({
  course,
  categories,
  handle,
  onDirtyChange,
  onFix,
  onPlanOutline,
}: {
  course: CourseDetail;
  categories: readonly string[];
  handle?: Ref<EditorHandle>;
  onDirtyChange: (dirty: boolean) => void;
  onFix: (issue: PublishIssue) => void;
  onPlanOutline: () => void;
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
  });
  const [saved, setSaved] = useState(false);

  const dirty =
    form.title !== course.title ||
    form.summary !== storedSummary ||
    form.description !== course.description ||
    form.category !== course.category ||
    labelOrNull(form.stage) !== course.stage ||
    labelOrNull(form.level) !== course.level ||
    form.coverImageUrl !== (course.coverImageUrl ?? "");
  const problem =
    form.title.trim().length === 0
      ? "A course needs a title."
      : form.category.trim().length === 0
        ? "Give the course a category."
        : null;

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
    };
    await updateCourse.mutateAsync(input);
    setSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  const moduleCount = course.sections.length;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <form
        aria-label="Course home"
        className="min-w-0 space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          // The error is on the mutation and shown above the button.
          if (dirty && problem === null) save().catch(() => undefined);
        }}
      >
        <div className="overflow-hidden rounded-card border border-border bg-card">
          {/* The id is where the publish checklist's "Add one" lands. */}
          <div id="course-cover-field" className="scroll-mt-24">
            {form.coverImageUrl !== "" ? (
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image
              <img
                src={form.coverImageUrl}
                alt="The course's cover"
                className="aspect-[16/5] w-full border-b border-border object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 border-b border-dashed border-border bg-muted/40 px-6 py-8 text-center">
                <ImageSquare
                  size={28}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="text-muted-foreground"
                />
                <p className="text-sm font-medium">No cover image yet</p>
                <p className="text-sm text-muted-foreground">
                  Shown on the course card and at the top of this page.{" "}
                  {describeRules(FILE_RULES.COURSE_COVER)}.
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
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
                  Remove the cover
                </Button>
              ) : null}
            </div>
          </div>

          <div className="space-y-5 p-5">
            <div className="space-y-2">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label
                    htmlFor="course-category"
                    className="text-xs text-muted-foreground"
                  >
                    Category
                  </Label>
                  <CategoryField
                    id="course-category"
                    value={form.category}
                    known={categories}
                    onChange={(value) => {
                      set("category", value);
                    }}
                  />
                </div>
                <div>
                  <Label htmlFor="course-stage" className="text-xs text-muted-foreground">
                    Stage
                  </Label>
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
                  <Label htmlFor="course-level" className="text-xs text-muted-foreground">
                    Level
                  </Label>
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
              {/* Level went from the admin's to everybody's; say so where it is
                set. DECISIONS 277. */}
              <p className="text-[13px] text-muted-foreground">
                Learners see the level on the course and can filter the catalog by it.
                They don’t see the stage.
              </p>
            </div>

            <div>
              <Label htmlFor="course-title">Title</Label>
              <Input
                id="course-title"
                value={form.title}
                className="mt-2 h-12 font-display text-2xl md:text-2xl"
                onChange={(event) => {
                  set("title", event.target.value);
                }}
              />
              <p className="pt-1.5 font-mono text-xs text-muted-foreground">
                /{course.slug}
              </p>
            </div>

            <div>
              <Label htmlFor="course-summary">
                Summary, one sentence for the catalog and course cards
              </Label>
              <Textarea
                id="course-summary"
                rows={2}
                value={form.summary}
                className="mt-2"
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
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  [String(moduleCount), moduleCount === 1 ? "module" : "modules"],
                  [
                    String(course.unitCount),
                    course.unitCount === 1 ? "lesson" : "lessons",
                  ],
                  [
                    course.estimatedMinutes > 0
                      ? formatDuration(course.estimatedMinutes)
                      : "—",
                    "in total",
                  ],
                  [
                    course.certificateTemplateId === null ? "No" : "A",
                    "certificate at the end",
                  ],
                ].map(([value, label]) => (
                  // The term first, as a list of terms has it; shown under
                  // the number.
                  <div
                    key={label}
                    className="flex flex-col-reverse rounded-control border border-border bg-background px-3 py-2"
                  >
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-display text-lg tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="pt-2 text-xs text-muted-foreground">
                These four are worked out from the outline and Settings.
              </p>
            </div>
          </div>
        </div>

        <section className="space-y-2 rounded-card border border-border bg-card p-5">
          <h2 className="font-medium">About this course</h2>
          <RichTextEditor
            label="About this course"
            content={course.description}
            placeholder="Who this is for, and what they will be able to do afterwards."
            onChange={(description) => {
              set("description", description);
            }}
          />
        </section>

        <section
          aria-labelledby="course-content"
          className="rounded-card border border-border bg-card p-5"
        >
          <div className="flex flex-wrap items-center gap-2 pb-3">
            <h2 id="course-content" className="flex-1 font-medium">
              Course content, as learners see it
            </h2>
            <Button type="button" variant="outline" size="sm" onClick={onPlanOutline}>
              <ListDashes weight={ICON_WEIGHT} aria-hidden />
              Change the outline
            </Button>
          </div>
          {course.sections.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No modules yet. Plan the outline to add them.
            </p>
          ) : (
            <ol className="divide-y divide-border">
              {course.sections.map((section, index) => {
                const minutes = section.units.reduce(
                  (sum, unit) => sum + unit.estimatedMinutes,
                  0,
                );
                return (
                  <li key={section.id} className="flex items-center gap-3 py-2.5">
                    <span
                      aria-hidden
                      className="grid size-7 shrink-0 place-items-center rounded-control bg-muted font-display text-sm"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {section.title}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatUnitCount(section.units.length)}
                      {minutes > 0 ? ` · ${formatDuration(minutes)}` : ""}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Pinned, like the lesson editor's: the page is long. */}
        <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
          {problem && dirty ? (
            <p role="alert" className="pb-2 text-sm text-destructive">
              {problem}
            </p>
          ) : updateCourse.error ? (
            <p role="alert" className="pb-2 text-sm text-destructive">
              {updateCourse.error.message}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <Button
              type="submit"
              disabled={!dirty || problem !== null || updateCourse.isPending}
            >
              {updateCourse.isPending ? "Saving…" : "Save changes"}
            </Button>
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {dirty ? "Unsaved changes" : saved ? "Saved" : ""}
            </p>
          </div>
        </div>
      </form>

      <aside
        aria-labelledby="before-publish"
        className="space-y-3 xl:sticky xl:top-[5.5rem]"
      >
        <h2 id="before-publish" className="font-medium">
          Before you publish
        </h2>
        <PublishPanel courseId={course.id} onFix={onFix} />
        <p className="text-sm text-pretty text-muted-foreground">
          {course.visibility === "CATALOG"
            ? "Publishing puts it in the catalog, for anyone to find."
            : "Publishing makes it visible to the people it is assigned to."}
        </p>
      </aside>
    </div>
  );
}
