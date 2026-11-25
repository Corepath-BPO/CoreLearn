import {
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

/**
 * What a lesson is called the moment it is added: "New reading", "New PDF".
 * Lower-cased after "New" except where the word is an abbreviation, which is
 * how "New pdf" came about.
 */
export function newUnitTitle(type: UnitType): string {
  const label = UNIT_LABELS[type];
  return `New ${label === label.toUpperCase() ? label : label.toLowerCase()}`;
}

/** The order the "add a lesson" menu offers them in — commonest first. */
export const UNIT_TYPES: UnitType[] = [
  "TEXT",
  "VIDEO",
  "QUIZ",
  "PDF",
  "AUDIO",
  "ASSIGNMENT",
  "SURVEY",
  "EMBED",
];

/**
 * The same eight, split the way the builder's Add menu shows them: things a
 * learner reads or watches, and things they do. Eight in one list made a quiz
 * look like another kind of page.
 */
export const UNIT_GROUPS: { label: string; types: UnitType[] }[] = [
  {
    label: "Something to read or watch",
    types: ["TEXT", "VIDEO", "PDF", "AUDIO", "EMBED"],
  },
  { label: "Something to do", types: ["QUIZ", "ASSIGNMENT", "SURVEY"] },
];
