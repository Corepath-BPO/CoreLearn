import {
  type CompletionCriteria,
  type UnitContent,
  type UnitType,
} from "@corelearn/contracts";

/**
 * What a brand-new unit is made of.
 *
 * The content union has no empty case — a VIDEO unit cannot exist without a
 * playback URL, which is the whole point of it being a union — so creating one
 * means creating it with something. These are the same placeholders phase 1's
 * builder used, so a newly added lesson looks the way it did when the screens
 * were reviewed.
 *
 * The text is written to be obviously unfinished. "Write this lesson." is
 * better than convincing filler, because filler is what gets published by
 * accident.
 */

const PLACEHOLDER_HTML = "<p>Write this lesson.</p>";
const PLACEHOLDER_VIDEO_URL = "https://media.corelearn.test/placeholder/index.m3u8";
const PLACEHOLDER_EMBED_URL = "https://example.com/replace-this";
const PLACEHOLDER_INSTRUCTIONS =
  "Describe what you want people to hand in, and what a good answer looks like.";

export type UnitSeed = {
  estimatedMinutes: number;
  content: UnitContent;
  completionCriteria: CompletionCriteria;
};

/**
 * For the five types that are self-contained.
 *
 * QUIZ and ASSIGNMENT are not here: each points at a row that has to exist
 * before the unit can reference it, so they are built by the authoring service
 * where there is a transaction to create both in.
 */
export function placeholderFor(type: Exclude<UnitType, "QUIZ" | "ASSIGNMENT">): UnitSeed {
  switch (type) {
    case "VIDEO":
      return {
        estimatedMinutes: 5,
        content: {
          type: "VIDEO",
          playbackUrl: PLACEHOLDER_VIDEO_URL,
          durationSeconds: 300,
          captionsUrl: null,
          transcript: null,
        },
        completionCriteria: { kind: "WATCH_PERCENT", percent: 90 },
      };

    case "TEXT":
      return {
        estimatedMinutes: 3,
        content: { type: "TEXT", html: PLACEHOLDER_HTML },
        completionCriteria: { kind: "REACHED_END" },
      };

    case "PDF":
      return {
        estimatedMinutes: 5,
        content: {
          type: "PDF",
          fileUrl: "/media/sample-guide.pdf",
          pageCount: 1,
          downloadable: true,
        },
        completionCriteria: { kind: "REACHED_END" },
      };

    case "EMBED":
      return {
        estimatedMinutes: 5,
        content: { type: "EMBED", embedUrl: PLACEHOLDER_EMBED_URL, aspectRatio: "16/9" },
        // Nothing to measure in somebody else's iframe, so this one is ticked
        // by hand.
        completionCriteria: { kind: "MANUAL" },
      };

    case "AUDIO":
      return {
        estimatedMinutes: 5,
        content: {
          type: "AUDIO",
          fileUrl: "/media/sample-lesson.mp3",
          durationSeconds: 300,
          transcript: null,
        },
        completionCriteria: { kind: "WATCH_PERCENT", percent: 90 },
      };
  }
}

export const NEW_QUIZ = {
  title: "New quiz",
  passMark: 80,
  timeLimitSeconds: null,
  attemptsAllowed: null,
  shuffleQuestions: false,
  feedbackMode: "AFTER_SUBMIT",
} as const;

export const NEW_ASSIGNMENT = {
  title: "New assignment",
  instructions: PLACEHOLDER_INSTRUCTIONS,
  dueAt: null,
  allowFiles: true,
  allowText: true,
  acceptedFileTypes: [".pdf", ".docx", ".txt"],
  maxFileSizeBytes: 10 * 1024 * 1024,
} as const;

export const QUIZ_UNIT_MINUTES = 5;
export const ASSIGNMENT_UNIT_MINUTES = 15;

/**
 * A new course's summary.
 *
 * It cannot simply be empty: `CourseSchema.summary` is `min(1)`, because a
 * course with no summary is not something the catalogue can render. But a
 * brand-new draft genuinely has not got one, which is what the `NO_SUMMARY`
 * publish issue exists to nag about.
 *
 * A placeholder resolves both — the shape is always valid, and the publish
 * check looks for this exact string rather than for emptiness. Phase 1's mock
 * used the same sentence, so a newly created course reads the way it did when
 * the builder was designed.
 */
export const PLACEHOLDER_SUMMARY = "Add a summary so people know what this covers.";
