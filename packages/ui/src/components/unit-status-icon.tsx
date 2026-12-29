import {
  CheckCircle,
  FileText,
  FilePdf,
  Lock,
  Monitor,
  PlayCircle,
  Question,
  SpeakerHigh,
  UploadSimple,
  ChatCircleText,
} from "@phosphor-icons/react/dist/ssr";
import type { UnitType } from "@corelearn/contracts";

import { cn } from "@corelearn/ui/lib/utils";
import {
  ICON_WEIGHT,
  ICON_WEIGHT_ACTIVE,
  type PhosphorIcon,
} from "@corelearn/ui/lib/icon";

export type UnitState = "not-started" | "in-progress" | "completed" | "locked";

export type UnitStatusIconProps = {
  type: UnitType;
  state?: UnitState;
  size?: number;
  className?: string;
};

/**
 * Typing this as a total Record over UnitType rather than a partial map means adding
 * a unit type to the contracts is a compile error here until it has an icon.
 */
const TYPE_ICONS: Record<UnitType, PhosphorIcon> = {
  VIDEO: PlayCircle,
  TEXT: FileText,
  PDF: FilePdf,
  EMBED: Monitor,
  AUDIO: SpeakerHigh,
  QUIZ: Question,
  ASSIGNMENT: UploadSimple,
  SURVEY: ChatCircleText,
};

/** What a lesson is, in a word, wherever its type is written out. */
export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  VIDEO: "Video",
  TEXT: "Reading",
  PDF: "PDF",
  EMBED: "Embedded page",
  AUDIO: "Audio",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
  SURVEY: "Survey",
};

const STATE_LABELS: Record<UnitState, string> = {
  "not-started": "not started",
  "in-progress": "in progress",
  completed: "completed",
  locked: "locked",
};

/**
 * The status marker beside a unit in a course outline.
 *
 * Completed and locked override the type icon, because at a glance those two
 * states matter more than what kind of unit it is. The accessible name always
 * says both, so the outline is readable without seeing the icons.
 */
export function UnitStatusIcon({
  type,
  state = "not-started",
  size = 20,
  className,
}: UnitStatusIconProps) {
  const Icon =
    state === "completed" ? CheckCircle : state === "locked" ? Lock : TYPE_ICONS[type];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        state === "completed" && "text-primary-strong",
        state === "locked" && "text-muted-foreground",
        state === "in-progress" && "text-foreground",
        state === "not-started" && "text-muted-foreground",
        className,
      )}
    >
      <Icon
        size={size}
        weight={state === "completed" ? ICON_WEIGHT_ACTIVE : ICON_WEIGHT}
        aria-label={`${UNIT_TYPE_LABELS[type]}, ${STATE_LABELS[state]}`}
      />
    </span>
  );
}
