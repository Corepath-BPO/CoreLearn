# Import fixtures

Sample files for the document import tests (DECISIONS 303).

- `staff-handbook.docx`: a Title, two Heading 1 modules with Heading 2 lessons, text
  before the first heading, a Heading 3 inside a lesson, a bulleted list, bold, a link,
  a table and one picture.
- `two-page-guide.pdf`: an uncompressed two-page PDF.

Both were written with `src/test/docx-builder.ts`, by running this from this directory
with Node 24 (`node make-fixtures.ts`). Change the script and run it again to change them;
the tests in `course-import.test.ts` and `course-import.integration.test.ts` describe
what they hold.

```ts
import { writeFileSync } from "node:fs";
import { TINY_PNG, docx, para, pdf } from "../../../test/docx-builder.ts";
const out = "./";
writeFileSync(
  out + "staff-handbook.docx",
  docx(
    [
      para.title("Staff handbook"),
      para.text(
        "Welcome to the team. This handbook is what you need for your first month.",
      ),
      para.heading(1, "Your first week"),
      para.heading(2, "Before you arrive"),
      para.text("Your manager will email you a start time and where to go."),
      para.heading(2, "On the day"),
      para.bold("Bring photo ID."),
      para.text("You will be given:"),
      para.bullet("Your laptop"),
      para.bullet("A badge"),
      para.heading(3, "Lunch"),
      para.text("The canteen is open from twelve until two."),
      para.link("Map of the building", "rIdMap"),
      para.heading(1, "Health and safety"),
      para.text("Safety is everyone's job."),
      para.heading(2, "Fire drills"),
      para.text("When the alarm sounds, leave by the nearest exit."),
      para.picture("rIdPic", "Fire exits on each floor"),
      para.heading(2, "Reporting"),
      para.table([
        ["Who", "When"],
        ["Your manager", "The same day"],
      ]),
    ],
    {
      relationships: [
        {
          id: "rIdMap",
          type: "hyperlink",
          target: "https://example.com/map",
          external: true,
        },
        { id: "rIdPic", type: "image", target: "media/exits.png" },
      ],
      extra: [{ name: "word/media/exits.png", data: TINY_PNG, store: true }],
    },
  ),
);
writeFileSync(out + "two-page-guide.pdf", pdf(2));
```
