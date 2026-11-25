"use client";

import {
  ASSIGNMENT_FILE_KINDS,
  ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER,
  type Assignment,
} from "@corelearn/contracts";

import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Label } from "@corelearn/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { Textarea } from "@corelearn/ui/components/textarea";

/** What the brief editor holds until Save. */
export type BriefDraft = {
  instructions: string;
  allowText: boolean;
  allowFiles: boolean;
  acceptedFileTypes: string[];
  maxFileSizeBytes: number;
};

const MB = 1024 * 1024;
const SIZE_CHOICES = [5, 10, 25, 50].map((mb) => mb * MB);

/**
 * The draft for an assignment as it was saved.
 *
 * A brief still holding the stand-in starts empty, with the stand-in as the
 * field's placeholder — so writing one replaces it rather than being typed
 * onto the end of it. DECISIONS 235.
 */
export function briefOf(assignment: Assignment): BriefDraft {
  return {
    instructions:
      assignment.instructions.trim() === ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER
        ? ""
        : assignment.instructions,
    allowText: assignment.allowText,
    allowFiles: assignment.allowFiles,
    acceptedFileTypes: [...assignment.acceptedFileTypes],
    maxFileSizeBytes: assignment.maxFileSizeBytes,
  };
}

/** Why this draft cannot be saved, or null. The API says the same. */
export function briefProblem(draft: BriefDraft): string | null {
  if (draft.instructions.trim().length === 0) {
    return "Write the brief — what to hand in, and what good looks like.";
  }
  if (!draft.allowText && !draft.allowFiles) {
    return "Let people write an answer, attach a file, or both.";
  }
  if (draft.allowFiles && draft.acceptedFileTypes.length === 0) {
    return "Pick at least one kind of file they can attach.";
  }
  return null;
}

/**
 * An assignment lesson's brief and what may be handed in.
 *
 * Plain text, shown to learners as written (line breaks kept): a brief is a
 * few paragraphs, and the hand-in form below it is the lesson's real content.
 */
export function AssignmentBriefEditor({
  draft,
  onChange,
}: {
  draft: BriefDraft;
  onChange: (next: BriefDraft) => void;
}) {
  const types = new Set(draft.acceptedFileTypes);

  return (
    <div className="space-y-6">
      <div>
        <Label htmlFor="assignment-brief">The brief</Label>
        <p id="assignment-brief-hint" className="pt-1 text-sm text-muted-foreground">
          What learners see above the hand-in form. Say what to hand in, and what a good
          answer looks like.
        </p>
        <Textarea
          id="assignment-brief"
          aria-describedby="assignment-brief-hint"
          className="mt-2 min-h-40"
          placeholder={ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER}
          value={draft.instructions}
          onChange={(event) => {
            onChange({ ...draft, instructions: event.target.value });
          }}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">What they can hand in</legend>
        <div className="flex items-center gap-2">
          <Checkbox
            id="assignment-allow-text"
            checked={draft.allowText}
            onCheckedChange={(checked) => {
              onChange({ ...draft, allowText: checked === true });
            }}
          />
          <Label htmlFor="assignment-allow-text" className="cursor-pointer font-normal">
            A written answer
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="assignment-allow-files"
            checked={draft.allowFiles}
            onCheckedChange={(checked) => {
              onChange({ ...draft, allowFiles: checked === true });
            }}
          />
          <Label htmlFor="assignment-allow-files" className="cursor-pointer font-normal">
            Files
          </Label>
        </div>
      </fieldset>

      {draft.allowFiles ? (
        <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Kinds of file</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ASSIGNMENT_FILE_KINDS.map((kind) => {
                const id = `assignment-type-${kind.extensions[0].slice(1)}`;
                // Ticked when any of its extensions is taken — an assignment made
                // before this editor may take .docx without .doc.
                const on = kind.extensions.some((extension) => types.has(extension));
                return (
                  <div key={kind.label} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={on}
                      onCheckedChange={(checked) => {
                        const next = new Set(types);
                        for (const extension of kind.extensions) {
                          if (checked === true) next.add(extension);
                          else next.delete(extension);
                        }
                        onChange({ ...draft, acceptedFileTypes: [...next] });
                      }}
                    />
                    <Label htmlFor={id} className="cursor-pointer font-normal">
                      {kind.label}
                      <span className="pl-1.5 text-xs text-muted-foreground">
                        {kind.extensions.join(" ")}
                      </span>
                    </Label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="assignment-max-size">Largest file</Label>
            <Select
              value={String(draft.maxFileSizeBytes)}
              onValueChange={(value) => {
                onChange({ ...draft, maxFileSizeBytes: Number(value) });
              }}
            >
              <SelectTrigger id="assignment-max-size" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {/* The saved size, if it is not one of the usual ones. */}
                {(SIZE_CHOICES.includes(draft.maxFileSizeBytes)
                  ? SIZE_CHOICES
                  : [...SIZE_CHOICES, draft.maxFileSizeBytes].sort((a, b) => a - b)
                ).map((bytes) => (
                  <SelectItem key={bytes} value={String(bytes)}>
                    {formatSize(bytes)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatSize(bytes: number): string {
  const mb = bytes / MB;
  return Number.isInteger(mb) ? `${String(mb)}MB` : `${mb.toFixed(1)}MB`;
}
