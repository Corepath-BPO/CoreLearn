"use client";

import { useState } from "react";
import {
  BookOpen,
  GraduationCap,
  Plus,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { CommandMenu } from "@corelearn/ui/components/command-menu";
import { FileDropzone } from "@corelearn/ui/components/file-dropzone";
import { InlineEditableText } from "@corelearn/ui/components/inline-editable-text";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { PLAYER_SHORTCUTS, ShortcutSheet } from "@corelearn/ui/components/shortcut-sheet";
import { SortableList } from "@corelearn/ui/components/sortable-list";

import { Section } from "@/features/dev/section";
import { Specimen, SpecimenGrid } from "@/features/dev/specimen";

type Status = "in-progress" | "not-started" | "completed";
type View = "list" | "grid";

const INITIAL_SECTIONS = [
  { id: "s1", title: "Before your first shift", units: 4 },
  { id: "s2", title: "On the floor", units: 6 },
  { id: "s3", title: "Handling incidents", units: 3 },
  { id: "s4", title: "Wrapping up", units: 2 },
];

export function ShowcaseControls() {
  const [status, setStatus] = useState<Status>("in-progress");
  const [view, setView] = useState<View>("list");
  const [title, setTitle] = useState("Workplace Safety Essentials");
  const [files, setFiles] = useState<File[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [sections, setSections] = useState(INITIAL_SECTIONS);
  const [lesson, setLesson] = useState(
    "<h2>Before you start</h2><p>Decide what a good outcome looks like for both people, and write it down in one sentence.</p><ul><li>Name the behaviour, not the person</li><li>Agree one thing that changes</li></ul>",
  );

  return (
    <>
      <Section
        title="Controls"
        note="The segmented control is a real radiogroup with roving focus: arrow keys move between segments and only the selected one is a tab stop."
      >
        <SpecimenGrid>
          <Specimen label="SegmentedControl — with counts">
            <SegmentedControl
              label="Filter by status"
              value={status}
              onValueChange={setStatus}
              options={[
                { value: "in-progress", label: "In progress", count: 4 },
                { value: "not-started", label: "Not started", count: 7 },
                { value: "completed", label: "Completed", count: 12 },
              ]}
            />
          </Specimen>

          <Specimen label="SegmentedControl — small">
            <SegmentedControl
              size="sm"
              label="View"
              value={view}
              onValueChange={setView}
              options={[
                { value: "list", label: "List" },
                { value: "grid", label: "Grid" },
              ]}
            />
          </Specimen>

          <Specimen label="InlineEditableText" note="Enter commits, Escape reverts.">
            <InlineEditableText
              label="Course title"
              value={title}
              onValueChange={setTitle}
              textClassName="font-display text-xl"
            />
          </Specimen>

          <Specimen label="KbdHint">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="flex items-center gap-2">
                Command menu <KbdHint keys={["Mod", "K"]} />
              </span>
              <span className="flex items-center gap-2">
                Shortcuts <KbdHint keys={["?"]} />
              </span>
              <span className="flex items-center gap-2">
                Next lesson <KbdHint keys={["K"]} size="sm" />
              </span>
            </div>
          </Specimen>

          <Specimen label="FileDropzone — empty" wide>
            <FileDropzone
              multiple
              hint="PDF, Word or images, up to 10 MB each"
              files={files}
              onFilesSelected={(selected) => {
                setFiles((previous) => [...previous, ...selected]);
              }}
              onRemoveFile={(index) => {
                setFiles((previous) => previous.filter((_, i) => i !== index));
              }}
            />
          </Specimen>

          <Specimen label="FileDropzone — error" wide>
            <FileDropzone
              onFilesSelected={() => undefined}
              hint="PDF only, up to 10 MB"
              error="That file is 14 MB. The limit is 10 MB — try compressing it or splitting it in two."
            />
          </Specimen>
        </SpecimenGrid>
      </Section>

      <Section
        title="Overlays"
        note="Both are keyboard-first. Cmd/Ctrl+K is bound inside CommandMenu so the shortcut cannot drift between the two shells."
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            onClick={() => {
              setCommandOpen(true);
            }}
          >
            Open command menu
            <KbdHint keys={["Mod", "K"]} size="sm" />
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setShortcutsOpen(true);
            }}
          >
            Open shortcut sheet
            <KbdHint keys={["?"]} size="sm" />
          </Button>
        </div>

        <CommandMenu
          open={commandOpen}
          onOpenChange={setCommandOpen}
          groups={[
            {
              heading: "Go to",
              items: [
                {
                  id: "home",
                  label: "Home",
                  icon: GraduationCap,
                  onSelect: () => undefined,
                },
                {
                  id: "learning",
                  label: "My learning",
                  icon: BookOpen,
                  onSelect: () => undefined,
                },
                {
                  id: "people",
                  label: "People",
                  icon: UsersThree,
                  onSelect: () => undefined,
                },
              ],
            },
            {
              heading: "Actions",
              items: [
                {
                  id: "create",
                  label: "Create course",
                  icon: Plus,
                  shortcut: "C",
                  onSelect: () => undefined,
                },
                {
                  id: "enrol",
                  label: "Enrol a group",
                  icon: UsersThree,
                  keywords: ["assign", "add people"],
                  onSelect: () => undefined,
                },
              ],
            },
          ]}
        />

        <ShortcutSheet
          open={shortcutsOpen}
          onOpenChange={setShortcutsOpen}
          groups={PLAYER_SHORTCUTS}
        />
      </Section>

      <Section
        title="SortableList"
        note="Reordering is the core interaction of the course builder, so the keyboard sensor is not optional: Space picks an item up, arrows move it, Space drops it."
      >
        <SortableList label="Course sections" items={sections} onReorder={setSections}>
          {(section, index) => (
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium">
                {index + 1}. {section.title}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {section.units} units
              </span>
            </div>
          )}
        </SortableList>
      </Section>

      <Section
        title="RichTextEditor"
        note="Tiptap behind React.lazy, so ProseMirror never reaches a learner reading a lesson. The fallback is shaped like the editor, not a spinner."
      >
        <RichTextEditor label="Lesson content" content={lesson} onChange={setLesson} />
      </Section>
    </>
  );
}
