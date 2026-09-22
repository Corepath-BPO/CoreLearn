import {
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
};

export const UNIT_LABELS: Record<UnitType, string> = {
  VIDEO: "Video",
  TEXT: "Reading",
  PDF: "PDF",
  EMBED: "Embed",
  AUDIO: "Audio",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
};

/** The order the "add a lesson" menu offers them in — commonest first. */
export const UNIT_TYPES: UnitType[] = [
  "TEXT",
  "VIDEO",
  "QUIZ",
  "PDF",
  "AUDIO",
  "ASSIGNMENT",
  "EMBED",
];
