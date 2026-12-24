import { UNPLAYABLE_VIDEO_MESSAGE, videoSourceOf } from "./course";
import type { FilePurpose } from "./files";
import type { PageBlock, PageContent, PracticeQuestion } from "./page";

/**
 * What the shape alone cannot say about a page, in one place for the API and
 * the mock: block ids are not repeated, each video can be played, and a
 * practice question's right answer is one of its options. The mock refused
 * none of these, so a save could pass in the demo and be refused by the real
 * API. DECISIONS 288.
 *
 * Whether each uploaded file is this organisation's and of the right kind
 * needs the database, so the caller does that check (`checkFile`), in the
 * same order it always ran.
 */

/** A file a block points at, with the field it is on and what it must be. */
export type PageFileReference = {
  field: string;
  url: string;
  purpose: FilePurpose;
};

/** Where a page is wrong, as a field path under `content.blocks`, and why. */
export type PageProblem = { field: string; message: string };

/**
 * The first thing wrong with a page, or null.
 *
 * `checkFile` is called for every file reference, with the field path
 * already under `content.blocks.N`; it reports a bad file by throwing, as
 * the API's file check does.
 */
export async function findPageProblem(
  page: PageContent,
  checkFile: (reference: PageFileReference) => Promise<void> | void = () => undefined,
): Promise<PageProblem | null> {
  const seen = new Set<string>();

  for (const [index, block] of page.blocks.entries()) {
    const at = `content.blocks.${String(index)}`;

    if (seen.has(block.id)) {
      return { field: `${at}.id`, message: "Two blocks on this page share an id." };
    }
    seen.add(block.id);

    for (const reference of fileReferencesOf(block)) {
      await checkFile({ ...reference, field: `${at}.${reference.field}` });
    }

    if (block.kind === "VIDEO" && videoSourceOf(block.playbackUrl) === null) {
      // The address has to be something the player can play; see videoSourceOf.
      return { field: `${at}.playbackUrl`, message: UNPLAYABLE_VIDEO_MESSAGE };
    }

    if (block.kind === "QUESTION") {
      const problem = practiceQuestionProblem(block.question);
      if (problem) return { field: `${at}.question`, message: problem };
    }
  }

  return null;
}

/** The uploaded or linked files a block points at, with what each must be. */
export function fileReferencesOf(block: PageBlock): PageFileReference[] {
  switch (block.kind) {
    case "IMAGE":
      return block.images.map((image, index) => ({
        field: `images.${String(index)}.url`,
        url: image.url,
        purpose: "LESSON_IMAGE",
      }));
    case "VIDEO":
      return [
        { field: "playbackUrl", url: block.playbackUrl, purpose: "LESSON_VIDEO" },
        ...(block.captionsUrl === null
          ? []
          : [
              {
                field: "captionsUrl",
                url: block.captionsUrl,
                purpose: "LESSON_CAPTIONS",
              } satisfies PageFileReference,
            ]),
      ];
    case "AUDIO":
      return [{ field: "fileUrl", url: block.fileUrl, purpose: "LESSON_AUDIO" }];
    case "PDF":
      return [{ field: "fileUrl", url: block.fileUrl, purpose: "LESSON_PDF" }];
    case "QUESTION":
      return block.image === null
        ? []
        : [{ field: "image.url", url: block.image.url, purpose: "LESSON_IMAGE" }];
    case "FLASHCARDS":
      return block.cards.flatMap((card, index) =>
        (["front", "back"] as const).flatMap((side) => {
          const image = card[side].image;
          return image === null
            ? []
            : [
                {
                  field: `cards.${String(index)}.${side}.image.url`,
                  url: image.url,
                  purpose: "LESSON_IMAGE" as const,
                },
              ];
        }),
      );
    case "TABS":
      return block.items.flatMap((item, index) =>
        item.image === null
          ? []
          : [
              {
                field: `items.${String(index)}.image.url`,
                url: item.image.url,
                purpose: "LESSON_IMAGE" as const,
              },
            ],
      );
    case "PROCESS":
      return block.steps.flatMap((step, index) =>
        step.image === null
          ? []
          : [
              {
                field: `steps.${String(index)}.image.url`,
                url: step.image.url,
                purpose: "LESSON_IMAGE" as const,
              },
            ],
      );
    case "LABELLED_GRAPHIC":
      return [{ field: "image.url", url: block.image.url, purpose: "LESSON_IMAGE" }];
    case "CHART":
    case "TEXT":
    case "LIST":
    case "EMBED":
    case "DIVIDER":
    case "CONTINUE":
      return [];
  }
}

/** Why a practice question could never be answered right, or null if it can. */
export function practiceQuestionProblem(question: PracticeQuestion): string | null {
  switch (question.type) {
    case "SINGLE":
      return question.options.some((option) => option.id === question.correctOptionId)
        ? null
        : "Pick which option is right.";
    case "MULTIPLE":
      return question.correctOptionIds.every((id) =>
        question.options.some((option) => option.id === id),
      )
        ? null
        : "Each right answer has to be one of the options.";
    case "TRUE_FALSE":
    case "FILL_BLANK":
    case "MATCHING":
    case "ORDERING":
      return null;
  }
}
