// @vitest-environment node
import { describe, expect, it } from "vitest";
import { FILE_RULES, submissionRules } from "@corelearn/contracts";

import { acceptFor, checkUpload, describeRules } from "./check-upload";

/**
 * The check a chosen file meets before it is sent.
 *
 * The API makes the same refusals and more, so what is pinned here is that
 * the two agree on what is allowed — a picker that offers a file the check
 * then refuses, or a check that passes one the API turns away after a long
 * upload, are both somebody's wasted minute.
 */

const file = (name: string, size = 10_000) => ({ name, size });

describe("checkUpload", () => {
  it.each(["logo.png", "LOGO.PNG", "logo.jpg", "logo.jpeg", "logo.svg", "logo.webp"])(
    "takes %s as a logo",
    (name) => {
      expect(checkUpload(file(name), FILE_RULES.LOGO)).toBeNull();
    },
  );

  it.each(["handbook.pdf", "logo.psd", "logo", "logo.svg.exe"])(
    "refuses %s as a logo, naming what it does take",
    (name) => {
      expect(checkUpload(file(name), FILE_RULES.LOGO)).toBe(
        "This takes PNG, JPG, JPEG, WEBP or SVG files.",
      );
    },
  );

  it("takes a file right on the limit, and says how far over one is", () => {
    expect(
      checkUpload(file("logo.png", FILE_RULES.LOGO.maxBytes), FILE_RULES.LOGO),
    ).toBeNull();
    expect(checkUpload(file("logo.png", 3 * 1024 * 1024), FILE_RULES.LOGO)).toBe(
      "That file is 3MB. The limit here is 1MB.",
    );
  });

  it("refuses an empty file", () => {
    expect(checkUpload(file("notes.pdf", 0), FILE_RULES.LESSON_PDF)).toBe(
      "That file is empty.",
    );
  });

  it("holds a submission to its assignment's own list", () => {
    const rules = submissionRules({
      acceptedFileTypes: [".pdf", "docx"],
      maxFileSizeBytes: 5 * 1024 * 1024,
    });
    expect(checkUpload(file("essay.docx"), rules)).toBeNull();
    expect(checkUpload(file("photo.png"), rules)).toBe("This takes PDF or DOCX files.");
  });
});

describe("what the picker is told", () => {
  it("offers the browser the same list it enforces", () => {
    for (const extension of acceptFor(FILE_RULES.COURSE_COVER).split(",")) {
      expect(checkUpload(file(`cover${extension}`), FILE_RULES.COURSE_COVER)).toBeNull();
    }
  });

  it("describes the rules for the hint under the control", () => {
    expect(describeRules(FILE_RULES.LESSON_PDF)).toBe("PDF, up to 50MB");
  });
});
