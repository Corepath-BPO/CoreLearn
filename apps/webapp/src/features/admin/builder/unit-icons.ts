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
import type { UnitType } from "@corelearn/contracts";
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

/** Something Add makes: what it is called, a line on it, and the title it starts with. */
export type AddKind = {
  type: UnitType;
  label: string;
  line: string;
  title: string;
  icon: PhosphorIcon;
  /**
   * Whether the lesson opens straight in its editor rather than asking how to
   * start. Only a Reading needs saying so: any other kind is already a lesson
   * somebody has started, because it begins with its video or its PDF.
   */
  write?: true;
};

/**
 * What the lesson builder is called, where it is offered: the top of Add and
 * the screen a new lesson opens on. The owner's name for it (COR-56). What it
 * makes is still a lesson everywhere else, the outline and the learner's side
 * included, so this is the one place the name is written. DECISIONS 304.
 */
export const LESSON_BUILDER_NAME = "CoreTalentCraft";

/**
 * A lesson, at the top of Add: a page built from blocks, which opens asking
 * how to start it. DECISIONS 276, 304.
 */
export const ADD_LESSON: AddKind = {
  type: "TEXT",
  label: LESSON_BUILDER_NAME,
  line: "A lesson built from blocks: start from scratch or from a template.",
  title: "New lesson",
  icon: BookOpenText,
};

/**
 * "Standard content": a lesson that starts as one thing. Each is still a page
 * (DECISIONS 213), so more can be added under it; picking here only skips
 * the question of how to start. DECISIONS 304.
 */
export const ADD_CONTENT: readonly AddKind[] = [
  {
    type: "TEXT",
    label: "Reading",
    line: "Text to write, with lists, pictures and questions.",
    title: "New lesson",
    icon: TextAlignLeft,
    write: true,
  },
  {
    type: "VIDEO",
    label: "Video",
    line: "Uploaded, or from YouTube or Vimeo.",
    title: "New lesson",
    icon: VideoCamera,
  },
  {
    type: "PDF",
    label: "PDF",
    line: "A document in the built-in viewer.",
    title: "New lesson",
    icon: FilePdf,
  },
  {
    type: "AUDIO",
    label: "Audio",
    line: "A recording and its transcript.",
    title: "New lesson",
    icon: SpeakerHigh,
  },
  {
    type: "EMBED",
    label: "Embed",
    line: "A page from another site.",
    title: "New lesson",
    icon: FrameCorners,
  },
];

/** "Learning activities": what learners do rather than read or watch. */
export const ADD_ACTIVITIES: readonly AddKind[] = [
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
