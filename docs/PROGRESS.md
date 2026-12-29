# Progress

Updated at the end of every milestone.

| #   | Milestone                  | Status                        |
| --- | -------------------------- | ----------------------------- |
| M0  | Foundation                 | ✅ Complete                   |
| M1  | Design system              | ✅ Complete                   |
| M2  | Contracts and mock layer   | ✅ Complete                   |
| M3  | Shells and auth            | ✅ Complete                   |
| M4  | Learner core               | ✅ Complete                   |
| M5  | Assessment and completion  | ✅ Complete                   |
| M6  | Learner engagement         | ✅ Complete                   |
| M7  | Admin core                 | ✅ Complete                   |
| M8  | Admin people and reporting | ✅ Complete                   |
| M9  | Marketing site             | ✅ Complete                   |
| M10 | Polish and QA              | ✅ Complete                   |
| M11 | Database and tenancy       | ✅ Complete                   |
| M12 | The API gateway            | ✅ Complete                   |
| M13 | Authoring and admin        | ✅ Complete                   |
| M14 | The rest of the endpoints  | ✅ Complete                   |
| M15 | The client swap            | ✅ Complete                   |
| M16 | Continuous integration     | ✅ Complete                   |
| M17 | Hardening                  | ✅ Complete                   |
| —   | Cleanup after M17          | ✅ Complete                   |
| M18 | Email and reminders        | ✅ Complete                   |
| M19 | File storage               | ✅ Complete                   |
| M20 | Owner sign-up              | ✅ Complete                   |
| M21 | Organisation settings      | ✅ Complete                   |
| M22 | The marketing story        | ✅ Complete                   |
| —   | The front door             | ✅ Complete                   |
| M23 | Two-pane course builder    | ✅ Complete                   |
| M24 | Lessons as pages of blocks | ✅ Complete                   |
| M25 | Three views                | ✅ Complete                   |
| M26 | Quick wins                 | ✅ Complete                   |
| M27 | Deployment                 | ✅ Complete                   |
| M28 | The console                | ✅ Complete                   |
| M29 | Website pricing            | ✅ Complete                   |
| M30 | Console control foundation | ✅ Complete — awaiting review |
| M31 | Organisation management    | ✅ Complete — awaiting review |
| —   | Lessons in order           | ✅ Complete — awaiting review |
| —   | The learner flow           | ✅ Complete — awaiting review |
| —   | The builder flow           | ✅ Complete — awaiting review |
| —   | Course builder phase 2 API | ✅ Complete — awaiting review |
| —   | Course import (phase 3)    | ✅ Complete — awaiting review |
| —   | CoreTalentCraft            | ✅ Complete — awaiting review |
| —   | A lesson from a document   | ✅ Complete — awaiting review |
| —   | Learner To do list API     | ✅ Complete — awaiting review |
| —   | Learner To do screens      | ✅ Complete — awaiting review |
| —   | Larger video, full screen  | ✅ Complete — awaiting review |

M22 to M26 and the front door were reported in their pull requests (#10 to #18) rather than
here; their decisions are DECISIONS 207–217.

---

## — A larger video, and full screen with Next ✅

The owner found the video small, and in full screen there was no Next (COR-115, built in
COR-118 to the design on COR-117). DECISIONS 326.

### Exit criteria

| Criterion                               | Result                                                    |
| --------------------------------------- | --------------------------------------------------------- |
| The video fills the height that is left | ✅ 1326 px wide in a 1920 × 970 window, with no scrolling |
| Next and every control in full screen   | ✅ the lesson's own footer, Contents, Notes and shortcuts |
| Must-watch holds in full screen         | ✅ the same lock and the same limit on seeking            |
| Next to a video stays in full screen    | ✅ and plays; anything else leaves full screen first      |
| Where there is no full screen (iPhone)  | ✅ fills the window instead                               |
| Nothing overlaps in the lesson's header | ✅ every kind of lesson and preview, 320 to 1280 px       |

### Not done

- Tried in Chromium and Firefox only: not in Safari, on a real iPhone, iPad, Android phone or
  Mac, or with a screen reader.

---

## — The learner To do screens ✅

Phase L1 of the learner redesign (COR-5, COR-92), on the API from COR-91. The owner tried the
prototype on `/dev/learner` and accepted it before these were built. DECISIONS 322 and 323.

### Exit criteria

| Criterion                                   | Result                                                              |
| ------------------------------------------- | ------------------------------------------------------------------- |
| Home leads with To do, most urgent first    | ✅ tabs To do, In progress, Completed, Expired; This week beside it |
| Resume opens the lesson (Q3)                | ✅ `nextHref`; Start still opens the course home                    |
| Certificates in the main navigation (Q7)    | ✅ beside Paths; under More on a phone                              |
| Next finishes a lesson (Q2 = A)             | ✅ "Next finishes this lesson", then "Lesson complete"              |
| A band ends a module                        | ✅ `ModuleBand` replaces the Module complete screen                 |
| The quiz owns the footer; Retry when failed | ✅ `PlayerFooterBar`                                                |
| The finish dialog offers the next To do     | ✅ in place of a recommended course                                 |

### Not done

- A learner cannot renew alone yet (320). The row says "Needs renewing" and to ask an
  administrator to reopen the course, and its button says "See course". Finishing it again
  before the certificate expires gives the new one straight away (325).

---

## — The learner To do list, API half ✅

Phase L1 of the learner redesign (COR-5, COR-91): `GET /me/home` answers "what should I do
next" with one list, most urgent first. The page itself is the next pull request and looks the
same until then. No migration. DECISIONS 320.

### Exit criteria

| Criterion                               | Result                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| One list, most urgent first             | ✅ overdue, due soonest, to renew, then no date: started before not started             |
| Each row says what it is and what to do | ✅ `kind`, `nextAction`, `nextUnitId`, and `renewBy` for a certificate about to run out |
| The API and the demo order it the same  | ✅ both call `toDoList` in the contracts                                                |
| Nothing the page reads now has changed  | ✅ `continueLearning`, `dueSoon` and `inProgress` list what they did                    |
| Only the learner's own rows are read    | ✅ tested with another learner's course and certificate                                 |

### Not done

- Renew has nowhere to go yet: a finished course opens again only when an administrator resets
  it (DECISIONS 233). Finishing early issues a new certificate since DECISIONS 325.

---

## — CoreTalentCraft: a lesson from a document ✅

"Import from document", the third way to start a lesson in the owner's pictures (COR-56),
which the pull request before this one left out. A Word document's text becomes the
lesson, a text block to each of its sections, and a PDF becomes a lesson that shows it.
There is no AI in it and no database change. DECISIONS 305.

### Exit criteria

| Criterion                                      | Result                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The start screen offers a document             | ✅ "Import from document", between Start from scratch and Use a template                  |
| A Word document becomes the lesson's text      | ✅ divided at its shallowest heading into text blocks, 40 at most, every one sanitised    |
| A PDF becomes a lesson that shows it           | ✅ one PDF block, kept as a lesson PDF through the upload path, its pages counted         |
| Nothing is saved until the author saves        | ✅ the endpoint answers with a page; Save is the ordinary one and Discard puts it back    |
| What did not come across is said               | ✅ a line above the lesson counts the pictures left out and the tables that became text   |
| A file that cannot be read is refused in words | ✅ the kind and size are checked in the browser first, then by the API, in the same words |
| The course import still behaves as it did      | ✅ its 39 tests pass on the reader it now shares, with one import path changed            |

### What changed

- **Contracts.** `course-import.ts`: `ImportedLessonSchema`, `IMPORT_MAX_LESSON_BLOCKS`
  and `lessonImportTypeProblem`, the one sentence the API, the demo and the browser's own
  check all say.
- **API.** `POST /units/import` in `authoring.controller.ts`, served by the new
  `authoring/import/lesson-import.service.ts`. `received-document.ts` is the reading half
  of `course-import.service.ts`, taken out so both imports start from it, and `split.ts`
  has `splitLesson` beside `splitDocument`. No migration and no new dependency.
- **api-client.** `units.importDocument(file, options)` over HTTP with progress, and
  `useImportLessonDocument`. The mock imports a PDF and refuses a Word document.
- **Webapp.** `lesson-start.tsx` has the third way and the screen that chooses the file.
  `lesson-import.ts` holds its words and two small rules (which title wins, what the
  author is told). `unit-editor.tsx` fills the draft from what comes back.

### Verified

- Unit and integration tests, all passing: API 828 in 57 files against a scratch Postgres 18
  migrated and seeded, contracts 177, api-client 143, webapp 341, ui 458, database 24. New:
  `lesson-import.test.ts` (how a document divides into a lesson) and
  `lesson-import.integration.test.ts` (the endpoint: the page it answers with, that the
  ordinary save takes it, what is cleaned, the refusals, who may) in the API;
  the demo's import in `mock/import.test.ts`; and the webapp's `lesson-import.test.ts`.
  Lint, typecheck and format are clean across the repo.
- E2E against the mock: 110 passed, 12 skipped (the API-only ones), 1 failed, not from this
  change: "A video still uploading holds Save" fails the same way on untouched main on the
  machine this was built on, and CI runs it. 23 of the 110 passed only on a second run,
  the first having timed out on pages this does not touch while the machine was busy with
  other work. New: a lesson started from a PDF shows it and is a draft until saved (with
  an axe scan of the import screen, the two refusals said in the browser, Back, Discard,
  and a typed title kept); the demo says it cannot read a Word document.
- E2E against the API, the start screen's tests only: from scratch, from a template, from
  the sample PDF and from the sample Word document all pass. The Word one is API-only: the
  handbook opens as three text blocks under its own title, with the line about its picture
  and its table, and saves. Run with file storage in memory, since the machine has no
  S3Mock; CI runs the whole API suite with it.
- Looked at in the browser against the API at 1440×900, in the dark theme and at 375×812;
  the pictures are on the pull request.

### Known gaps

- A document can start a lesson but cannot be added to one that is already written.
- Pictures are left out and a table becomes a line of text per row, as in the course
  import; the line above the lesson says how many.
- A PDF's text is not read, so a PDF is always one block.
- A PDF from an import that is then discarded stays in storage until the daily sweep.
- **Generate with AI** is still left out by the owner's choice.

---

## — CoreTalentCraft: the way into a lesson ✅

The owner's five pictures of TalentLMS's course screen, in CoreLearn (COR-56): Add in
groups with the lesson builder at the top, a new lesson that asks how to start it, and
every block on a bar along the bottom of the lesson. The blocks themselves were already
here (DECISIONS 213); this is the way in. Screens only: no API, contract or database
change. DECISIONS 304.

### Exit criteria

| Criterion                                    | Result                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Add is grouped as in the first picture       | ✅ CoreTalentCraft on top, then Standard content, Learning activities and More, each a submenu |
| A new lesson opens asking how to start       | ✅ Start from scratch and Use a template; only what works is offered                           |
| From scratch is an empty page and a bar      | ✅ fourteen block buttons in the lesson's footer, each adding at the end of the lesson         |
| A template gives the lesson its blocks       | ✅ six layouts, a draft until Save, and the publish checklist asks for every block             |
| A video or a PDF is picked by name           | ✅ Standard content makes the lesson as that kind and opens on it, with nothing to save first  |
| None of TalentLMS's artwork or words is used | ✅ CoreLearn's own icons and sentences; the name is the owner's, written in one place          |

### What changed

- **Add menus.** `unit-icons.ts` has `ADD_LESSON`, `ADD_CONTENT` and `ADD_ACTIVITIES` in
  place of `ADD_KINDS`, and `LESSON_BUILDER_NAME`. `builder-outline.tsx` draws them as a
  first item and submenus, for both the Add button and "Add to this module"; "More" holds
  Module and Plan the outline. `course-builder.tsx` opens what was added as the kind that
  was picked.
- **Start screen.** `lesson-start.tsx` replaces `StarterPicker`: the two ways to start,
  then the template list, with Back. `unit-editor.tsx` keeps where a new lesson is (asked,
  from scratch, or being written) in state, not in the lesson.
- **Templates.** `lesson-templates.ts`: six lists of blocks, built from `newBlock`.
- **Block bar.** `page-editor.tsx`: `BlockBar`, drawn into the dock under the lesson, and
  the empty page a lesson started from scratch shows until its first block.

### Verified

- Unit tests: webapp 332 in 25 files. New: `lesson-templates.test.ts` (every template is a
  page the API's schema takes, has ids of its own, cannot be published as it came, and
  opens in the editor) and the Add menu's words in `builder-words.test.ts`. Lint,
  typecheck and format are clean across the repo.
- E2E against the mock: 98 passed, 11 skipped (the API-only ones), 2 failed, neither from
  this change. "A video still uploading holds Save" fails the same way on untouched main
  on the machine this was built on, and "Next's image optimiser is not served" could not
  look up `northwind.localhost` there; CI runs both. New: a lesson opens asking how to
  start and from scratch is built from the bar (with axe scans of the start screen and
  the bar); a video picked from Add opens on its video and a reading in its editor; a
  lesson started from a template has its blocks and Discard puts it back. Changed to go
  through the new menus: the planned course, the failed add, the survey and both upload
  tests.
- Looked at in the browser on the mock data at 1440×900, in the dark theme and at 375×812;
  the pictures are on the pull request.

### After the design review (COR-57)

Focus after starting a lesson, arrow keys on the bar, the names of the blocks on a
touchscreen, a lesson started with text asking how to start again, and the Add groups
opening off a phone's screen. DECISIONS 306. The e2e tests for them fail on the version
before.

### After v1.10.0 (COR-65)

The bar of blocks is docked on the window's bottom edge, centred and evenly spaced, with the
names under the icons on a wide window. A page lesson's Save is pinned above the lesson and
Delete lesson is after its last part. DECISIONS 311. The e2e test for the bar's place and
spacing fails on the version before.

### The editor full screen (COR-84)

Opening or creating a course hides the app's sidebar, in administration and the instructor
area. Menu in the top bar brings it back, and the person's own collapsed or expanded choice is
never touched. A link out of the editor now asks about unsaved changes. DECISIONS 314.

The course home's form stops widening at 64rem, so its lines stay readable on a very large
screen (COR-86). DECISIONS 317.

### Typing while a save runs (COR-87)

A lesson's title, an assignment's brief and a quiz keep what is typed while they are being
saved, and say "Unsaved changes". They used to go back to what had just been saved, under a
line that said "Saved". The e2e tests for the three fail on the version before.

The same is true of every section of the organisation's settings and of the certificate
designer (COR-95). A certificate template just created stays open where it was made, at its
own address, so typing on is safe. A lesson that finishes being added while something else has
unsaved changes asks about them before it opens. Discard is off while a save runs. The e2e
tests for each fail on the version before.

### The course page for somebody not on it (COR-90)

Phase L0 of the learner redesign (COR-5). A learner who is not on a catalog course adds it and
starts it in one press; where they cannot, the page says their administrator assigns it. "How
you finish" is the shared sentence, in the progress card. The breadcrumb goes back to where the
learner came from, and a phone's PDF controls no longer cover the page. DECISIONS 318.

### Known gaps

- **Import from document** was not on the lesson's start screen in this pull request. It
  is the next section, DECISIONS 305.
- **Generate with AI** is left out by the owner's choice on COR-56.
- The bar adds at the end of the lesson only; a block goes in the middle with the buttons
  inside the lesson, as before.
- "Clone units", which TalentLMS has under More, is not built: CoreLearn cannot copy a
  lesson yet.
- The instructor course's builder lessons and the explainer video's builder scenes show
  older screens (already so since the builder flow).

---

## — Course builder phase 3: importing a document, the API ✅

The API half of "Import a document" on the new start screen (COR-11, from the approved
COR-2 plan, phase 3): a Word document becomes a draft course split at its headings, and a
PDF becomes a draft course of one lesson that shows it. There is no AI in it. The screens
are a separate task. DECISIONS 303.

### Exit criteria

| Criterion                                      | Result                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A Word file is split at its headings           | ✅ Title or a lone first heading names it; next levels make modules and lessons; deeper stay inside |
| Its HTML is cleaned by the existing sanitiser  | ✅ every lesson through `sanitizeRichText`, then the same page check and cleaning as a saved lesson |
| A PDF becomes a lesson with a PDF block        | ✅ kept as a lesson PDF through the upload path; pages counted as it streams                        |
| The result is an ordinary draft course         | ✅ draft, assigned-only, taught by the importer, "General" unless a category is given               |
| A hostile document cannot take the server down | ✅ after 307: only measured XML reaches the reader, in a thread with memory and time limits         |
| Nothing new on the first-course path           | ✅ one file, and the title and category are optional                                                |

### What changed

- **Contracts.** `course-import.ts`: `ImportCourseParamsSchema`, `ImportedCourseSchema`,
  the accepted extensions, size limits and default category.
- **API.** `POST /courses/import` in `courses.controller.ts`, served by
  `authoring/import/course-import.service.ts`. `docx.ts` reads with mammoth (the new
  dependency), `zip-guard.ts` checks the archive first, `split.ts` does the split, and
  `pdf-pages.ts` counts a PDF's pages. `AuthoringService.createImported` makes the course
  in one transaction, sharing `insertCourse` with `create` and `createFromTemplate`. `FilesService.keep` is the
  second half of `upload`, so an imported PDF is stored exactly as an uploaded one.
- **api-client.** `courses.importDocument(params, file, options)` over HTTP, with
  progress like `files.upload`. The mock imports a PDF and refuses a Word document.

### Verified

- API 800 tests in 55 files, against a scratch Postgres 18 migrated to main and seeded, 39
  of them new. `course-import.test.ts` has 27, covering the committed sample
  `staff-handbook.docx`: the Title, modules, lessons, a nested heading, a list, bold, a
  link, a table and a picture. It also covers each splitting rule, a picture never
  unpacked, a linked picture not followed, a `javascript:` link dropped, and the archive
  guard against a zip bomb that claims a false size, too many files, a password, and
  truncated and non-zip files. The page counter is tested on the sample
  `two-page-guide.pdf` and with every chunk size. `course-import.integration.test.ts` has
  12 for the endpoint: the sample imported end to end, the importer can edit it, the title
  and category taken from the query, the stand-in text in an empty lesson, too many
  modules and a zip bomb refused with nothing made, a .docx that is not one, a PDF kept
  and counted, a learner refused, other file types refused, and no file.
- api-client 134 (4 new, the mock's import) and contracts 164. Lint and typecheck are
  clean across the repo.
- The reader was run over the 17 real Word documents in mammoth's own test data (not
  committed). All of them opened, including the strict-format one, and the external
  picture was counted, not fetched.

### Known gaps

- Pictures are left out, and the count is returned so the builder can say so. Bringing
  them in as image blocks needs a description for each.
- A table becomes a line of text per row, and footnotes land at the end of the last
  lesson.
- A PDF's text is not read, so a PDF is never split; PowerPoint is not imported yet.
- A PDF whose objects are compressed counts as 1 page until the viewer opens it.
- Word documents are read one at a time for the whole API, so a heavy one makes others wait
  (DECISIONS 307). An organisation can import one at a time (DECISIONS 308).
- The demo cannot import a Word document.

---

## — Course builder phase 2, the API ✅

The API half of phase 2 of the course creation redesign (COR-9, from the approved COR-2
plan): start from a template, a "chosen lessons" completion rule, one shared sentence for
how a course is completed, and publishing that can give the course to people in the same
step. The screens are a separate task. DECISIONS 302.

### Exit criteria

| Criterion                                      | Result                                                                                        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A course, its outline and settings in one call | ✅ `POST /courses/from-template`: Self-paced course and Onboarding programme, one transaction |
| Onboarding hands over to the path builder      | ✅ also makes a path with the course as step one, for anybody who may make paths              |
| A course can ask for only some of its lessons  | ✅ `CHOSEN_UNITS` and `Unit.countsTowardCompletion`; existing courses keep their rule         |
| The builder and the learner say the same thing | ✅ `completionSentence` in the contracts                                                      |
| Publish and assign in one step                 | ✅ `POST /courses/id/:id/publish` takes `{ assign }`; says how many are enrolled and emailed  |
| Email only through the existing mailer         | ✅ the wizard's enrolment and `NotifyService`; memory transport in tests, Mailpit locally     |

### What changed

- **Contracts.** `CompletionRuleSchema` gains `CHOSEN_UNITS`; `UnitSchema` and
  `UpdateUnitRequestSchema` gain `countsTowardCompletion`. `countedUnits` and
  `rollUpEnrollment` apply the rule. `completion-sentence.ts` writes "How it's completed".
  `course-templates.ts` holds the registry and the request and response shapes.
  `PublishCourseRequestSchema` and `PublishResultSchema` are the publish call's.
- **Database.** One migration, additive only: the enum value and
  `units.counts_toward_completion`, true by default.
- **API.** `AuthoringService.createFromTemplate`; `publish` takes `{ assign }` and returns a
  `PublishResult`. `EnrollmentsService.enrolIn` is the wizard's enrolment inside a
  caller's transaction, which `create` and publishing both use.
- **Client and mock.** `courses.createFromTemplate`, `courses.publish(courseId, input?)`,
  `useCreateCourseFromTemplate`, and `usePublishCourse` taking an optional `{ assign }`.
  The mock does each the API's way.

### Verified

- Contracts 177 tests (the rule and the sentence are new), api-client 135 (templates,
  publish and assign, chosen lessons). Typecheck across every package; lint on contracts,
  database, api-client and api.
- The API's new integration tests (in `authoring.integration.test.ts`) were written but not
  run on the machine that wrote them, which had no Docker or Postgres. CI runs them.

### Known gaps

- No screens yet: the template picker, the "counts toward completion" tick, the sentence in
  the builder and the course home, and the assign step of Publish are the UI task's.
- Policy to sign and Live training are not in the template list until COR-3's signature
  and live-session features exist.
- `emailCount` counts the new enrolments of active people with the email switched on, as
  the notifier decides; an email the notifier then skips for another reason (it has
  already been sent) would still be counted.

---

## — The builder flow ✅

The course builder, rearranged at the user's request: a new course is planned in one
list and built in one go, a lesson is put together a part at a time as learners will page
through it, the watch share sits on the video's part, and the builder opens on the course
home learners see. Nine screens were approved on a design canvas first. DECISIONS 276.

### Exit criteria

| Criterion                                       | Result                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Starting a course takes fewer steps             | ✅ Create opens the outline planner; one Build makes every module and lesson             |
| A lesson's parts can be seen while editing it   | ✅ part strip and part cards, numbered as learners meet them; Split here, Join, New part |
| A lesson's kind is not asked for twice          | ✅ Add offers Lesson; an empty lesson asks what it starts with, which is its first part  |
| The watch share is where it is felt             | ✅ a pill on the video or recording's part, with the line learners will read under it    |
| What the course is gets edited where it is seen | ✅ Course home: cover, category, stage, level, title, summary, about, modules, checklist |

### What changed

- **Contracts, API and mock.** `PlanOutlineRequestSchema` and `POST /sections/outline`:
  `planOutline` renames, reorders, moves, creates and deletes in one transaction,
  refusing another course's ids and duplicates. `insertUnit` is shared with
  `createUnit`. The mock does the same. The api-client has `sections.plan` and
  `usePlanOutline`.
- **Outline planner.** `outline-plan.ts` turns the typed list into the request and
  works out what it would delete; `outline-planner.tsx` is the screen.
- **Parts.** `part-blocks.ts` mirrors the player's `partsOf` and turns parts back into
  blocks, writing Continue only between two reading parts. `page-editor.tsx` draws the
  strip and the part cards; `unit-editor.tsx` asks what an empty lesson starts with.
- **Watch share.** `watch-share.tsx` is the pill and its choices; the field at the foot of
  the video and audio blocks is gone.
- **Course home and Settings.** `course-home.tsx` replaces Overview and the at-a-glance
  card, with the publish checklist beside it. `course-settings.tsx` keeps delivery,
  certificate and teachers, and sends only those.
- **Words.** Module for section in the outline, its menus and its dialogs; the Add menu
  lists Lesson, Quiz, Assignment, Survey and Module, each with a line under it.

### Verified

- Unit tests: webapp 251 (parts and the outline list are new), api-client 114, contracts
  105, ui 434, database 24. API 670 against a scratch database migrated to main, six of
  them new for `POST /sections/outline`: every kind built in one call, rename, move and
  remove, a module left out, another course's lesson refused, duplicates refused, and 403
  for another instructor and a learner.
- E2E against the mock: 92 passed, 8 skipped (the API-only ones). New: a course planned in
  one list and a lesson built part by part; adding a lesson now goes through "What does
  this lesson start with?"; axe scans of the outline planner and a lesson's parts.
- Checked in the browser against the real API and the scratch database, at 1440×900 and
  375×812: a course created, two modules and four lessons planned (one a quiz) and built,
  Video picked, the watch share changed, a reading part added and split, saved and
  reloaded with its three parts kept; the summary written on Course home with the
  checklist going from five to four; a quiz added to a built outline. It found and fixed
  four things: the kind picker and the chosen watch share looked disabled in the dark
  theme, the sidebar offered "Plan the outline" while it was open, a new quiz was counted
  as "1 lesson to make", and on a phone a part's header split its move and delete
  buttons across two lines.

### Known gaps

- The instructor course's builder lessons (3–6) and the explainer video's builder scenes
  show the old screens.
- A lesson's kind can no longer be picked from the Add menu, only its first part once it
  is open.

---

## — The learner flow ✅

The learner side, redesigned at the user's request: the course first, then each lesson
full screen and a part at a time. Next waits only for a must-watch video's share, PDFs
open in a viewer built in, text sections have more shape, and courses and paths show a
percentage. Ten screens were approved on a design canvas first. The course builder's
layout is left for its own canvas. DECISIONS 273–275.

### Exit criteria

| Criterion                                                | Result                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| The course opens on a preview of its modules and lessons | ✅ course home: modules, lessons, time, certificate, foldable module cards (275)        |
| A lesson is full screen, with no sidebar                 | ✅ header with module bar; lessons in a Contents drawer, notes in a Notes drawer (273)  |
| Each part of a lesson is its own screen                  | ✅ parts from the blocks: each video, audio, PDF and embed alone, Continue splits (273) |
| A video's Next waits for the instructor's share          | ✅ greyed with a lock and "Watch 90% of the video to go on · N% to go"                  |
| Text and PDF parts need no timer                         | ✅ minimum reading time and read-to-the-end removed from player, mock and API           |
| PDFs open in a viewer built in                           | ✅ thumbnails, zoom 50–200%, fit width, full screen, page by page (274)                 |
| Text sections look finished                              | ✅ part band with lead, term cards, step cards, Good to know callout, next-part card    |
| Courses and paths show a percentage                      | ✅ `ProgressBar showPercent`, course cards, the course home, path rings and steps (275) |

### What changed

- **Contracts, API and mock.** `minimumReadSeconds` is deleted, and `assertCompletable`
  checks only must-watch blocks against `block_watched`. No migration: `opened_at` stays
  as the watch-credit clock.
- **Player.** `lesson-parts.ts` splits a page into parts. `lesson-player.tsx` is the
  full-screen player: parts and their dots, Previous and Next across parts and lessons,
  the part kept in the browser, the Contents and Notes drawers, and the Module complete
  screen (`module-complete.tsx`). `unit-page.tsx` draws one part and reports whether
  Next may go on. A lesson finishes by itself on its last part; Mark complete and focus
  mode are gone.
- **Text.** `text-shapes.ts` finds terms, steps and a lead in the sanitised HTML, and
  `reading-blocks.tsx` draws them.
- **PDF.** `pdf-viewer.tsx` is a new viewer on react-pdf. It asks only for pages the file
  has, whatever the block's page count says.
- **Course home.** `course-overview.tsx` is rebuilt around progress and modules, with
  `outline-progress.ts` for the module numbers. The learner home's Continue goes there.
- **Percentages.** `ProgressBar` has `showPercent`; course cards use it. Paths use
  `usePathDetails` and `path-progress.ts`, and finishing a lesson refreshes them. My
  learning gains a Learning paths section (`path-ring-card.tsx`).

### Verified

- Unit tests: webapp 219 (parts, text shapes, path percentages are new), contracts 105,
  api-client 112, ui 434. API 664 against a scratch database migrated to main.
- E2E against the mock: 88 passed. New: the course home preview, reading lets you on
  while a video holds Next, and the PDF viewer, which caught a crash on a PDF with fewer
  pages than its block claimed. The one failure, the certificate check's
  `getByText("CoreLearn")` matching two lines, is in a page this change does not touch.
- Checked in the browser against the mock, at 1440×900 and 375×812: the course home, a
  reading lesson that finishes on opening, a recording and a video that hold Next, a
  three-part lesson (term cards, Good to know, step cards, next-part card, video, PDF
  viewer), the Contents drawer, Module complete, the paths list and a path page. It
  found and fixed three things: a heading repeating the title above its own lead, a
  video taller than the room between header and footer, and a near-white frame round an
  unloaded video in the dark theme.
- Compared screen by screen with the approved canvas after the pull request opened. Three
  gaps were closed: My learning's Learning paths section and 0% on its course cards, the
  watched share under a video, and the Module complete header.

### Known gaps

- The course builder's layout, which the user wants rearranged, needs its own canvas.
- Long pages written before this are one reading part until an author adds Continue
  blocks.
- The paths list loads each path's detail, a request per path.

---

## — Lessons in order, no skipping ✅

Built for an organisation's watch-and-read course with no quiz: learners must actually
read and watch each lesson, cannot skip ahead, and cannot mark something finished that
they skipped. The user chose each option before it was built: a course setting that is
off by default, strict finishing in every course, no skipping only on must-watch
recordings, and the new columns. The six screens were approved on a design canvas first.
DECISIONS 267–269.

### Exit criteria

| Criterion                                           | Result                                                                                              |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A course can make each lesson unlock the next       | ✅ "Lessons unlock in order" in course settings, off by default (267)                               |
| The API works out `isLocked` and enforces it        | ✅ no content, progress, finish, quiz, brief, hand-in or survey on a locked lesson; `LESSON_LOCKED` |
| Mark complete waits for the lesson's requirement    | ✅ greyed out with the reason beside it: watch, read to the end, time left (268)                    |
| The API refuses a finish that skips it              | ✅ minimum time from `opened_at`; must-watch blocks against server-credited `block_watched`         |
| Videos cannot be skipped ahead of what was watched  | ✅ controls held back, other seeks put back; files, uploads, HLS, YouTube, Vimeo, audio (269)       |
| Completion is time really watched, not the playhead | ✅ credited no faster than 2× real time; a dragged playhead counts for nothing                      |

### What changed

- **Data.** Migration `20261201090000_lesson_completion_rules`, additive only:
  `courses.lessons_in_order`, and `unit_progress.opened_at`, `block_watched` and
  `watch_credited_at`. Nothing is backfilled.
- **Contracts.** `completion.ts` holds the rules shared by API, mock and player:
  `lockedUnitIds`, `minimumReadSeconds` (moved from the player), `requiredWatchSeconds`
  and `creditableWatchSeconds`. Also `Course.lessonsInOrder`,
  `UnitProgress.blockWatched` and `RecordProgressRequest.watchedSeconds`. `PlayerUnit`
  gains `unlockAfter` and `nextUnitLocked`, and its `unit.content` is null while locked.
- **API.** Locks are worked out in `lesson-locks.ts`: in the player, outline and course
  detail, and in progress, quiz, assignment and survey writes. The finish check
  (`assertCompletable`) asks for the minimum time and credited watched time.
- **Player.** `useWatchFrontier` tracks what was played through and holds back seeks.
  The footer says what is left, and on a phone it gets its own row. Next is greyed and
  locked until the next lesson opens. A locked lesson says which one to finish first.
  The last report is flushed before a finish is asked for.
- **Builder and course page.** The course switch; a help line under the must-watch field
  ("can go back, but not skip ahead"); "Lessons open in order" on the course page.
- **Mock and seed.** The mock enforces the same rules. Northwind's New Hire Onboarding
  (whose description already says "take it in order") has the setting on.

### Verified

- Contracts 107 tests (completion rules included). API: the full suite passes on a
  scratch database, with the new `lesson-order` suite (12) and the rewritten completion
  rules in `progress` (time, dragged playhead, the real-time credit). Old tests that
  finished pages instantly now open the lesson "an hour ago" first. Webapp frontier
  logic: 10 tests.
- In the browser, as a seeded learner on New Hire Onboarding with progress reset, against
  the worktree API and a scratch database:
  - five of six lessons were locked, and a locked one's address showed "This lesson is
    still locked" with a link to the one to finish;
  - on the must-watch video, a seek-bar request to 3:20 and a direct `currentTime` jump
    were both held at the watched point, while rewinding worked;
  - playing credited real seconds on the server;
  - a forged finish was refused, and so was a write to the locked lesson;
  - the reading page went from "Read to the end" to "Keep reading: 1:54 left", then
    finished itself and opened Next;
  - the phone footer and the builder switch were checked too.

### Known gaps

- ~~A locked lesson's content is still in the course detail response (267).~~ Fixed by
  DECISIONS 315.
- Vimeo's own controls on a free account undo a skip rather than prevent it (269).
- The dev database was not migrated; the work ran against a scratch database.

---

## M31 — Organisation management ✅

The second of the console's six milestones: staff can now run an organisation from the
console rather than only switch it off. The six screens were approved on the design
canvas first (DECISIONS 262–265). Built on top of M30, whose pull request (#33) was
still open; this branch is cut from it.

### Exit criteria

| Criterion                                                      | Result                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| An organisation's page shows what it holds against what it may | ✅ Overview tab: people, storage, published courses, recent activity            |
| Staff keep tags and notes the organisation never sees          | ✅ tags on the page, in the list and as a filter; notes in a console-only table |
| Limits are set by hand and enforced                            | ✅ people, storage, published courses; refused in the API with the reason (262) |
| An organisation cannot raise its own limit                     | ✅ the application role has no UPDATE on those columns; tested at the database  |
| Features can be switched off without losing anything           | ✅ certificates, branding, video uploads, reports export (263)                  |
| Name, contact and address can be corrected                     | ✅ Settings tab; the address change warns, signs everybody out, can email (264) |
| An organisation without its owner can be rescued               | ✅ transfer ownership, invite an administrator, send an invitation again        |
| Deleting takes a super admin, a reason, the address and a code | ✅ and the audit entry outlives the organisation                                |
| Anybody can be found and helped back in                        | ✅ People: search, filters, password link, sign out, deactivate (265)           |
| Staff still cannot see anybody's work                          | ✅ no new grant on courses, submissions or passwords                            |

### What was built

- **Database** (`20261127090000_organisation_management`): six columns on `tenants`
  (three limits, `features_disabled`, `tags`, `contact_email`), `organisation_notes`,
  and the console role's new column grants and two read policies.
- **API**: `tenancy/limits.ts` (the checks and their sentences), called from inviting,
  reactivating, accepting an invitation, uploading, publishing, issuing certificates and
  saving branding. `console/organisation-management.service.ts` and
  `console/people.service.ts`, with their routes; `GET /users/seats` for the Users page.
- **Console**: the organisation page in four tabs, the People page, tags in the
  organisations list.
- **Customer side**: the "places taken" notice on Users, the limit sentences wherever a
  refusal already showed, menu entries and pages hidden for a feature that is off.

### Different from the approved design

- No single sign-on switch: there is no single sign-on to switch.
- "Earlier changes" on the Limits tab is three columns, not four: what changed and why
  are one sentence, as the audit log keeps them.
- The person panel has no "email confirmed": the console cannot read it.
- Password links and invitations go through the organisation's email queue, so the
  console says "on its way" and cannot say whether it arrived.
- Published courses come back under the limit by archiving; the product has no
  unpublish.

### Verified, not assumed

- API 623 tests, run against a scratch database; 17 are new, in
  `console-organisations.integration.test.ts`. Contracts 89 (7 new), database 24,
  api-client 112, webapp 179.
- Lint and typecheck clean across the repo.
- Walked through in a browser against the real API: the four tabs, saving limits, the
  People page and a person's panel; then as an organisation's administrator with one
  place left, the notice, a refused invitation, the certificates page and Reports with
  the features off.

### Known gaps

- ~~Reports export is hidden, not refused (263).~~ Fixed by DECISIONS 316.
- The organisation filter on People lists the first hundred organisations by name.
- Notes cannot be edited or deleted.
- Certificate pages other than the two lists are not gated; with the feature off they
  are reachable only by an old link.
- `support@corelearn.academy` must exist as a mailbox before a limit is set for anybody.
- An organisation's page shows its newest 100 notes and 50 audit entries; older ones are
  not reachable from there.

---

## M30 — The console's control foundation ✅

The owner audited the console as "very basic" and asked for one that gives full control.
The plan that followed is six milestones — control foundation, organisation management,
support tools, plans and billing, CRM, insight and operations — and this is the first:
everything later hands staff more power, so who they are and what they did comes first.
The five screens were approved on the console's design canvas before they were built
(DECISIONS 259–261).

### Exit criteria

| Criterion                                           | Result                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| A password alone opens nothing                      | ✅ a pending session reaches only the two-factor step (260)                 |
| Every member of staff has a second factor           | ✅ authenticator codes, set up at the first sign-in; no switch to skip it   |
| A lost phone has a way back that is not a back door | ✅ recovery codes; a super admin's reset; a server command for the last one |
| Staff see and end their own sessions                | ✅ Your security: sessions, sign-ins, password, two-factor                  |
| Roles can be made and adjusted                      | ✅ custom roles from the contract's permissions, applied at once (259)      |
| No custom role can grant itself more                | ✅ managing staff and roles stay with super admins, refused by the schema   |
| Everything staff do can be found again              | ✅ Audit log: search, who, what, when, sort, paging, CSV export (261)       |
| Sign-ins are on record, failed ones too             | ✅ `auth.` events, with the address and browser                             |
| A super admin can look after one member of staff    | ✅ their page: role, sign-in, sessions, reset two-factor, password link     |
| Long lists are paged and sorted by the server       | ✅ the audit log and organisations; both export                             |

### What was built

- **Database** (`20261126200000_console_control`): `staff_roles`, `staff_recovery_codes`;
  two-factor and role columns on `staff`; `verified_at` on `staff_sessions`; role, address
  and browser on `staff_audit_events`. Both new tables are the console role's alone.
- **API**: the two-step sign-in (`auth/state`, `auth/two-factor/*`), `account/*` for a
  person's own security, `roles`, a filtered and paged `audit` with `audit/export`,
  `staff/:id` and its actions, and a paged `organisations` with `organisations/export`.
  `totp.ts` and `staff-crypto.ts` are new and dependency-free. 35 new tests: 15 on the
  codes against the RFC's vectors, 20 against the database.
- **Console**: sign-in carries on through a code or the set-up with its QR code and
  recovery codes; Your security; Roles; Audit log; a page for each member of staff. The
  side menu gains Roles and Audit log, and your name opens Your security.
- **Command**: `staff:create --reset-two-factor`, for when nobody is left who can reset
  it from the console.
- **End-to-end**: the suite's member of staff now sets two-factor up in the browser, as a
  new one does, before the specs that use the console go on.

### How to run it

```bash
pnpm db:setup        # applies the migration
pnpm --filter @corelearn/api build
pnpm --filter @corelearn/api staff:create -- --email you@example.com --first Ada --last Lovelace
pnpm dev
```

Follow the link in Mailpit (<http://localhost:8025>), choose a password, and scan the QR
code with an authenticator app. Somebody already on the staff is asked to set two-factor
up the next time they sign in.

### Routes to review

At `console.localhost:3001`: `/login` (the password, then the code or the set-up),
`/security`, `/roles`, `/audit`, `/staff` and `/staff/<id>`, `/organisations` (sorting,
paging, Export CSV).

### On deploying

Every member of staff is signed out and sets two-factor up at their next sign-in.
`SESSION_SECRET` must not change afterwards without resetting everybody's two-factor
(DEPLOY.md).

### Known gaps

- Authenticator apps only: no passkeys or security keys, and no codes by email or SMS.
- The sign-up requests list and the staff list are not paged.
- The audit log cannot filter by exact dates, only by the periods offered.
- Locally every address reads `::1`; in production it is the visitor's, from the proxy.
- Console exports (organisations, people, audit log) stop at 10,000 rows.

### Proposed next

M31 — organisation management: edit an organisation, transfer ownership, limits and
feature switches, notes and tags, and a people directory across organisations.

---

## M29 — Website pricing ✅

The marketing site's prices were written into its pages. The owner asked for them in US
dollars (DECISIONS 257, #31) and then for staff to change them from the console: the Team
plan's price per person and the size of the free plan, by super admins and managers, with
viewers able to see them. The Pricing screen was approved on the console's design canvas
before it was built (DECISIONS 258).

### Exit criteria

| Criterion                                                    | Result                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Staff change the Team price and the free plan in the console | ✅ Pricing screen, `PUT /api/v1/console/pricing`                        |
| Managers and super admins change them; viewers only see them | ✅ `pricing:view` for every role, `pricing:edit` for the two            |
| Every change is on record                                    | ✅ a line in the staff record saying what it replaced, same transaction |
| The website shows the new prices without a release           | ✅ home, pricing and features pages regenerate at most once a minute    |
| A price the site could not print cannot be stored            | ✅ the same limits in the form, the API and CHECK constraints           |
| The application role cannot change them                      | ✅ no grant on the table; it reads through `app_website_pricing()`      |

### What was built

- **Database** (`20261126120000_website_pricing`): `website_pricing`, one row, $4 and free
  to ten to start; its grants to `corelearn_console`; `app_website_pricing()`.
- **API**: the console's `GET`/`PUT /pricing`; the public `GET /api/v1/pricing`, outside the
  tenant middleware. Six new integration tests in the console suite.
- **Console**: Pricing in the side menu, the screen with a live preview of the site's
  sentence and three sample bills, a read-only view for viewers, and the last twenty
  changes. The Staff page's table of roles gains the row.
- **Website**: the prices come from the API by `API_URL` on the server; the calculator, the
  plan cards, the FAQ, the home page's close and the features page's close all use them.
- **Deploy**: `API_URL` for `corelearn-web` in `deploy/compose.yaml`. Nothing to set by hand.
- **Tests**: contract tests for reading and writing dollars, and an end-to-end spec in which
  a manager changes the prices in the console.

### How to run it

```bash
pnpm db:setup        # applies the migration
pnpm dev
```

Sign in to the console at <http://console.localhost:3001> and open Pricing. The marketing
site (<http://localhost:3000>) reads the API at `http://localhost:4000/api/v1` in
development, and shows $4 and ten if it is not running.

### Routes to review

`console.localhost:3001/pricing`, as a manager or super admin and as a viewer;
`localhost:3000/`, `/pricing` and `/features` after a change; `GET /api/v1/pricing`.

### Known gaps

- Nothing bills or enforces the free limit yet: these are the numbers the site quotes.
- The first visitor after a deploy sees the page as built, with the default prices, while it
  regenerates.
- Plan names and what each includes are still in code.

### Proposed next

Billing: plans and a payment status per organisation, charged at the price set here.

---

## M28 — The console ✅

CoreLearn had an admin area for each organisation and nothing for CoreLearn itself. The
owner asked for a console on its own address, `console.corelearn.academy`, as the place
the office manages organisations from, with its own users and roles; chose separate staff
accounts, approval of sign-ups, suspension, creating organisations and platform totals for
the first version; and approved the seven screens on a design canvas before they were
built (DECISIONS 228–230).

### Exit criteria

| Criterion                                                                  | Result                                                                      |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Staff sign in at the console's address, and only there                     | ✅ own table, own cookie, 404 at every other address (228)                  |
| Roles decide what each member of staff may do                              | ✅ super admin, manager, viewer; one list read by the API and the console   |
| The console sees across organisations without bypassing row level security | ✅ `corelearn_console`, taken on per transaction, with its own grants (228) |
| A sign-up creates nothing until staff approve it                           | ✅ confirm proves the email; approve creates the organisation (230)         |
| An organisation can be switched off and back on                            | ✅ one answer at its address while suspended; nothing deleted (229)         |
| An organisation can be created for a customer                              | ✅ the form does what `org:create` does                                     |
| Everything staff change is on record                                       | ✅ `staff_audit_events`, written in the same transaction                    |
| The first super admin can be made                                          | ✅ `staff:create`, which emails a link to choose a password                 |

### What was built

- **Database** (`20261125180000_platform_console`): `staff`, `staff_sessions`,
  `staff_tokens`, `staff_audit_events`; `tenants.status`; the decision on a sign-up
  request; the `corelearn_console` role, its grants and its read policies.
- **API** (`apps/api/src/console`): staff sign-in, set-password and reset; staff and
  roles; organisations (list, detail, create, suspend, reactivate); sign-up review;
  overview and the record of what staff did. 26 new integration tests, among them that
  the application role cannot read a staff table or change an organisation's status.
- **Webapp**: the console's screens under `app/console`, served at the console's address
  by the proxy; the "we're reviewing your request" page after confirming a sign-up; the
  page a suspended organisation's address shows.
- **Deploy**: `console.<domain>` is allowed a certificate. The wildcard DNS record and
  the wildcard block in the edge proxy already cover it, so the server needs no change
  beyond deploying the release.

### How to run it

```bash
pnpm db:setup                       # applies the migration to the development database
pnpm --filter @corelearn/api build
pnpm --filter @corelearn/api staff:create -- --email you@example.com --first Ada --last Lovelace
pnpm dev
```

The link arrives in Mailpit (<http://localhost:8025>). The console is at
<http://console.localhost:3001>.

### Routes to review

At `console.localhost:3001`: `/login`, `/` (overview), `/signups`, `/organisations`,
`/organisations/<id>`, `/staff`, `/set-password/<token>`, `/forgot-password`.
At an organisation's address: `/signup/confirm/<token>`, and any page once it is suspended.

### Known gaps

- ~~No two-factor sign-in for staff.~~ Superseded: M30 added authenticator-app
  two-factor for staff.
- Lists are capped at 500 rows, not paged.
- One end-to-end (Playwright) test goes through the console, approving a sign-up; the rest of
  it was checked by hand in a browser.
- No billing, plans or marketing tools: those are later milestones.
- The suspended page's "Contact CoreLearn" button links to the marketing site's contact
  page, whose address there is still a placeholder.

### Proposed next

Billing: plans and a payment status per organisation, with suspension tied to it.

---

## M27 — Deployment ✅

Nothing had been deployed. The owner registered corelearn.academy and chose Docker, DNS
on Cloudflare (in the end kept at Hostinger, 223) and one environment for now (DECISIONS
218). The server turned out to be
the one that runs Texas Renters and Crystal Creek Air, and the owner chose to share it
(223).

### Exit criteria

| Criterion                                      | Result                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------- |
| Every service has a production image           | ✅ one Dockerfile: migrate, api, webapp, web; and backup                          |
| Built off the server, deployed by release      | ✅ a release's images go to ghcr.io, and the server deploys it by itself (226)    |
| Nothing disturbs the other sites               | ✅ its own routes file in the shared edge proxy, no ports, its own Postgres (225) |
| A new database comes up with tenancy intact    | ✅ the development roles, with the server's own app password                      |
| Migrations run before the new API, and gate it | ✅ `deploy.sh` runs migrate on its own before swapping anything                   |
| A release that is not healthy is undone        | ✅ code, images and routes put back unless `/health/ready` answers (226)          |
| Every organisation's subdomain gets HTTPS      | ✅ on demand in the edge proxy, once the API says the name is ours                |
| Uploads up to 1GB still work                   | ✅ DNS-only records, and `/api/*` straight from Caddy to the API                  |
| Email from corelearn.academy, signed           | ✅ one mailbox, "CoreLearn", with SPF, DKIM and DMARC passing (222); see gaps     |
| Secrets stay out of git and images             | ✅ `deploy/.env`, ignored by both                                                 |
| Nightly backups, off the server                | ✅ `pg_dump` as the owner, copied to a bucket of its own                          |
| Proven before it runs                          | ✅ the Images workflow builds, migrates, calls each service, checks the routes    |

### Live

Since 25 November 2026: corelearn.academy (`www.` sends there), the front door at `app.`,
and the first organisation, **Virgo**, made through sign-up and its emailed link. The
server deployed `v1.0.0` from `deploy.sh`, and `v1.0.1` by itself: it waited while the
release's images were built, then deployed it, healthy on the second check. A rollback
was rehearsed on `v1.0.0` before anything was public.

The first real use found two things, both fixed in `v1.0.1`. `www.` had no certificate:
as a block of its own, inside the on-demand wildcard, Caddy never issued it. And the
sign-up link went to an address that cannot have a certificate until its organisation
exists, so it now opens on the front door and hands the new administrator on (227).

### What changed

**`deploy/`** (DECISIONS 218–227): the Dockerfile, the compose file, CoreLearn's routes
for the server's edge proxy, the Postgres init script for the app role's password, the backup
job, and `deploy.sh` with the timer that runs it for each release. **`docs/DEPLOY.md`**
goes from nothing to a running installation: the DNS, email, the buckets (224), the
server, the settings, the edge proxy, the first release, releasing, updates and
rollbacks, backups and restores.

**In the apps:** `GET /health/ready`, which a deploy waits for (226); `GET /tls/ask`,
which the edge proxy asks before issuing a certificate;
Next's standalone output, only when the Dockerfile asks for it; the sign-up form's first
paint names the real domain; and the sender-name setting is gone (222).

### Known gaps

- **Email still uses development's app registration.** The server's `MICROSOFT_*` values
  are the app development uses, chosen for now by the owner, so the key there can still
  send as any mailbox in the tenant. Moving to **CoreLearn mail** and its one-mailbox
  scope (222) is DEPLOY.md step 2's Exchange commands, a new secret, and two values in
  `deploy/.env`.
- **Shared server.** A CoreLearn deploy reloads the edge proxy every site there uses (a
  bad file is refused, not served), and no memory limits are set. Texas Renters' route
  changes have to be copied into the edge by hand (225). One server is one point of
  failure for all of them; restoring is documented, and worth rehearsing once.
- **Texas Renters' old Caddy** is stopped and kept, with its volumes, as a way back from
  the edge. It can go once the edge has run a while (225).
- **Development's R2 token** can reach every bucket in the account, production's two
  included. Narrowing it to `corelearn` is the account owner's to do (224).
- **Node 24.22.3** is out; `.nvmrc` and the Dockerfile are on 24.22.1 and should move
  together.

---

## M21 — Organisation settings ✅

The settings page was hard to follow and missing what an owner needs. Reviewed with the
owner, who chose every addition offered.

### Exit criteria

| Criterion                         | Result                                                             |
| --------------------------------- | ------------------------------------------------------------------ |
| One way of saving, everywhere     | ✅ each section has Save and Discard; numbers checked on save      |
| Plain language                    | ✅ no "square mark", "sunken area" or contrast ratios              |
| Easy to find your way             | ✅ a section list alongside; across the top on a phone             |
| Sign-in address and help contact  | ✅ address with Copy; help contact on the sign-in page             |
| Time zone                         | ✅ dates in emails written in it                                   |
| Allowed email domains             | ✅ invitations outside them refused, in the dialog and the API     |
| An owner                          | ✅ handed over, never deactivated; alone can change admins         |
| Email sender details              | ✅ sender name; replies to reply-to, else the help contact         |
| Reminder timing                   | ✅ "due soon" days per organisation; weekly summary off for all    |
| Default certificate               | ✅ new courses start with it                                       |
| Export and delete                 | ✅ owner only; JSON download; delete with the address typed        |
| Format, lint, types, tests, build | ✅ 1,150 tests, cache bypassed; e2e: 67 on the API, 62 on the mock |

### What changed

**The page** (DECISIONS 196) is General, Branding, Learning, Email and reminders, Who can
join, Owner, and — the owner's alone — Danger zone. The sign-in page's footer names the
help contact; the Users list marks the owner and offers Deactivate only where it is
allowed; the invite dialog says which domains it takes; personal preferences say the
organisation's number of days and hide the weekly summary when it is off.

**Existing organisations** got an owner (their earliest administrator) and, where they had
no certificate template, "Certificate of completion" as their default.

**Logos, after review** (DECISIONS 197). Uploading a square logo made the organisation's
name disappear from the header. Now only a wide logo stands alone; a square one has the
platform name beside it, and the logo preview in settings says which it will be. A small
logo set without a full one no longer brings back CoreLearn's mark.

### Tests

- API: organisation settings end to end — general fields, reminder timing, allowed domains
  on invitations, sender and reply-to on a delivered email, the default certificate,
  switching the weekly summary off, owner rules, handover, export and deletion (13); the
  reply-to in a Graph message (1).
- e2e, both backends: sections save on their own and a typed 120 stays 120; the help
  contact on the sign-in page; allowed domains in the invite dialog; the owner's export
  download and typed delete confirmation; handover removing the danger zone; a square logo
  keeping the name beside it.
- Webapp: which logo shapes count as wide (3).

### Known gaps

- **Deletion is immediate.** No grace period and no undo; the export comes first.
- **The reminder schedule** is still the installation's; only the window is per
  organisation.
- **No layout editor for certificates**, carried over from M20.

---

### After review: quick wins from the TalentLMS comparison (DECISIONS 217)

Administrators choose who teaches a course in its settings. The courses and users lists
act on several ticked rows at once — archive or delete courses; enrol, group or deactivate
people. Surveys are a new kind of lesson, named or anonymous, with their results in the
builder (migrations `20261029150000_survey_unit_type`, `20261029150100_survey_responses`).

### After review: Admin, Instructor and Learner views (DECISIONS 216)

A switch in the header moves between three views, by role. Instructors work in `/teach`
— dashboard, their courses, their own learning paths, enrolments, grading, progress — and
the API limits all of it to the courses they teach. An administrator who switches to
Instructor sees the courses they teach. Learning paths now record who made them
(migration `20261029140000_path_creators`). Who teaches a course is still whoever created
it.

### After review: deleting and restoring courses (DECISIONS 215)

Administrators can delete a course nobody has been enrolled on, from a "…" on each row of
the course list or in the builder; one people have taken is archived instead, and an
archived course is restored by publishing it again.

### After review: the interactive blocks (DECISIONS 214)

Pages gain flashcards (all at once or one at a time), tabs or an accordion, a process
walked through step by step, a labelled graphic with numbered markers, and charts — bars, a
line, a pie, a ring or half a ring — drawn in the theme's colours with the numbers always
available as a table. None of it is recorded.

### After review: lessons are pages of blocks (DECISIONS 213)

Every Reading, Video, PDF, Audio and Embed lesson is now a page of blocks: text in five
styles, lists, images in seven layouts, video, audio, PDF, embed, dividers, Continue gates
and practice questions, built as cards in the builder and laid out in order in the player.
A migration converts existing lessons, moving "watch 90%" onto the video or audio block,
and each block keeps its own resume point.

### After review: a two-pane course builder (DECISIONS 211)

The outline is pinned on the left and whatever is open fills the rest: the overview with
the publish checklist, the settings, or a lesson or quiz, edited in the page rather than
in a drawer. One Add button, grouped into reading and doing, puts a new lesson in the
section you are working in and opens it. The open lesson is in the address, and leaving
unsaved changes — settings included — asks in a dialog: save them, keep editing, or throw
them away.

### After review: richer certificate templates (DECISIONS 205)

Templates can now choose a heading and a name typeface (eight faces, including script and
handwriting), a paper colour with type that adapts to it, a background pattern, portrait
or landscape, a seal, the logo's size, and a watermark — words or the logo, with size,
opacity, angle and single or repeated layout.

### After review: drafts stay with their builders (DECISIONS 204)

A draft could be assigned, and then showed on learners' home pages and was announced by
email. Enrolling now needs a published course, the wizard offers only those, and learners
never see a draft — not on home or My learning, nor by its address.

### After review: a checklist that says where (DECISIONS 203)

Each publish checklist item has a button to its fix — the summary box, the cover image,
the empty section, or the lesson's editor — and a new course's stand-in summary shows as
an empty box rather than as if it had been written.

### After review: course builder layout and confirmations (DECISIONS 202)

The builder puts the checklist and a course summary beside the outline on wide screens.
Deleting a section or a badge and revoking a certificate ask in a dialog, which cannot be
scrolled out of sight, instead of a banner elsewhere on the page.

### After review: uploads over 10MB (DECISIONS 201)

Uploads over 10MB failed with a 500 after thirty seconds: Next's `/api/v1` rewrite forwards
at most 10MB of a request body. `POST /api/v1/files` now has a route that streams the
upload to the API instead; checked up to 300MB.

### After review: previewing a draft's lessons (DECISIONS 200)

Course Preview now opens a draft's lessons for whoever builds courses, unenrolled, marked
as a preview with a way back to the builder. Nothing is recorded; quizzes and assignments
show a notice rather than saving an attempt or a hand-in.

### After review: video lessons uploaded or linked (DECISIONS 199)

- **Upload or link.** A video lesson takes an uploaded MP4/WebM (up to 1GB, with progress
  and Cancel) or a YouTube, Vimeo, `.mp4`, `.webm` or `.m3u8` link, and previews it in
  the learners' player, which reads the length in. Captions can be uploaded as `.vtt`.
- **One player** for every source: YouTube and Vimeo through Media Chrome's elements, so
  resume, speed and "watched 90%" count the same.
- **Also fixed:** the unused-upload sweep would have deleted uploaded videos after a day;
  the API's five-minute request limit would have cut off large uploads; the admin
  Courses category filter now includes drafts' categories.
- Migration `20261023140000_lesson_video_files` adds two file purposes.

### After review: certificate designer and admin layout (DECISIONS 198)

An audit of the administration area, page by page, on Virgo.

- **Certificates can be designed.** Templates open a designer with the real certificate as
  a live preview: classic, modern or minimal; brand colour or any accent; every line of
  wording; up to two signatures; logo, issuer and code on or off. Issued certificates show
  their template's current design. The templates list shows each one as a thumbnail.
  Migration `20261023120000_certificate_design` adds a nullable `design` column.
- **Layout.** A person's page, Gamification, Grading and the certificates banner use the
  page's width instead of a narrow left column; empty states sit in a dashed frame; the
  dashboard's five action cards share one row; your own profile has no Deactivate button.
- **Tests.** API 434 and webapp 138 pass, with new API tests for saving and validating a
  design. The template e2e spec was rewritten for the designer page but not run: the
  local dev server was in API mode against real organisations.

## M20 — Owner sign-up ✅

"Start free" went to the sign-in page: nobody could create an organisation without
somebody running a command for them. Decided with the owner at the start: each
organisation on its own subdomain, the owner confirms their email before anything is
created, and no 10-person limit until there is billing.

### Exit criteria

| Criterion                                       | Result                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| An owner can create an organisation             | ✅ `/signup`, from "Start free" and from the sign-in page          |
| Nothing exists until the email is confirmed     | ✅ the link creates the organisation, once, within 24 hours        |
| The owner lands signed in, on their own address | ✅ `{address}.corelearn.app/admin`, as administrator               |
| Each organisation is its own subdomain          | ✅ API through the app's origin; a cookie per subdomain            |
| Taken and reserved addresses are refused early  | ✅ checked as typed; checked again on asking and on confirming     |
| Pending sign-ups cannot leak                    | ✅ app role has no access; two narrow SECURITY DEFINER functions   |
| Format, lint, types, tests, build               | ✅ 1,136 tests, cache bypassed; e2e: 62 on the API, 58 on the mock |

### What changed

**Subdomains, end to end** (DECISIONS 193). The browser calls `/api/v1` on the page's own
origin and the webapp forwards it to the API, which reads the organisation from the
forwarded host. Locally `corepath.localhost:3001` is Corepath; email links point at each
organisation's own subdomain.

**Sign-up** (194). The form suggests an address from the organisation's name and checks it
as it is typed. Asking emails a link; following it creates the organisation, makes the
person its administrator and signs them in. Requests sit in a table the application cannot
read, reached through two functions; the organisation is created in the same transaction
that claims the link, so losing a race for an address gives the link back.

### Tests

- API: sign-up end to end against the database — addresses, the email, confirming on the
  right and wrong hosts, once only, a race for one address, and the cookie working only on
  its own subdomain (16); `*.localhost` resolution (1).
- e2e, both backends: the address follows the name and is checked as typed; signing up
  shows "check your email". Against the API: the email arrives, its link opens on the new
  subdomain, and the owner lands on the dashboard. The organisation is deleted afterwards.
- The whole API e2e run (58) now goes through the same-origin route.

### Finishing the administration area

Found by signing up a new organisation and using it as its administrator:

- **The account menu** in administration listed the learner's pages and "Switch to admin".
  It now holds the person's preferences — at `/admin/preferences`, inside administration —
  the organisation's settings and sign out.
- **No first course.** The category picker listed the categories already in use, so a new
  organisation could not create a course at all. Category is now a text box with
  suggestions: the organisation's own, plus a short starter list.
- **No certificates.** Nothing could award one (DECISIONS 195). Templates are made and
  edited under Certificates, chosen in a course's settings or the path builder, and every
  new organisation starts with one.
- **Self-deactivation.** An administrator's own row no longer offers Deactivate, which the
  API refused anyway.
- **Demo addresses** (`@northwind.example`) no longer appear as examples on sign-in,
  password reset and invitations; and the preferences page tells an administrator where
  to change their own details rather than to ask one.

### Known gaps

- **No "find my organisation"** on the bare domain: people need their address.
- **No limit on people, and no billing.** Superseded in part: M31 added a seat limit per
  organisation, set by CoreLearn's staff. There is still no billing.
- **No captcha.** Sign-up is rate-limited per address and every request costs an email.
- **One flaky accessibility check**, unrelated: a data-table row on Reports intermittently
  fails colour contrast under axe, in light and dark. Pre-existing.

### Proposed next

Deploy to staging, which this milestone made concrete: a wildcard DNS record and
certificate for `*.corelearn.app`, the webapp in front, and `/api/v1` routed to the API.

---

## M19 — File storage ✅

Until now nothing could be uploaded. A hand-in recorded file names and every download was
the same bundled PDF; a logo was a data URL in the tenant row, capped at 256KB; a course
could not have a cover at all; and a lesson's PDF or audio was an address somebody had to
host first. Provider chosen at the start: S3-compatible, with the owner's Cloudflare R2
bucket. Scope: all four — hand-ins, logo and mark, covers, lesson PDFs and audio.

### Exit criteria

| Criterion                                      | Result                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| Files are uploaded to a bucket                 | ✅ streamed, never held whole; R2 in production, S3Mock locally and CI    |
| Hand-ins carry real files                      | ✅ `fileIds`, the learner's own uploads, held to the assignment's rules   |
| Logo and mark upload                           | ✅ up to 1MB; addresses still work                                        |
| Course covers can be set                       | ✅ a new field in course settings                                         |
| Lesson PDFs and audio upload                   | ✅ beside the address field, which still works                            |
| A file is what it says it is                   | ✅ first bytes must agree with the extension; type never from the browser |
| Each file is readable by the right people only | ✅ logo public, lessons signed-in, hand-ins author and markers            |
| Audio can seek                                 | ✅ Range requests answered with 206                                       |
| Abandoned and replaced uploads are cleaned up  | ✅ daily sweep of anything over a day old that nothing refers to          |
| Nothing real is written by accident            | ✅ tests use memory, dev and e2e use S3Mock; R2 only when chosen          |
| Format, lint, types, tests, build              | ✅ 1,107 tests, cache bypassed; e2e on both backends                      |

### What changed

**One interface, three stores** (DECISIONS 188). `STORAGE_DRIVER` picks `s3` (any
S3-compatible bucket, R2 in production), `local` (Adobe S3Mock, now in
`docker-compose.yml` on :9090) or `memory`. Production refuses to start without `s3`.

**Upload first, refer later** (189). `POST /api/v1/files?purpose=…` returns an address; the
form saves it like any other. A daily `files-sweep` deletes uploads over a day old that no
logo, cover, lesson or submission refers to, so nothing has to remember to tidy up.

**Types come from the bytes** (190). The first 4KB decide what a file is, and must agree
with its extension. Downloads are `nosniff` and sandboxed; SVG only ever downloads when
opened on its own. The rules and their wording live in the contracts, so the webapp, the
mock and the API refuse the same files in the same words.

**Same-origin addresses** (191). Every file is `/api/v1/files/<id>`; the webapp forwards
the path to the API, and the proxy leaves `/api/` alone so a logo draws on the sign-in page.

**The mock keeps working.** It has no bucket: a logo is kept as the picture itself, and
everything else stands in as a bundled sample of the same kind.

### Tests

- API: byte sniffing, ranges, file names and ids (33 unit tests); uploads, downloads,
  permissions, hand-ins, logo and cover references and the sweep against the real database
  (17 integration tests); storage configuration (5).
- Webapp: the pre-upload check agrees with the rules (8).
- e2e, both backends: a logo uploads and draws; a too-big or wrong-type file is refused
  before upload; a learner hands in a PDF. Against the API only: a file that merely claims
  to be a PNG is refused, and the handed-in PDF downloads back through the app.

### R2, live

Verified with the owner's go-ahead, through the API's own `S3ObjectStore` against the real
bucket: one 54-byte object written, read back identical, read again as a byte range,
deleted, and gone (404) afterwards. Nothing was left in the bucket.

### Also fixed

The API's tests and the e2e API server now pin `DEFAULT_TENANT_SLUG=northwind`. A local
`.env` naming another organisation turned every request without a host into a 404.

### Known gaps

- ~~**Multi-tenant routing in production.**~~ Superseded: fixed in M20 and M27, and each
  organisation's own address now reaches the API as that organisation.
- **Deleting a person or an organisation.** Superseded for organisations: since M31 an
  owner (settings) or CoreLearn's staff (console) can delete one, and its files go with it.
  Deleting a person is still not in the product.
- **Lesson files are readable by anyone signed in to the organisation**, not only people
  enrolled on the course. Ids are unguessable and only shown to those who can see the
  lesson.
- **Durations and page counts** are still typed by hand after uploading audio or a PDF.

### Proposed next

Deploy to staging, as proposed after M18: it needs a host and budget, an address, and a
decision on single- or multi-tenant routing — which 191 now also depends on.

---

## M18 — Email and reminders ✅

Until now the API could not send an email. Invitation and reset links went to a debug log,
nothing that happened ever reached the bell, and the six "Email me when" switches governed
nothing. Scope chosen at the start: everything, reminders included. Transport chosen: the
owner's Microsoft 365, through an Entra app registration.

### Exit criteria

| Criterion                                    | Result                                                               |
| -------------------------------------------- | -------------------------------------------------------------------- |
| Invitations and resets are emailed           | ✅ and the link in the email is the one that works                   |
| Events notify in-app and by email            | ✅ enrolled, work marked, quiz marked, certificate earned            |
| Each person's email switches are honoured    | ✅ in-app always; email only when on                                 |
| Daily reminders: due soon, overdue, expiring | ✅ deduplicated — overdue at most weekly                             |
| Weekly summary                               | ✅ skipped for a week with nothing to say                            |
| Sending never blocks a request               | ✅ pg-boss in the same Postgres; enqueued in the event's transaction |
| No credential stored in the queue            | ✅ links are minted when the email is sent                           |
| Nothing real is mailed by accident           | ✅ Mailpit locally and in CI; Graph only when explicitly chosen      |
| Format, lint, types, tests, build            | ✅ 1,060 tests, cache bypassed                                       |

### What changed

**Three transports behind one interface** (DECISIONS 180): Microsoft Graph for real
mail, Mailpit — now in `docker-compose.yml`, inbox at http://localhost:8025 — for
development and CI, and memory for tests. Production refuses to start without choosing.

**Every email is a row** (181) in `email_deliveries`, written in the transaction of the
event it is about, with its job. The row is the outbox, the log and the dedupe key; the job
renders from current data, so a reminder about a course finished since is skipped, not
sent.

**Links are minted at send time** (182). The request stores a hash of a token nobody sees;
the job mints the real one. The queue never holds a working credential.

**pg-boss as the application role** (183), in a `pgboss` schema the role may create in.
`app_list_tenants()` lets the scheduler visit each organisation in turn, each in its own
tenant context.

**Notifications at last** (184). Enrolment by the wizard, marking, and certificates now
create the in-app notification and, if wanted, the email — from the same message, so the
bell and the inbox say the same thing.

**The daily run makes overdue true before chasing it** (185). An enrolment whose due date
passed with no activity used to stay "in progress" for ever; the dashboard could not see
it. Certificate expiry reminders ride on "Something is due soon", and the settings screen
now says so.

**A catalog test for tenant isolation** (186): every table with a `tenant_id` must have
forced row-level security and a policy, and the app role may own nothing in `public`.
Proven by breaking it on purpose.

**A build race from the cleanup, fixed** (187). The database package's lint ran while its
build regenerated the Prisma client under it.

### Verified

- **1,060 unit and integration tests**, cache bypassed, Postgres up — including 14
  that drive the real routes and then read the email: the invitation's link accepts the
  invitation, the reset's link sets a password that then signs in, overdue is chased once
  a week across three daily runs, a switched-off preference still notifies in-app.
- **The Graph requests**, against Microsoft's documentation: the token form, the sendMail
  URL and body, token reuse and expiry, which failures are permanent.
- **e2e against the real API and Postgres: 54 of 54**, including a new one that invites
  somebody through the admin screen, finds the email in Mailpit, follows its link signed
  out, and lands on home signed in as them. The API ran its real queue to send it.
- **e2e against the mock:** 59 passed, 3 skipped — the two redirect specs and the email
  spec, which need the real API.
- **By eye:** the invitation as it arrives, in Mailpit.
- **A live send through Microsoft Graph**, on 2026-10-22, with the owner's go-ahead: one
  message from `no-reply@texasrenters.com` to the owner's own address, through the API's
  `GraphTransport` and email layout. Graph answered `202 Accepted`, and the owner confirmed
  it arrived. That proves the app registration, the admin-consented `Mail.Send` permission
  and the mailbox end to end. Sent by a one-off script rather than through the app, so
  nothing was written to the database.

### Known gaps

- **The mock creates no notifications on events** (184). Nothing tests the bell after an
  event, so the backends can differ here unnoticed.
- **Reminders run in the installation's time zone**, UTC by default. Superseded in part:
  M21 gave each organisation a time zone, which its emails use for dates. When the
  reminder jobs run is still set by the installation.
- **No unsubscribe link.** Preferences are in the app's settings, which every email says;
  a one-click `List-Unsubscribe` header would need a signed link and an endpoint.
- ~~**No resend button for a failed invitation.**~~ Superseded: People and a person's page
  can resend an invitation (`POST users/:userId/resend-invitation`).
- **`Mail.Send` should be scoped to the one mailbox** with an Exchange application access
  policy before production — a Microsoft-side setting.
- **The client secret was shared in a chat transcript** and should be rotated in Entra.

---

## Cleanup after M17 ✅

Three loose ends from the M17 review, none of which needed a decision from anybody — and
a fourth that verifying the first one turned up.

### What changed

**The Prisma client is generated into the package** (DECISIONS 177). Written in a parallel
session on 2026-09-24 and left uncommitted in its worktree; landed here after being
verified again. `prisma-client` replaces the deprecated `prisma-client-js`, writes to
`packages/database/src/generated/`, and that directory is a declared build output — so
the database build is cached again, which 170 had had to switch off. Nothing outside the
package changed.

**Builds emit everything, every time** (178). Found by deleting `dist` to check the cache:
incremental `tsc` trusted a leftover buildinfo, emitted three of the package's four
files, and Turbo cached the result. `incremental: false` in the three build configs; Turbo
is the incremental layer. Older than 177 and present in `contracts` and `api` too — 177
only made it sticky. CI could never see it: a clean runner has no buildinfo.

**The dashboard's cards open the rows they count** (179). The filters behind
`?status=OVERDUE`, `?status=DRAFT`, `?state=expiring` and `?status=INVITED` now live in
the address, through one small hook. The enrolments screen gains the status filter it
never had.

**`format:check` stops walking into other sessions' worktrees.** `.claude/worktrees/` in
`.prettierignore`. It had been failing locally on 43 files that were not part of this
checkout.

### Verified

- `format:check`, `lint`, `typecheck`, `build` — all green, and `format:check` now green
  locally as well as in CI.
- **1,004 unit and integration tests**, Turbo cache bypassed, Postgres up — the 995 from
  M17 plus 9 for reading and writing a filter in the address.
- **The cache, by hand:** delete the generated client and `dist` with a stale buildinfo
  left behind, build, and get all four files; delete them again and get both back,
  complete, from `cache hit, replaying logs`.
- **e2e against the mock:** 59 passed, 2 skipped — the 57 from M17 plus a test per
  filtered card that follows the link and counts the rows. The intermittent axe check
  from M17 passed.
- **e2e against the real API and Postgres:** 53 of 53 — M17's 49 plus the four cards. This
  is the run that proves the relocated client at runtime: Playwright starts the API from
  its fresh build, and the seeder, which imports the client directly, re-seeds before
  every test.
- **By hand, in the browser:** "10 enrolments overdue → See who" opens ten overdue rows
  with "Overdue" in the new select; choosing another status rewrites the address,
  "Any status" removes the parameter, and `?status=bogus` falls back to everything.

### Still open

- **The seeded audio file does not exist** — unchanged; it needs a recording.
- The parallel session's worktree still holds its uncommitted copy of 177. It is now
  redundant and can be removed with that session.

---

## M17 — Hardening ✅

The security work phase 2 promised and did not deliver, found by reading the code during a
review of the whole app: author-written HTML was stored as sent and rendered as HTML for
everybody, nothing told the browser to refuse injected script, and the sign-in redirect
decisions 012 and 033 deferred to phase 2 had never been written. Plus the dashboard bug
the same review turned up.

### Exit criteria

| Criterion                                   | Result                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| Rich text cleaned by the API before storing | ✅ lesson text and course descriptions, DOMPurify on jsdom                |
| Non-web addresses refused                   | ✅ `UrlSchema` is http/https only, in both backends                       |
| Content-Security-Policy on every page       | ✅ nonce-based, no `'unsafe-inline'` for scripts                          |
| …that refuses injected script               | ✅ an injected `onerror` is blocked, in a browser, by a test              |
| …and breaks nothing of ours                 | ✅ the whole e2e suite fails on any violation; production checked by hand |
| Signed-out visitors sent to sign in         | ✅ `proxy.ts`, real API only, and back where they were going              |
| Dashboard marking card matches its queue    | ✅ mock and API, one function each side                                   |
| Format, lint, types, tests, build           | ✅ 995 unit and integration tests, none cached                            |

### What changed

**Author-written HTML is cleaned on the way in** (DECISIONS 171). An instructor could
`PATCH` a lesson with `<img src=x onerror=…>` — the editor would never produce it, but
nothing obliged them to use the editor — and it would run in every learner's and
administrator's browser with their session. The API now cleans lesson text and course
descriptions to exactly what Tiptap's StarterKit writes: no images, no handlers, no
`class` or `style`, links in new tabs forced to `noopener`. A lesson that was nothing but
an attack is refused on the field rather than stored empty.

**A URL in a contract is a web address** (172). `z.url()` accepts `javascript:` and
`data:`, and every such field ends up in an `src`. Found while looking for other ways
author input reaches the page.

**A nonce-based CSP on every page** (173). Scripts by nonce and `'strict-dynamic'`, never
`'unsafe-inline'` — the attack _is_ inline script. It costs static rendering: Next can
only nonce what it renders per request, so all 33 webapp pages are now dynamic, which
reverses the premise of 106. Images, media, frames and connections allow any https origin
until storage and a video provider pin them to known hosts.

**`proxy.ts` sends somebody with no session cookie to sign in** (174), against the real
API only, and the sign-in form sends them back — through a check that refuses
`//evil.example` and its relatives, because a sign-in page that forwards anywhere is an
open redirect. The cookie's name now lives in `@corelearn/contracts`, since the API sets it
and the proxy reads it and a mismatch would bounce everybody forever.

**The e2e suite fails on any CSP violation** (175), on every page every spec opens, so
the existing specs became checks that the policy breaks nothing.

**The dashboard counts what the queue lists** (176). The mock said 3 above a queue of 5:
it had never been brought in line with the API after M13 — wrong count, "Send reminders"
that sent nothing, expired certificates counted as expiring, empty cards hidden. The API
counted written answers by attempt while the queue lists them by answer. Both now count
through the function that builds the queue, and the mock's five cards are the API's.

### Verified

- **995 unit and integration tests**, run with the Turbo cache bypassed and Postgres up —
  84 more than M16. The new API integration tests store an `onerror` payload through the
  real route and read the row back clean.
- **57 e2e specs against the mock**, every one now also a CSP check: 54 passed, 2 skipped
  (the sign-in redirect tests, which need a real cookie), 1 failed once and passed in 41
  re-runs — an axe colour-contrast check on reports in dark mode, on a page M17 did not
  touch.
- **49 e2e specs against the real API and Postgres**, all passed: the 44 from M16 plus the
  sign-in redirect and back, the refused `//evil.example` return address, the marking
  card against the queue, and both policy checks — serial, re-seeded before each.
- **The production build by hand**, because the e2e suite runs `next dev`, which allows
  `eval`: the external HLS video, the PDF worker, the sandboxed embed, the lazy Tiptap
  editor, the dashboard, reports, settings, and the brand paint before first frame — no
  CSP refusals, no nonce or hydration warnings.

### Found along the way, not fixed

- **The seeded audio file does not exist.** `/media/sample-lesson.mp3` is referenced by
  the seed and was never committed, so every audio lesson fails to load, on both
  backends. It needs a real recording, not a code change.
- **The dashboard's cards link with filters the screens ignore** — `?status=OVERDUE` and
  three others (176). "10 enrolments overdue → See who" opens the whole list.

### Known gaps

- **The marketing site has no CSP.** It renders no user content and is fully static; a
  nonce would make it dynamic for nothing.
- **`https:` on four directives** narrows when object storage and a video provider exist.
- **Styles allow `'unsafe-inline'`.** React's server-rendered `style` attributes and two
  libraries' runtime `<style>` elements cannot carry a nonce.
- **The e2e suite still runs `next dev`**, so an `eval` only production refuses would not
  be caught by it. Moving it to a production build was already a known gap from M16; this
  milestone adds a reason.
- **`SESSION_COOKIE_DOMAIN` is now required in any deployment where the API and the app
  are on different hosts.** Without it, everybody signs in and is redirected straight back
  to sign-in. Written into `.env.example`; a deployment milestone should check it at
  startup.

---

## M16 — Continuous integration ✅

Everything that has been run by hand for sixteen milestones now runs on every pull
request. Nothing new is built here; what changes is that "green" stops meaning "green on
the machine of whoever last remembered".

### Exit criteria

| Criterion                          | Result                                              |
| ---------------------------------- | --------------------------------------------------- |
| Lint, types, tests, build in CI    | ✅ 911 tests, 30 files, on a runner with no history |
| End-to-end in CI                   | ✅ both backends, as separate jobs                  |
| Formatting enforced                | ✅ `format:check` first, and it was red on 38 files |
| A real database, not a stub        | ✅ the repo's own compose file, both roles          |
| Runs are not duplicated or stacked | ✅ PR + main only; older runs cancelled off main    |
| It actually passes                 | ✅ and found three real bugs on the way there       |

### Measured, on the run that went green

| Job                   | Duration | What it ran                             |
| --------------------- | -------- | --------------------------------------- |
| Lint, types, tests    | 5m 26s   | 911 unit tests over 30 files            |
| End-to-end (mock)     | 3m 49s   | 52 specs                                |
| End-to-end (real API) | 7m 34s   | 44 specs, serial, re-seeded before each |

Seven and a half minutes wall clock, since they run in parallel. The unit test counts match
the local ones exactly, and the API job ran 13 test files including all nine integration
ones — so nothing skipped itself for want of a database.

The job timeouts are 20, 30 and 45 minutes: generous against those numbers, deliberately,
because one run is not a distribution. Worth tightening once there are enough samples to
know what a slow-but-healthy run looks like.

The database step prints the role table, and on this run it read:

```
    rolname    | rolsuper | rolbypassrls
---------------+----------+--------------
 corelearn     | t        | t
 corelearn_app | f        | f
```

Which is the security property the whole tenancy design rests on, asserted by Postgres
itself in the pipeline's own log rather than by a comment.

### What changed

**Three jobs** (DECISIONS 163–165). `check` runs format, lint, typecheck, test and build.
`e2e` runs the 52 mock specs. `e2e-api` runs the 44 API specs against a real Postgres.
The last two are separate so a failure says which backend broke, and the mock job needs no
Docker at all.

**The database is the repo's `docker-compose.yml`**, not a `services:` block (164) — the
two-role setup that makes row-level security mean anything is created by an init script
mounted from the repo, and a service container starts before the checkout can provide it.
The run prints `rolsuper` and `rolbypassrls` for both roles, because that is the first
question anybody asks when an isolation test fails.

**Playwright starts the API** (166), the way it already starts the two Next servers,
waiting on `/health`. A developer's running API is reused; CI starts its own from `dist`.

**Two composite actions** hold the shared setup — `.github/actions/setup` and
`.github/actions/database` — rather than three copies of an install block, because one of
three copies always ends up without `--frozen-lockfile`.

### Found by turning the checks on

The first run failed all three jobs, and **neither failure was CI's** (169). Both were
ordering bugs that every developer's machine had been hiding, because every one of them
already had a `dist` and a `.env`:

- **A fresh clone does not build.** `prisma generate` loads `prisma.config.ts`, which needs
  `DATABASE_URL` to resolve, and everything builds through the database package — so the
  README's `pnpm install && pnpm dev` has been failing on a clean checkout since M11.
  Confirmed by moving `.env` aside and watching it break.
- **The seeder needs a build first.** It imports `buildSeed()` from `@corelearn/api-client`,
  which reaches `@corelearn/contracts` through its `exports`, which point at `dist`.
  Seeding a clean checkout dies with a module-not-found on a path nobody wrote down.

That is the case for CI more precisely than "a check nobody runs is not a check": the value
is that it runs them on a computer with no history.

The third run then failed on a commit that changed one Markdown file — the shape of a flaky
pipeline, and not flaky (170). `prisma generate` writes its client deep inside pnpm's
virtual store, outside anything a package-relative `outputs` glob can reach, so a Turbo
cache **hit** on `@corelearn/database#build` restored `dist/` and skipped the generate. The
first run passed only because its cache was empty.

A re-run would have gone green and left the bug as a coin flip on every build, a
developer's included. The build is now uncached, because a task whose outputs cannot be
declared must not be cached.

And, before the first run:

- **`pnpm format:check` was red on 38 files** (167): most of `apps/api`, written across
  M12–M14, plus `docker-compose.yml`, `pnpm-workspace.yaml`, and one of the M15 HTTP
  client files. `pnpm lint` had been green the whole time — ESLint does not check
  formatting. This is the argument for CI in one line.
- **The format glob had no `yml`**, so the file that defines the database was never
  covered.
- **Nothing told Prettier to leave `pnpm-lock.yaml` alone** (168), which adding `yaml` to
  the glob would have made a lockfile diff on every dependency change.

### Known gaps

- **The e2e jobs run `next dev`**, so CI compiles each route on first request. A
  production build would be faster and closer to what ships. No spec touches a `/dev/*`
  route, so the switch is available — it is a milestone of its own rather than a change to
  smuggle in beside the pipeline that is meant to catch regressions.
- **The Playwright browser is downloaded on every run.** Caching it is worth doing and is
  fiddly enough to deserve its own change.
- **Branch protection is not configured.** Requiring these checks before merge is a
  repository setting rather than a file, so it is the maintainer's to switch on.
- **`pg` warns that a query overlaps another on the same client** — `client.query()` while
  one is already running, deprecated and removed in pg 9. It is emitted by the adapter
  under normal use and has no effect today.

---

## M15 — The client swap ✅

The milestone the provider's optional `client` argument has been waiting for since M2.
The webapp now talks to the real API, and the only thing that decides is an environment
variable.

### Exit criteria

| Criterion                              | Result                                             |
| -------------------------------------- | -------------------------------------------------- |
| `HttpApiClient` implements `ApiClient` | ✅ all 92 methods, against `/api/v1`               |
| The app runs on it                     | ✅ `NEXT_PUBLIC_API_URL` set; mock is the fallback |
| Responses validated, not cast          | ✅ every one, against the contract schema          |
| The e2e suite runs against the API     | ✅ 44/44, same specs as the mock run               |
| The mock path still works              | ✅ 52/52, parallel, no database                    |
| `pnpm lint` / `typecheck` / `test`     | ✅ all green, 911 unit tests                       |

### What changed

**One client, written once** (DECISIONS 156). `HttpApiClient` is `HttpTransport` plus 92
thin methods: a path, a verb, a schema. Path segments go through `encodeURIComponent`
and query parameters drop their undefined entries rather than sending the string
"undefined".

**Every response is parsed** (157). The API already validates on the way out, so this is
a second belt — and it paid for itself on the first run by catching two endpoints that
had passed every server-side test and were still wrong on the wire.

**The dev toolbar is gone when there is no mock behind it** (158). It was still
rendering against the real API, offering a persona switcher that changed nothing and a
latency slider with nothing to slow down. The sign-in page's "any password works" hint
was in the same position and is now conditional too.

**`GET /settings` is public** (159). It was behind the session guard, so the sign-in
page — the one screen an organisation's own people reach before they have a session —
showed CoreLearn's name and CoreLearn's mark instead of theirs.

**Seven admin screens asked for more than the contract allows** (160). `limit: 200`
against a `CursorParams` capped at 100. The mock never validated params, so it had
worked all along; the API rejected it immediately.

**The e2e suite is backend-aware** (161). `E2E_TARGET=api` runs the identical specs
against the real API: `signInAs` becomes a real sign-in through `page.request`, so the
session cookie lands in the browser's jar, and `freshData` becomes a database re-seed.
Each sign-in presents its own `X-Forwarded-For` from TEST-NET-3, because five logins a
minute per address is a limit worth keeping and worth testing.

### Found by pointing it at the real thing

- **An endpoint returning `null` sent zero bytes**, and another sent a bare number as
  `Content-Type: text/html`. Nest takes the `response.send()` path for primitives.
  Both are now wrapped so the JSON path is taken.
- **Three e2e tests were ambiguous** and had always happened to resolve the way their
  author meant (162): a `/continue|start/i` locator that matched the header's "Start a
  streak" link once the streak was honestly zero, a commit button matched as
  `/^enrol \d+$/` that reads plain "Enrol" until its preview returns, and a person's
  name read from a `<span>` that came back empty.

### Verified by hand

Sign-in as learner and as admin, home, my learning, the catalog, achievements, the
player, and the admin dashboard, users, enrolments, grading and certificates — then a
full round trip: "Next unit" in the player completed the lesson, and the enrolment moved
to 57% with three units left in Postgres.

### Known gaps

- **The pickers still truncate at 100.** Clamping to the contract fixed the error, not
  the pattern. They should search on the server rather than loading everybody, and that
  is worth doing before a customer with more than a hundred staff arrives.
- **`apps/web` has no API client at all.** The marketing site's contact form still
  posts to a mock; there is no endpoint behind it yet.
- **No CI pipeline.** Both suites run locally, on request.
- **No Dockerfiles, no deployment.** Phase 3.

---

## M14 — Paths, certificates, notes, notifications, reports and settings ✅

The endpoints behind the last six groups of screens. With this the interface is closed:
every one of the 92 methods on `ApiClient` has a route behind it.

### What changed

Learning paths with their step ordering and the prerequisite check; certificate issue
and the public verification endpoint; notes; notifications and their unread count;
the four reports; and the organisation's settings and branding.

**Certificates are verified by a `SECURITY DEFINER` function**, because verification is
by definition something a stranger does without a session, and it has to reach across a
tenant boundary that row-level security otherwise closes. The function answers with the
certificate, the holder's name and the course — and nothing else.

**A certificate is withdrawn, not deleted** — `revokedAt`, so a verification can say a
certificate existed and was revoked rather than that it never existed.

---

## M13 — Authoring and administration ✅

Courses, sections, units, quizzes, enrolments, groups, users and the grading queue.

**Object-level permission, not just role-level** (the rule only an object can answer).
"An instructor may edit their own course" is not a question a role can answer, so the
CASL ability carries a condition — `instructorIds: { $in: [actor.id] }` — and the course
is fetched before the check rather than after it.

**Every write is authorised against the row it touches**, so a request that names an id
in another tenant gets a 404 from the database's own policy rather than a 403 from
application code that had to remember to look.

---

## M12 — The API gateway ✅

NestJS on Express, with the session, the guard and the learner path.

### What changed

**Sessions in an httpOnly cookie**, argon2id for passwords at the OWASP profile, and the
token stored as a SHA-256 hash so a leaked database does not hand over live sessions.

**Every request carries its tenant** through `AsyncLocalStorage` into a Prisma client
extension, so `set_config` runs inside the same transaction as the query it scopes.

**`completionCriteria` is enforced, not trusted** — the client used to report
`completed: true` and the server used to believe it, which meant a quiz unit could be
finished without answering the quiz. The server now checks the criterion it stored.

**Progress is capped at 99% until it is actually finished**, because a course that says
100% and IN_PROGRESS is a bug report waiting to happen.

Helmet, a global throttler, `nestjs-pino` with request ids, a JSON 404 for unmatched
paths, and health on `/health` outside the version prefix.

---

## M11 — Database and tenancy ✅

Postgres 18, Prisma 7, and 35 tables derived from the contracts rather than designed
beside them.

### What changed

**Tenant isolation is enforced by the database.** Every tenant-scoped table carries a
`tenant_id` and a row-level security policy, applied by a migration that loops over the
catalog rather than by 30 hand-written policies that someone has to remember to extend.
The application connects as a role that cannot bypass it, and refuses to start if it
finds it can.

**`TenantClient` does not expose `$queryRaw`.** A raw query through a scoped client
silently returns zero rows, because the scoping runs in a transaction the raw escape
does not join. Removing it from the type makes that a compile error.

**The seed is the mock's own `buildSeed()`**, imported rather than reimplemented — so
the database comes up holding exactly the data every screen was designed against, and
the two cannot drift.

---

## M10 — Polish and QA ✅

The milestone for the things every earlier one left behind: a shortcut nobody could
switch off, a sheet that threw work away without asking, a textarea where an author
was expected to type HTML, a queue that never showed written answers, and no
end-to-end tests at all.

### Exit criteria

| Criterion                              | Result                                                    |
| -------------------------------------- | --------------------------------------------------------- |
| Single-key shortcuts switchable off    | ✅ a switch on the shortcut sheet, remembered per browser |
| Unsaved work is not discarded silently | ✅ sheets ask; page forms warn before the tab closes      |
| Rich text where HTML was being typed   | ✅ Tiptap on lesson text and the course description       |
| Written quiz answers can be marked     | ✅ one queue, both kinds; the attempt is rescored         |
| End-to-end tests                       | ✅ Playwright, 52 tests across both apps                  |
| Accessibility sweep                    | ✅ axe on 18 screens plus 375-wide checks, all clean      |
| `pnpm lint` / `typecheck` / `test`     | ✅ all green, 631 unit tests                              |

### What changed

**Keyboard shortcuts can be turned off** (DECISIONS 077). WCAG 2.2 SC 2.1.4 asks for
single-character shortcuts to be switchable off, remappable, or active only on focus.
The player binds `j`, `k`, `n`, `f` and `?` at the document, so the first applies. The
switch sits on the sheet that lists them, reachable from a visible button in the header
as well as from `?`, and it is stored as the _off_ state so the server-rendered default
is "on" and nobody loses their shortcuts to a hydration flash.

**Closing a sheet with unsaved edits asks first** (078). The lesson editor and the quiz
editor intercept every way out — Escape, the X, a click outside — and offer Save,
Keep editing, or Throw them away. The page-level forms (course settings, the path
builder, the group form) additionally warn on `beforeunload`. App Router has no
supported way to block a client-side navigation, so an in-app link away from a dirty
form still loses it; those screens say "Unsaved changes" on the page as well.

**Lesson text and course descriptions are edited as rich text** (079). The lazy Tiptap
editor built in M1 was never wired up, so both were raw HTML in a monospaced textarea.
Tiptap only emits nodes in its schema, so this also closes the small hole where an
author could paste a `<script>` into a field that is rendered with
`dangerouslySetInnerHTML`.

**Written quiz answers are marked in the grading queue** (080, 081). M5 kept free-text
questions out of the score because counting them as zero made a quiz with a pass mark
of 70 and one written question in three impossible to pass. That fixed the arithmetic
and left the learner without the marks. Now a written answer waits, appears in the
grading queue beside assignment submissions, and the attempt is rescored over the whole
quiz once it has been read — including finishing the lesson if the pass only arrives
with the mark. A pass is claimed only when it cannot be withdrawn (081).

**Past attempts can be reopened.** A trainer's comment lands after the fact, so without
this it would only ever have existed on a screen the learner had already left.

**Playwright, with axe** (082, 083). 31 tests: the learner path, the builder, the
grading queue, the shortcut switch, the discard guard, the marketing pages and the
contact form, plus an axe scan of 18 screens and a no-sideways-scroll check at 375.

**`next typegen` runs before lint and typecheck** (084).

### Found by the sweep, and fixed

- **Three buttons in the player had no accessible name below 640px.** Outline, Notes
  and Previous hide their labels to fit a phone, which left icon-only buttons with
  nothing to announce. axe called it critical, correctly.
- **`@tiptap/extension-placeholder` is deprecated** in Tiptap 3 — it is published from
  `packages-deprecated`. Placeholder now comes from `@tiptap/extensions`.
- **The Tiptap editor rebuilt its options on every keystroke.** `useEditor` compares
  non-callback options by identity and pushes changed ones into the view, and the hook
  re-renders on every transaction so the toolbar can show what is active.
- **Two screens still promised a milestone.** The lesson editor said assignment
  authoring "lands with the grading queue in M8" (it did not), and organisation
  settings promised tenant theming "in M10".
- **The seeded attempts answered only the written question**, so a results screen
  showed "You skipped this one" beside a tick.

### Tenant colour theming

Added after the milestone review, on request.

One hex from an organisation now drives `--primary` and its whole family. Each derived
token is searched for rather than calculated: lightness walks away from the brand until
the pair it belongs to clears AA, chroma tapers with it and is held inside sRGB, and
the check is made on the rounded hex because that is what ships (DECISIONS 085).

The default green is left to the stylesheet (086), only the primary family moves (087),
and the colour is painted from a localStorage cache by an inline `<head>` script before
the first frame — which `next/script` cannot do (088). The settings screen previews the
result and names the adjustment it made (089).

Proved rather than asserted: 158 unit tests over fourteen awkward inputs, including
pure yellow and a grey with no hue, plus an e2e test that sets a colour an organisation
might really pick and runs axe over two themed screens.

### The tenant logo slot

An organisation's logo now stands in for the CoreLearn mark in both shell headers, on
the sign-in screen and on certificates (DECISIONS 090). It falls back to our mark
silently when there is no logo or the address loads nothing — a broken-image icon in
every header is worse than the wrong mark — and the settings screen, which is the only
place it can be fixed, previews it on both surfaces and says when it failed.

A plain `<img>` (091). The logo is decorative wherever words already name the
organisation (092), and the public certificate check deliberately keeps our mark (093).

A logo can be uploaded or pointed at, and both stay, because an organisation with a
hosted logo wants the address and one without wants the file picker (108). Phase 1
carries an uploaded file as a data URL, which is still a URL, so nothing that renders a
logo knows the difference — phase 2 changes one function. SVG is accepted because that
is what logos are, and the reason it is safe is that every logo renders in an `<img>`
(109). An uploaded file never appears in the address box, because forty thousand
characters of base64 in a text input is a form that looks broken when it has just
worked (110).

A square mark sits beside the logo for slots a wordmark cannot fit — the collapsed
sidebar — falling back to shrinking the logo when none is given (111). Pasting the wide
logo into it is advice rather than an error, because letterboxing is a reasonable thing
to want and a rule refusing it would be wrong more often than right (112).

### The product name

The organisation's name is now the product name everywhere one is shown: the header,
the welcome screen, notifications, the sign-in screen and the browser tab
(DECISIONS 095) — unless the organisation has named its platform, in which case that
name is used instead (100). `Tenant.productName` is nullable and falls back to the
organisation's own name.

The two are deliberately not interchangeable. `name` is the legal entity and stays on
certificates and the public verification page, where an auditor has to be able to match
it against the company; `productName` is what somebody signs in to. The settings screen
explains which is which rather than leaving it to be discovered on a certificate (101).

Not every mention became a name. Where the product is a place you are in, the name goes
in; where it is a system that behaves, it comes out and nothing replaces it (096).
Without a logo the header shows the organisation's monogram rather than our mark (097),
and the tab is patched by a client component that watches `<head>`, because setting it
once loses a race with hydration (098).

Three things stay ours: the public certificate check, the `SUPER_ADMIN` label, and the
settings copy that describes what the fallback mark is (099).

The installed app is theirs too (102). A manifest is fetched by the browser outside the
page, so it is served from a route handler that reads a cookie the client writes, with
a hand-written `<link>` that asks for credentials — Next's own link does not, outside a
Vercel preview, and without it the cookie never arrives and everybody gets our name.
What comes back from that cookie is treated as something somebody could have typed
(103), which is also why `apps/webapp` has unit tests now (104).

Page descriptions name nobody rather than naming the tenant (106), because injecting
the tenant would make thirty-three prerendered pages dynamic for text no screen shows
— and would still say "CoreLearn" to the stranger whose link preview is the one place
it would be read. A test walks the app directory to keep it that way (107). The root
`title` is now the only vendor default left, and it is what the server says to somebody
it cannot identify; the browser rewrites it as soon as it can.

### The dark theme

theme.css predicted in M1 that a dark theme would be "the same `:root` block redeclared
under `[data-theme=\"dark\"]`, and nothing in `@theme` has to change". It held
(DECISIONS 114). Every contrast pair the light palette is held to, the dark one is held
to by the same test, reading the same file.

The generator had to learn that "more contrast" means darker on a light page and
lighter on a dark one (115) — the part that would otherwise have failed quietly, since
searching the wrong way returns the end of the ramp rather than an error. The brand
tests now run all fourteen awkward colours against both palettes.

The choice is a preference on the person, not a media query, so somebody whose laptop
is dark but who wants CoreLearn light can say so (116); it is painted before the first
frame by the same script that paints the brand colour. The toaster now reads the page's
own attribute instead of a theme library nothing was providing, which retired
next-themes (117).

### Known gaps

- **A tenant logo drawn for a light background is dim on the dark theme.** The settings
  screen previews it on dark so an administrator can see that, but with one logo field
  there is nothing they can do about it. The fix is a dark-variant logo, which is a
  fourth image field and a decision rather than an implication.
- **The marketing site is always light.** It has no session and no switcher; following
  `prefers-color-scheme` there is a separate call.
- **No assignment authoring.** The brief and the accepted file types are on the
  assignment record with no editor; what is seeded is what learners see.
- **A client-side navigation away from a dirty form still loses it.** `beforeunload`
  covers leaving the page; App Router has no supported navigation guard.
- **Answers are held locally until a quiz is submitted.** Unchanged from M5 — it needs
  a per-answer endpoint.
- **axe is a floor, not a finish line.** It catches perhaps a third of what an audit
  would. Contrast, focus order and the keyboard paths are still checked by hand.
- **The e2e suite runs against `pnpm dev`.** It reuses a running server outside CI
  because `next dev` refuses to start a second one from the same directory.

---

## M9 — Marketing site ✅

`apps/web` had been the M0 wiring check since the start: one placeholder page proving
the shared UI rendered in both apps.

### Exit criteria

| Criterion                                    | Result                                                         |
| -------------------------------------------- | -------------------------------------------------------------- |
| Landing page                                 | ✅ hero, the problem, how it works, features, pricing, CTA     |
| Features                                     | ✅ grouped by who is using it — learner, author, administrator |
| Pricing                                      | ✅ three plans with real numbers, plus an FAQ                  |
| Contact                                      | ✅ validated form, real addresses, response expectations       |
| Header and footer                            | ✅ nav, mobile disclosure, no dead links                       |
| SEO                                          | ✅ per-page metadata, Open Graph, canonicals, sitemap, robots  |
| Responsive at 375 / 768 / 1280               | ✅ no horizontal overflow on any page                          |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 184 tests, 8 static routes                       |

### What exists

**Four pages, all statically rendered.** The marketing site depends only on
`@corelearn/ui` — there is no ApiClient here and no data layer, so the content is
written in the app and the whole site prerenders.

**The contact form composes an email** rather than posting into nothing (DECISIONS 072).

**Every footer link goes somewhere that exists** (073). The copyright line names the
company, CorepathBPO, and every email link goes to `support@corelearn.academy`. Until
COR-66 it said this was a demonstration product, and the addresses could not receive mail.

**URLs come from the environment** (074), and the sitemap is generated from the same
nav the header renders (075).

### Known gaps

- **No Open Graph image.** The metadata declares `summary_large_image` but there is no
  picture to go with it; that needs a designed asset, not a code change.
- **No legal pages.** Privacy and terms are real obligations for a real company, and
  writing fake ones would be worse than linking to none.
- **Pricing is not wired to anything.** "Start free" goes to the app's sign-in, because
  billing is well outside phase 1.
- **No analytics.** Deliberate until there is a cookie decision to make.

---

## M8 — Admin people and reporting ✅

Every `PlannedScreen` marker in the app is now gone.

### Exit criteria

| Criterion                                    | Result                                                         |
| -------------------------------------------- | -------------------------------------------------------------- |
| Users list and detail                        | ✅ filters, invite, activate/deactivate, per-person enrolments |
| Groups list and detail                       | ✅ create, rename, membership, auto-enrolment, delete          |
| Enrollments                                  | ✅ table plus a wizard with a review step that matches reality |
| Grading queue                                | ✅ oldest first, mark or send back, submission history         |
| Certificates                                 | ✅ expiry filters, verification links, revoke                  |
| Learning paths list and builder              | ✅ create, reorder steps, delete                               |
| Gamification                                 | ✅ badge CRUD, master switches, read-only levels               |
| Organisation settings                        | ✅ name, brand colour, four org-wide settings                  |
| Reports                                      | ✅ by course and by person, four ranges, real CSV export       |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 184 tests, 41 routes                             |

### What exists

**The API underneath.** Groups had `list` and `get`; certificates had no admin list;
paths and gamification had no authoring at all; settings could not be saved. M8 adds
all of it, plus the `#enrol` helper that self-enrolment, the wizard and group
auto-enrolment now share.

**The enrolment wizard** previews and then does exactly what it previewed —
see DECISIONS 065.

**Groups set membership wholesale** and apply their auto-enrol list to people already
in the group; leaving never unenrols (066).

**Reports export a real CSV**, BOM included so Excel does not mangle names (071).

### Fixed along the way

1. **`enrollments.create` enrolled nobody** — it returned the preview's count.
2. **`UserDetail` could not say whether an account was deactivated**, so the profile
   screen could not offer the right button.
3. **The `role="switch"` toggle existed twice**; it is now one component in the kit.

### Known gaps

- **Free-text quiz answers still cannot be marked.** The grading queue is built on
  `Submission`, which is an assignment record; quiz attempts have no equivalent queue
  and `QuizAttempt.results` has no per-question override. It needs contract work, not a
  screen — flagged rather than quietly widened.
- **Badge criteria are a promise, not a trigger.** Awarding needs a rule engine, which
  is phase 2.
- **Brand colour is stored but not applied** to the interface; theming from it is M10.
- **Logo upload, custom fields and level thresholds** are not editable — all need
  storage or a migration rather than a form.
- **Bulk actions on users** are deliberately absent; deactivating the wrong person is
  not a mistake worth making fast.

---

## M7 — Admin core ✅

### Exit criteria

| Criterion                                    | Result                                                              |
| -------------------------------------------- | ------------------------------------------------------------------- |
| Admin dashboard                              | ✅ action cards, completions chart, people, top courses, activity   |
| Course list                                  | ✅ search, status and category filters, sortable, create            |
| Course builder — sections                    | ✅ add, rename in place, delete with its units, reorder             |
| Course builder — units                       | ✅ add of all seven types, edit, delete, reorder, move sections     |
| Drag to reorder                              | ✅ within a section and across sections, with a keyboard equivalent |
| Per-type content editors                     | ✅ text, video, audio, PDF, embed; quiz and assignment own screens  |
| Quiz authoring                               | ✅ all seven question types with their answer keys                  |
| Publish checks                               | ✅ blocking and non-blocking, flagged on the lesson they concern    |
| Course settings                              | ✅ visibility, completion rule, due date, category, copy            |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 172 tests, 41 routes                                  |

### What exists

**The API the builder needed.** `ApiClient` had no way to create a section, add a
lesson or reorder anything — `courses.update` covers metadata only. M7 adds
`sections.*`, `units.*`, `courses.byId` and quiz authoring, all returning the whole
`CourseDetail` so the builder writes the answer into the cache rather than refetching
(DECISIONS 059).

**Reordering is one operation.** `units.reorder({ sectionId, unitIds })` — the units
named belong to that section afterwards. A cross-section drag, a within-section drag
and the "Move to section" menu are the same call (060).

**New units are placeholders, not blanks.** The content union has no empty case by
design, so `units.create` seeds recognisable placeholder content and the publish check
blocks on it until an author replaces it (061).

**Drag has a keyboard equivalent everywhere.** dnd-kit's keyboard sensor cannot cross
containers, so every drag is also a menu item (063).

### Fixed along the way

1. **The dashboard divided by the wrong population**, and said "38 of 35 learned
   something this month".
2. **`EMPTY_UNIT` was in the contract's enum and never raised** — nothing checked for a
   unit nobody had written.
3. **dnd-kit announced raw item ids** in the new nested list, as it had in the flat one.

### Known gaps

- **Cover images cannot be set.** `NO_COVER_IMAGE` is a non-blocking check with no way
  to answer it; uploads need storage, which is phase 2.
- **Assignment briefs are not editable** — the instructions, accepted file types and
  size limit belong with the grading queue in M8.
- **`shuffleQuestions` and a quiz time limit** are stored and honoured but not exposed
  in the quiz editor.
- **No unsaved-changes guard.** Closing the unit sheet with edits in it discards them
  without asking.
- **Rich text is a textarea of HTML.** The stored shape is right; the editor is M10.

---

## M6 — Learner engagement ✅

### Exit criteria

| Criterion                                    | Result                                                            |
| -------------------------------------------- | ----------------------------------------------------------------- |
| Catalog                                      | ✅ search, category, length and certificate filters, self-enrol   |
| Paths list and detail                        | ✅ step journey with complete, current, available and locked      |
| Achievements                                 | ✅ level, points, weekly streak, badge grid, points history       |
| Leaderboard                                  | ✅ scope and period both filter, viewer pinned, opted-out state   |
| Notes                                        | ✅ grouped by course, edit and delete, deep-link to the timestamp |
| Notifications                                | ✅ unread state, mark read on follow, mark all read               |
| Settings                                     | ✅ reduce motion, leaderboard opt-in, six notification toggles    |
| No `PlannedScreen` markers left for M6       | ✅ all eight replaced                                             |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 159 tests, 41 routes                                |

### What exists

**Catalog.** Search is deferred rather than debounced, and every filter is a query
param rather than client-side work, so the screen does not need rewriting when the real
API starts paging. Enrolling succeeds into "Open it" — the useful next move after
adding a course is opening it.

**Paths.** The detail view is the journey: a marker per step, a line that goes green
behind you, and the order stated in words ("Step 2 of 3") as well as drawn, because a
path made of dots and a line is one a screen reader cannot walk. Paths that do not
enforce order say so rather than implying a rule that is not there.

**Achievements.** Level and points, the weekly streak with its freeze state, badges
with earned first and locked ones still legible as goals, and where the last points came
from. `iconKey` maps to a Phosphor component in exactly one place, so the API never
names a component.

**Leaderboard.** Scope and period now filter — see DECISIONS 053. Someone who has not
opted in sees the whole board with a panel explaining that their points still count and
offering to join; the switch is here as well as in settings, where the consequence is
visible.

**Notes.** Grouped by course, editing in place, deleting behind an inline confirm. A
note taken at 1:35 of a video links to 1:35.

**Settings.** Toggles save on the spot with a live-region confirmation; profile fields
are read-only and say why. "Reduce motion" now does something — see DECISIONS 054.

### Fixed along the way

1. **The leaderboard's two controls did nothing.** Both arguments were accepted and
   ignored.
2. **"Reduce motion" had never been wired.** The CSS honoured it, the hook read it,
   nothing set it.
3. **The note timestamp was captured and discarded.** The player now honours `?t=`.
4. **The viewer's leaderboard row identified itself by colour alone on a phone**, where
   the name truncated away the "you" marker.
5. **Four client methods had no hooks** — `notes.update`, `notes.remove`,
   `notifications.markRead` and `me.updatePreferences` were unreachable from the UI.

### Known gaps

- **Search in the command palette is still a destination list, not search.** Now that
  there are screens with content to search, it is worth doing — M7 or M10.
- **Abandoned quiz attempts** still accumulate in the mock store (carried from M5).
- **WCAG 2.2 SC 2.1.4** — the player's single-key shortcuts are still not switchable
  off (carried from M5, DECISIONS 049).
- **No component tests for the new screens.** Verified in the browser; the mock
  behaviours behind them are covered by 56 api-client tests. Playwright is M10.

---

## M5 — Assessment and completion ✅

### Exit criteria

| Criterion                                    | Result                                                               |
| -------------------------------------------- | -------------------------------------------------------------------- |
| Quiz, all seven question types               | ✅ single, multiple, true/false, fill, matching, ordering, free text |
| Quiz flow                                    | ✅ intro, one question per screen, review, results                   |
| Timer                                        | ✅ derived from `startedAt`, survives a reload, auto-submits         |
| Instant and held-back feedback               | ✅ both, chosen per quiz                                             |
| Retry what you missed                        | ✅ carries the correct answers into a new attempt                    |
| Assignment                                   | ✅ brief, dropzone, timeline, feedback, resubmit                     |
| Course completion celebration                | ✅ time, points, badge, certificate, next course                     |
| Certificates list and detail                 | ✅ print-to-PDF, copy the check link                                 |
| Public `/verify/[code]`                      | ✅ valid, expired and not-found                                      |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 152 tests                                              |

### What exists

**Quiz.** The attempt lives on the server from the moment it starts, so a timed quiz
cannot be reset by reloading — an unfinished attempt is resumed, clock included. Which
phase to show is derived from whether such an attempt exists, so nothing races the
query. Answers are held locally until submit, which is the one thing a reload loses.

**Assignment.** A submission is a thread rather than a row: `history` keeps the note
that sent work back, so it is still readable after the work has been replaced.

**Certificates.** One fixed landscape-A4 layout drawn in container units, so the same
component is a thumbnail in the list and a document on the detail page. "Download" is
`window.print()`, because that genuinely produces a PDF.

### Fixed along the way

1. **Ordering questions arrived in the correct order** — already answered.
2. **Free text scored zero against the total**, making one quiz impossible to pass.
3. **`assignments.submit` pushed a row `mySubmission` never returned.**
4. **`SubmissionFile.url` rejected the mock's own download** and threw.
5. **`Celebration` hid the score panel** from anyone who had just failed.
6. **The player claimed Space document-wide**, breaking every focused button.
7. **Play/pause queried `"video"`**, which never matches `hls-video`'s shadow DOM.

### Known gaps

- Quiz answers are local until submit.
- Abandoned attempts accumulate and do not count against the attempt limit.
- The certificate designer (`CertificateTemplate` fields) is M8.
- Free-text answers are never marked — the grading queue is M7.

---

## M4 — Learner core ✅

### Exit criteria

| Criterion                                                               | Result                                                                                   |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Home                                                                    | ✅ Continue card, weekly goal, streak, due soon, in progress, recommended, welcome state |
| My learning                                                             | ✅ tabs with counts, category filter, sort, list and grid                                |
| Course overview                                                         | ✅ facts, outline accordion, state-dependent primary action                              |
| Lesson player, every unit type                                          | ✅ video, text, PDF, embed, audio                                                        |
| Notes drawer                                                            | ✅ timestamped on video and audio                                                        |
| Shortcuts                                                               | ✅ J K Space N F ?                                                                       |
| A learner can resume, complete units and see progress update everywhere | ✅ verified end to end                                                                   |
| `pnpm lint` / `typecheck` / `test` / `build`                            | ✅ all green, 141 tests                                                                  |

### What exists

**Home** answers one question. The Continue card is the only loud thing on the page and
names the exact next lesson with the time left; everything below it is deliberately
quieter. A brand-new learner gets one suggested course instead of a grid — offering
twelve first steps is the same as offering none.

**Player.** Outline rail, content, notes. Focus mode hides the rail and the transcript;
the outline becomes a drawer below `lg` and notes below `xl`. Controls stay sticky at
the bottom. Video resumes to the exact second and remembers playback speed as a
preference rather than a per-lesson decision. The transcript is click-to-seek, each cue
a real button. Text units complete on an `IntersectionObserver`. Audio uses the native
element, because the browser's own player is keyboard-operable and labelled for free.
Embeds are sandboxed without `allow-same-origin`.

**Shortcuts** stay out of the way while typing — otherwise writing "n" in a note would
open another note.

### Routes to review

| Route                                                                                       | What it shows                |
| ------------------------------------------------------------------------------------------- | ---------------------------- |
| http://localhost:3001/                                                                      | Home                         |
| http://localhost:3001/learning                                                              | My learning                  |
| http://localhost:3001/courses/workplace-safety-essentials                                   | Course overview              |
| http://localhost:3001/learn/workplace-safety-essentials/unt_workplace-safety-essentials_1_2 | Video lesson with transcript |

### Verified in the browser

- Home before: "Next up: Reporting an incident · 22 min left". Complete it →
  player shows Completed and 67% → home after: "Next up: An engineer talks through a
  near miss · 17 min left".
- HLS test stream loads: `readyState` 4, 635 seconds, all nine Media Chrome controls.
- Transcript cue seeks to exactly 95s.
- `N` opens notes **and** focuses the field, labelled "at 1:35".
- Typing "f" in the note field does not toggle focus mode. `?` opens the sheet, `F`
  hides the outline rail.
- Resume: left at 247s, returned at 247s.

### Two bugs this milestone found by using it

1. **Completing a unit updated the store and not the screen.** `useCompleteUnit` never
   invalidated the player's own query or the outline. A working mutation with a frozen
   UI looks exactly like a broken mutation — only reading the store told them apart.
2. **Position reports invalidated home every few seconds** during playback. They now
   invalidate nothing; a position changes no derived value.

### Known gaps

- **Quiz and assignment units show an M5 marker** in the player. Every other type is done.
- **Catalog, paths, achievements, leaderboard, notes page and settings** are still
  planned screens — M6.
- **Auto-advance and prefetching the next unit** are not wired yet; both belong with the
  completion flow in M5.
- **Notes cannot be edited or deleted from the drawer** — the client supports both; the
  Notes page in M6 is where that UI belongs.
- **No player tests.** Verified in the browser; Playwright coverage is M10.

---

## M3 — Shells and auth ✅

### Exit criteria

| Criterion                                                | Result                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------- |
| Learner shell                                            | ✅ top bar on desktop, bottom tab bar on phones            |
| Admin shell                                              | ✅ collapsible sidebar, top bar, "View as learner"         |
| Auth screens                                             | ✅ sign in, forgot password, reset password, accept invite |
| Command palette                                          | ✅ Cmd/Ctrl+K in both shells, permission-filtered          |
| Notifications popover                                    | ✅ unread badge, mark all read, empty and error states     |
| Role-based navigation                                    | ✅ verified across all four personas                       |
| Switching persona changes shell and navigation correctly | ✅ see below                                               |
| `pnpm lint` / `typecheck` / `test` / `build`             | ✅ all green, 141 tests, 34 routes                         |

### What exists

**Route groups.** `(auth)` has no shell — there is nowhere to navigate to yet.
`(learner)` and `(admin)` wrap their shells. 34 routes build; the ones whose screens
land later render `PlannedScreen`, which names the milestone rather than faking the
screen.

**Learner shell.** Wordmark, four destinations, a Search button that opens the palette,
streak chip, notifications bell with unread count, avatar menu. On phones the top nav
becomes a bottom tab bar — the learner side is mobile-first and a thumb reaches the
bottom, not the top. Four tabs at 64px each, well past the 44px minimum.

**Admin shell.** Collapsible sidebar grouped into Overview / Content / People / Delivery
/ Configuration, a mobile drawer, and "View as learner". The collapsed state persists as
a workspace preference.

**Auth.** react-hook-form + zod against the shared contracts. Google and Microsoft
buttons say why they do nothing rather than silently failing. Forgot-password does not
reveal whether an address exists. Reset and invite share one password pair with a single
reveal toggle covering both fields.

**Navigation model.** One file. Every item optionally declares a `Permission`, and both
shells and the palette filter against the list `/auth/me` returns — so the UI mirrors
the authorization rules instead of keeping a second copy.

### Routes to review

| Route                                  | What it shows                                             |
| -------------------------------------- | --------------------------------------------------------- |
| http://localhost:3001/                 | Learner shell, with links to the reference pages          |
| http://localhost:3001/admin            | Admin shell — switch persona to Admin or Instructor first |
| http://localhost:3001/login            | Sign in, with the tenant mark                             |
| http://localhost:3001/invite/any-token | Accept invite                                             |
| http://localhost:3001/dev/kitchen-sink | Unchanged from M1                                         |
| http://localhost:3001/dev/data         | Unchanged from M2                                         |

### Verified in the browser

- **Learner**: 4 nav items, avatar menu with no admin entry, `/admin` shows "That area is
  for admins and instructors".
- **Admin**: 11 sidebar items across 5 groups, "View as learner" present.
- **Instructor**: 4 sidebar items across 3 groups — no Users, Groups, Enrollments,
  Certificates, Gamification or Settings.
- **Palette**: Ctrl+K opens it; as an instructor it lists 4 admin destinations, not 11.
- **Sign in**: unknown address → "That email and password do not match an account";
  a seeded admin address → signed in and redirected to `/`.
- **Validation**: `aria-invalid` set, error id joined into `aria-describedby`, messages
  announced.
- **Notifications**: bell reads "Notifications, 2 unread"; populated and empty states
  both correct.
- **Mobile at 375px**: 4 tabs at 64px, correct `aria-current`, no horizontal overflow.

### Known gaps

- **No route guard.** Deliberate — see decision 033. Real protection needs the httpOnly
  session cookie from phase 2.
- **`/verify/[code]` is not built** — it belongs with certificates in M5.
- **Search is a palette entry point, not search.** Searching across courses and people
  lands with the screens that have something to search.
- **The learner home is still a signpost**, not the Continue card. M4.
- **No shell tests.** The shells are verified in the browser; Playwright coverage is M10.

---

## M2 — Contracts and mock layer ✅

### Exit criteria

| Criterion                                     | Result                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| All schemas                                   | ✅ every entity in §7, plus request/response and composite view shapes       |
| `ApiClient`                                   | ✅ all 16 resources                                                          |
| `MockApiClient`                               | ✅ seeded, persistent, latency/error/empty injectable                        |
| Seed content                                  | ✅ matches §10.2, asserted by 38 tests                                       |
| Hooks                                         | ✅ query-key factory + TanStack Query hooks                                  |
| Dev toolbar                                   | ✅ persona, latency, forced errors, empty mode — all verified in the browser |
| Every seeded entity parses through its schema | ✅ enforced on construction _and_ re-asserted in tests                       |
| `pnpm lint` / `typecheck` / `test` / `build`  | ✅ all green, 136 tests                                                      |

### What exists

**`packages/contracts`** — every entity from the domain model. Three places use a real
discriminated union rather than a bag of optional fields, because the code has to branch
on them anyway: unit content by type, completion criteria by kind, and questions by type.
A `SINGLE` question carries `correctOptionId`; a `FILL_BLANK` carries `acceptedAnswers`;
neither can be built wrong. `QuizForLearner` is a separate contract with the answer key
omitted.

**`packages/api-client`** — the `ApiClient` interface across all 16 resources,
`MockApiClient`, the query-key factory, and the hooks. The mock is not a fixture pile:

- Every response is parsed through its schema on the way out.
- Mutations are real and persist to `sessionStorage` for the tab. Completing a unit
  recomputes progress, can complete the course, issue a certificate and award points.
- Quiz grading is implemented per question type, including ordering and matching.
  `FREE_TEXT` is never auto-marked — it is graded by a person.
- Latency, one-shot failures and empty mode are injectable.

**Seed content** — Northwind Group, 40 people (2 admins, 3 instructors, 33 learners,
2 invited), 5 groups, 12 courses across 6 categories with hand-written lesson text,
12 quizzes, 3 paths, enrolments in every status, passed and failed attempts, submissions
waiting to be graded, earned and locked badges, a certificate expiring inside 30 days,
and read and unread notifications. People come from faker with a fixed seed; courses are
written by hand, because generated lesson text reads as noise the moment anyone looks at
a screen.

**Dev toolbar** — bottom-left, development only. Persona (including "Brand-new learner",
who has no enrolments), latency, fail-next-request, empty mode. Settings persist for the
tab.

### Routes to review

| Route                                  | What it shows                                                                                              |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| http://localhost:3001/dev/data         | Eight independent queries through the real hooks. Drive the toolbar and watch each panel react on its own. |
| http://localhost:3001/dev/kitchen-sink | Unchanged from M1                                                                                          |
| http://localhost:3001/dev/type         | Unchanged from M1                                                                                          |

### Verified in the browser, not assumed

- All eight panels render live data through the hooks.
- Persona switch → `ADMIN`, 16 permissions, "can view as learner".
- Empty mode → all four empty states, no seed rows left.
- Fail next request → exactly one panel errors, the rest keep working.
- Slow latency → all eight panels show skeletons on first paint, then settle.
- Due dates read "Due Thursday", "Overdue by 3 days", "Due in 6 days".

### Two bugs this milestone found by running it

1. **Seed dates were pinned to a fixed day**, so every row read "Overdue by 193 days".
   Now relative to today, with a regression test.
2. **"Fail next request" did nothing visible** — the query client retried the 5xx away.
   Injected failures are no longer retried.

### Known gaps

- **No screens yet.** `/dev/data` is a probe, not a product surface. Shells and auth are M3.
- **The `ApiClient` interface will grow.** It covers what M3–M8 need today; adding a
  method later is normal and does not break the "no screen changes" guarantee, since
  `HttpApiClient` implements whatever the interface says at that point.
- **Pagination is single-page.** `nextCursor` is always null in the mock; infinite
  scrolling arrives with the screens that need it.
- **`sessionStorage` holds the whole store as JSON.** Fine at this size; if the seed
  grows a lot it will want trimming.
- **Audio units point at a path with no bundled file** (`/media/sample-lesson.mp3`).
  The PDF is real and bundled; audio arrives with the player in M4.
- **No HttpApiClient.** Phase 2.

---

## M1 — Design system ✅

### Exit criteria

| Criterion                                    | Result                                                       |
| -------------------------------------------- | ------------------------------------------------------------ |
| Complete tokens                              | ✅ named tokens + OKLCH 50–950 primary scale + motion easing |
| OKLCH scale                                  | ✅ anchored on both brand greens, both round-trip exactly    |
| Contrast test                                | ✅ 32 assertions, parses `theme.css` itself, fails below AA  |
| Type specimen with one alternative           | ✅ `/dev/type` shows both pairings on the same content       |
| Custom components (§10.5) in all states      | ✅ 27 components on the kitchen sink                         |
| `pnpm lint` / `typecheck` / `test` / `build` | ✅ all green, 96 tests                                       |

### What exists

**Palette.** The 50–950 primary scale is generated in OKLCH with hue interpolated
between the two brand hues. Lightness decreases monotonically, chroma peaks at 500, and
500/700 round-trip to `#7bc043` and `#4a7a25` exactly. Measured on `--background`:
**700 and darker carry body text**, **600 is large-text and non-text only**, lighter
steps are fills.

**The contrast test is the real deliverable here.** It reads `theme.css` rather than a
copy, checks 20 foreground/background pairs plus the focus ring against all three
surfaces it can land on, and asserts the scale's shape. It would have caught all three
of the AA failures found at the end of M0.

**27 components**, on 23 shadcn primitives:

| Group           | Components                                                                              |
| --------------- | --------------------------------------------------------------------------------------- |
| Progress        | ProgressRing, ProgressBar, GoalRing, LevelProgress                                      |
| Time and status | TimeLeft, DueBadge, UnitStatusIcon, AutosaveIndicator                                   |
| Rewards         | PointsPill, StreakChip, WeeklyStreak, BadgeMedal, Celebration                           |
| Content         | CourseCard (hero/grid/row), ActionCard, EmptyState, PageHeader, AvatarGroup             |
| Controls        | SegmentedControl, InlineEditableText, FileDropzone, KbdHint, ShortcutSheet, CommandMenu |
| Heavy           | DataTable, SortableList, RichTextEditor                                                 |
| Illustration    | Seven spot illustrations, one family                                                    |

**`pnpm ui:add` now does three things**: runs the shadcn CLI, rewrites lucide imports to
Phosphor (failing loudly on an unmapped icon), and normalises radius and shadow classes
onto the CoreLearn scale. The manual tuning step Decision 006 predicted is retired.

### Routes to review

| Route                                  | What it shows                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| http://localhost:3001/dev/kitchen-sink | Tokens, OKLCH scale, type, radius, depth, and all 27 components in every state |
| http://localhost:3001/dev/type         | Both font pairings on the same content, with the case against each             |

### Verified, not assumed

- All 11 scale utilities generate; lightness runs 97.2 → 19.6 in Lab, monotonically.
- 33 section headings, 20 progress bars, 3 radiogroups, 151 icons render on the kitchen
  sink; Tiptap loads through its lazy boundary.
- No horizontal overflow at 375px or 1280px.
- 96 tests: 23 contract, 32 theme/contrast, 41 formatting and component behaviour.

### Known gaps

- **DataTable, SortableList and RichTextEditor have thin APIs on purpose.** They were
  built against no real data; their surfaces will firm up at first real use in M7/M8.
- **No Playwright or axe** — M10. Component tests cover roles, names and keyboard
  behaviour, but nothing has been run through a real accessibility engine yet.
- **The alternative font pairing loads on every page** while the comparison is open. It
  is removed once the pairing is chosen.
- **`--input` contrast is still unresolved** — see the decision below.
- **No dark theme.** Tokens are structured for it; phase 1 ships light only.
- **MockApiClient, hooks and the dev toolbar** — M2. Everything on the kitchen sink is
  hand-written sample data.

### Decisions needed to close M1

1. **Font pairing** — Bricolage Grotesque + Figtree (current), or Instrument Serif +
   Inter. `/dev/type` shows both, with the case against each.
2. **Icon weight** — regular, bold, fill or duotone. Currently `bold`, set in one
   constant (`ICON_WEIGHT`), so changing it is a one-line edit.
3. **Input border contrast** — `--input` `#d6dccc` is 1.33:1 against the background.
   SC 1.4.11 wants 3:1 for a form field boundary, which needs roughly `#8d9187` — a
   visibly heavier border than the rest of the surface treatment. Either darken it, or
   keep the light border and identify fields by a filled background plus the focus ring.
   Input now exists, so this is live.

---

## M0 — Foundation ✅

### Exit criteria

| Criterion                                      | Result                                                       |
| ---------------------------------------------- | ------------------------------------------------------------ |
| `pnpm dev` runs web on 3000 and webapp on 3001 | ✅ both serve HTTP 200                                       |
| `/dev/kitchen-sink` renders tokens             | ✅ 12 sections, 36 swatches, values read live from the CSSOM |
| `pnpm lint`                                    | ✅ 5/5 packages                                              |
| `pnpm typecheck`                               | ✅ 5/5 packages                                              |
| `pnpm test`                                    | ✅ 23 tests                                                  |
| `pnpm build`                                   | ✅ both apps, 5 static routes                                |

### What exists

**Monorepo** — pnpm 11 workspaces + Turborepo 2.11, Node 24.18.0 pinned in `.nvmrc`
and `engines`. Every third-party version lives in the `catalog:` block of
`pnpm-workspace.yaml`.

**`packages/config`** — shared TypeScript, ESLint and Prettier presets.
TypeScript runs `strict` + `noUncheckedIndexedAccess` + `noUnusedLocals` +
`verbatimModuleSyntax`. ESLint runs type-aware rules and enforces two of the
non-negotiables directly: `lucide-react` imports are banned, and bare hex colour
literals in `.tsx` files are an error.

**`packages/ui`** — the CoreLearn theme (`src/styles/theme.css`), `cn()`, and the
Button. Tokens cover surfaces, lines, brand, reward, status and charts, plus the radius
hierarchy (6/10/16px), two tinted elevations, and the reading measure (18px / 1.65 /
70ch). Tailwind's default shadow scale and the type steps above 60px are cleared.
Reduced motion is handled at the base layer for both `prefers-reduced-motion` and the
in-app `data-reduce-motion` attribute; `:focus-visible` always draws a ring.

**`packages/contracts`** — zod primitives (branded `Id`, slug, email, ISO datetime,
`paginated()`, `ApiError`) and every enum from the domain model. All types are inferred;
none are hand-written.

**`packages/api-client`** — the 16 resource names and the query-key root.

**`apps/webapp`** (3001) — root layout with `next/font`, a placeholder home, and the two
dev pages.

**`apps/web`** (3000) — placeholder landing that proves the shared package renders
identically in the second app.

### Routes to review

| Route                                  | What it shows                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| http://localhost:3001/dev/kitchen-sink | Every token, the type scale, radius, depth, Button, Phosphor weights, package wiring |
| http://localhost:3001/dev/type         | Bricolage Grotesque + Figtree specimen, tabular numerals                             |
| http://localhost:3001/                 | Placeholder home                                                                     |
| http://localhost:3000/                 | Placeholder landing                                                                  |

### Verified, not assumed

Checked in the running app rather than inferred from the config:

- Tokens resolve to the brief's values (`--primary` = `#7bc043`, `--background` = `#f8f9f5`).
- Utilities defined in the workspace package generate in both apps
  (`rounded-control` 6px, `rounded-card` 10px, `rounded-hero` 16px,
  `text-reading` 18px/29.7px, `max-w-reading` 70ch, `shadow-raised` foreground-tinted).
- Cleared steps really are gone: `shadow-lg` → `none`, `text-7xl` → no rule,
  while `text-6xl` is still 60px.
- Fonts apply: Bricolage Grotesque on headings, Figtree on body.
- No horizontal overflow at 375px or 1280px in either app.
- `:focus-visible`, `prefers-reduced-motion` and `[data-reduce-motion]` rules are all
  present in the served CSS.

### Known gaps

Deliberately left for later milestones:

- **No OKLCH 50–950 primary scale and no contrast test** — M1. M0 ships the named
  tokens from the brief at their stated hex values.
- **No alternative font pairing** on `/dev/type` — M1, for the approval decision.
- **Only one component** (Button). The rest of the custom component set is M1.
- **No component test infrastructure** (Testing Library + jsdom) — M1. Vitest currently
  runs in `packages/contracts` only.
- **No Playwright / axe** — M10.
- **`MockApiClient`, the `ApiClient` interface, hooks and the dev toolbar** — M2.
  `packages/api-client` currently exports only resource names and the query-key root.
- **Entity schemas** beyond primitives and enums — M2.
- **`output: "standalone"`** is not set on either app yet — phase 3, with the
  Dockerfiles. `outputFileTracingRoot` is already pointed at the monorepo root.
- **Dark theme** — tokens are structured for it, but phase 1 ships light only.

### Decisions needing a call at M1 review

1. **Font pairing** — approve Bricolage Grotesque + Figtree, or compare the alternative.
2. **Phosphor icon weight** — one standard weight; the kitchen sink shows regular, bold,
   fill and duotone side by side. Current default in components is `bold`.
3. **Input border contrast** — `--input` `#d6dccc` is 1.33:1 against the background.
   WCAG 2.2 SC 1.4.11 wants 3:1 for a form field boundary, which needs roughly
   `#8d9187` — a visibly heavier border than the rest of the surface treatment.
   Either darken it, or keep the light border and identify fields by a filled
   background plus the focus ring. Live at M1, when Input lands.
