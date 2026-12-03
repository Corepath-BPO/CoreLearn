import {
  BookOpenText,
  ChatCircleText,
  ClipboardText,
  FilePdf,
  FrameCorners,
  Question,
  SpeakerHigh,
  TextAlignLeft,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import type { PlannedUnitType, UnitType } from "@corelearn/contracts";
import type { PhosphorIcon } from "@corelearn/ui/lib/icon";

/** One place where a unit type becomes an icon and a word. */
export const UNIT_ICONS: Record<UnitType, PhosphorIcon> = {
  VIDEO: VideoCamera,
  TEXT: TextAlignLeft,
  PDF: FilePdf,
  EMBED: FrameCorners,
  AUDIO: SpeakerHigh,
  QUIZ: Question,
  ASSIGNMENT: ClipboardText,
  SURVEY: ChatCircleText,
};

export const UNIT_LABELS: Record<UnitType, string> = {
  VIDEO: "Video",
  TEXT: "Reading",
  PDF: "PDF",
  EMBED: "Embed",
  AUDIO: "Audio",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
  SURVEY: "Survey",
};

/** What the builder calls a lesson of a type, in its header and the planner. */
export function lessonKind(type: UnitType): "Lesson" | "Quiz" | "Assignment" | "Survey" {
  switch (type) {
    case "QUIZ":
      return "Quiz";
    case "ASSIGNMENT":
      return "Assignment";
    case "SURVEY":
      return "Survey";
    case "TEXT":
    case "VIDEO":
    case "PDF":
    case "AUDIO":
    case "EMBED":
      return "Lesson";
  }
}

/**
 * The four things Add makes, each with what it is and the title it starts
 * with. A lesson is made of parts, picked inside it, so a video is no longer
 * a kind of lesson of its own. DECISIONS 276.
 */
export const ADD_KINDS: {
  type: PlannedUnitType;
  label: string;
  line: string;
  title: string;
  icon: PhosphorIcon;
}[] = [
  {
    type: "TEXT",
    label: "Lesson",
    line: "Made of parts: reading, video, PDF, audio or embed.",
    title: "New lesson",
    icon: BookOpenText,
  },
  {
    type: "QUIZ",
    label: "Quiz",
    line: "Questions with a pass mark.",
    title: "New quiz",
    icon: Question,
  },
  {
    type: "ASSIGNMENT",
    label: "Assignment",
    line: "Work learners hand in for you to mark.",
    title: "New assignment",
    icon: ClipboardText,
  },
  {
    type: "SURVEY",
    label: "Survey",
    line: "Ratings, choices or written answers.",
    title: "New survey",
    icon: ChatCircleText,
  },
];
