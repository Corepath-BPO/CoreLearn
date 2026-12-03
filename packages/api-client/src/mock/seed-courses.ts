/**
 * Hand-written course content.
 *
 * People are generated with a seeded faker, but courses are not: generated
 * lesson text reads as noise the moment anyone actually looks at a screen, and
 * every state we are designing against (a quiz you can fail, a lesson worth
 * taking a note on, a due date that means something) needs content with real
 * shape. This is the authoring format; `seed.ts` expands it into entities.
 */

export type SeedQuestion =
  | {
      t: "single";
      prompt: string;
      options: readonly string[];
      correct: number;
      explain: string;
    }
  | {
      t: "multiple";
      prompt: string;
      options: readonly string[];
      correct: readonly number[];
      explain: string;
    }
  | { t: "tf"; prompt: string; correct: boolean; explain: string }
  | { t: "fill"; prompt: string; accepted: readonly string[]; explain: string }
  | { t: "order"; prompt: string; items: readonly string[]; explain: string }
  | {
      t: "match";
      prompt: string;
      pairs: readonly (readonly [string, string])[];
      explain: string;
    }
  | { t: "free"; prompt: string; sample: string };

export type SeedUnit =
  | { kind: "text"; title: string; minutes: number; html: string }
  | {
      kind: "video";
      title: string;
      minutes: number;
      seconds: number;
      transcript: readonly (readonly [number, string])[];
    }
  | { kind: "pdf"; title: string; minutes: number; pages: number; downloadable: boolean }
  | { kind: "embed"; title: string; minutes: number }
  | { kind: "audio"; title: string; minutes: number; seconds: number }
  | {
      kind: "quiz";
      title: string;
      minutes: number;
      passMark: number;
      attempts: number | null;
      timeLimitSeconds: number | null;
      questions: readonly SeedQuestion[];
    }
  | {
      kind: "assignment";
      title: string;
      minutes: number;
      instructions: string;
      /** Relative to "now", so the due state stays interesting as time passes. */
      dueInDays?: number;
    };

export type SeedSection = { title: string; units: readonly SeedUnit[] };

export type SeedCourse = {
  title: string;
  slug: string;
  category: string;
  /** Where in the employee’s journey, and how far along it is meant for. DECISIONS 272, 277. */
  stage?: string;
  level?: string;
  summary: string;
  description: string;
  visibility: "CATALOG" | "ASSIGNED_ONLY";
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  hasCertificate: boolean;
  dueInDays: number | null;
  requiresPassingQuizzes: boolean;
  /** Each lesson opens once the ones before it are finished. DECISIONS 267. */
  lessonsInOrder?: boolean;
  sections: readonly SeedSection[];
};

const p = (text: string) => `<p>${text}</p>`;
const h2 = (text: string) => `<h2>${text}</h2>`;
const ul = (items: readonly string[]) =>
  `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

export const SEED_COURSES: readonly SeedCourse[] = [
  {
    title: "New Hire Onboarding",
    slug: "new-hire-onboarding",
    category: "Onboarding",
    stage: "Entry",
    level: "Beginner",
    summary:
      "What Northwind does, who does it, and where to find things in your first week.",
    description: p(
      "Everything you need in week one, in about forty minutes. Take it in order — later lessons assume the earlier ones.",
    ),
    visibility: "ASSIGNED_ONLY",
    status: "PUBLISHED",
    hasCertificate: false,
    dueInDays: 7,
    requiresPassingQuizzes: false,
    lessonsInOrder: true,
    sections: [
      {
        title: "Welcome to Northwind",
        units: [
          {
            kind: "video",
            title: "What Northwind actually does",
            minutes: 6,
            seconds: 348,
            transcript: [
              [0, "Northwind supplies and services refrigeration for food retailers."],
              [
                22,
                "Most of our revenue comes from service contracts, not from the hardware.",
              ],
              [
                58,
                "That matters because the engineer on site is the person the customer judges us on.",
              ],
              [140, "Everything in this course comes back to that."],
            ],
          },
          {
            kind: "text",
            title: "Who does what",
            minutes: 5,
            html:
              h2("The five teams") +
              p(
                "Operations schedules and runs the engineer visits. Customer Service answers the phone and owns the customer relationship between visits. Sales brings in new contracts. Leadership is the regional managers. New Hires is you, for the next ninety days.",
              ) +
              p(
                "If you do not know who owns something, ask in your team channel before emailing anyone. Nine times out of ten someone answers in a minute.",
              ),
          },
          {
            kind: "text",
            title: "Your first week checklist",
            minutes: 4,
            html:
              p("By Friday you should have done all of these.") +
              ul([
                "Collected your laptop and phone from IT",
                "Been added to your team's channel",
                "Met your manager one to one",
                "Completed Workplace Safety Essentials",
                "Booked your ninety-day review",
              ]),
          },
        ],
      },
      {
        title: "How we work",
        units: [
          {
            kind: "text",
            title: "Asking for help",
            minutes: 4,
            html:
              p(
                "Nobody expects you to know things in week one. The expectation is that you ask early rather than spend half a day stuck.",
              ) +
              p(
                "A good question says what you tried, what happened, and what you expected. That is usually enough for someone to answer in one message.",
              ),
          },
          {
            kind: "pdf",
            title: "Benefits and holiday guide",
            minutes: 6,
            pages: 4,
            downloadable: true,
          },
          {
            kind: "quiz",
            title: "Check what you remember",
            minutes: 5,
            passMark: 80,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "Which team owns the customer relationship between engineer visits?",
                options: ["Operations", "Customer Service", "Sales", "Leadership"],
                correct: 1,
                explain:
                  "Customer Service holds the relationship between visits. Operations owns the visits themselves.",
              },
              {
                t: "tf",
                prompt: "Most Northwind revenue comes from selling hardware.",
                correct: false,
                explain:
                  "Service contracts are the larger share. Hardware is often close to cost.",
              },
              {
                t: "multiple",
                prompt: "Which of these should be done by the end of week one?",
                options: [
                  "Complete Workplace Safety Essentials",
                  "Book your ninety-day review",
                  "Close your first sale",
                  "Meet your manager one to one",
                ],
                correct: [0, 1, 3],
                explain: "Closing a sale is not a week-one expectation for anyone.",
              },
              {
                t: "fill",
                prompt:
                  "A good question says what you tried, what happened, and what you ______.",
                accepted: ["expected", "expected to happen"],
                explain:
                  "Those three things together are usually enough for someone to help in one reply.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Workplace Safety Essentials",
    slug: "workplace-safety-essentials",
    category: "Safety",
    stage: "Entry",
    level: "Beginner",
    summary:
      "The hazards you will actually meet on a Northwind site, and what to do about them.",
    description: p(
      "Annual refresher, required for everyone who visits a customer site. Forty-five minutes, and you need 80% on the final quiz.",
    ),
    visibility: "ASSIGNED_ONLY",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: 30,
    requiresPassingQuizzes: true,
    sections: [
      {
        title: "Before the shift",
        units: [
          {
            kind: "text",
            title: "What a good briefing looks like",
            minutes: 5,
            html:
              p(
                "A good safety briefing is short, specific and repeated. Cover the three hazards people will actually meet on their shift, name the person to call when something goes wrong, and finish.",
              ) +
              p(
                "Anything longer gets skimmed, and a skimmed briefing is the same as no briefing at all.",
              ),
          },
          {
            kind: "video",
            title: "Spotting hazards on your shift",
            minutes: 8,
            seconds: 476,
            transcript: [
              [0, "Most incidents on our sites come from three things."],
              [
                18,
                "Wet floors near chillers, trailing cables, and working at height without a spotter.",
              ],
              [
                95,
                "None of them are exotic. All of them are preventable in under a minute.",
              ],
              [
                210,
                "If you can fix it in under a minute, fix it. If you cannot, report it and mark it.",
              ],
            ],
          },
          {
            kind: "text",
            title: "Personal protective equipment",
            minutes: 4,
            html:
              p("Three rules, and they do not have exceptions.") +
              ul([
                "Cut-resistant gloves whenever a panel is open",
                "Safety boots on every site, including the office car park",
                "Eye protection when brazing, every time, even for one joint",
              ]) +
              p(
                "If you do not have the right kit, you do not start the job. Call your scheduler.",
              ),
          },
        ],
      },
      {
        title: "When something goes wrong",
        units: [
          {
            kind: "text",
            title: "Reporting an incident",
            minutes: 5,
            html:
              p(
                "Report anything that hurt someone, or that could have. Near misses are the cheapest data we get — they tell us where the next real incident is coming from.",
              ) +
              p(
                "Report on the day. A report written a week later is a guess about what happened.",
              ),
          },
          {
            kind: "audio",
            title: "An engineer talks through a near miss",
            minutes: 7,
            seconds: 412,
          },
          {
            kind: "assignment",
            title: "Write up a near miss",
            minutes: 10,
            dueInDays: 4,
            instructions:
              "Describe a near miss you have seen or heard about, in the format we use on site: what happened, what could have happened, and the one change that would have stopped it. Three short paragraphs is plenty. Your trainer reads every one of these, and will send it back if the prevention step is vague.",
          },
          {
            kind: "quiz",
            title: "Safety assessment",
            minutes: 10,
            passMark: 80,
            attempts: 3,
            timeLimitSeconds: 600,
            questions: [
              {
                t: "single",
                prompt:
                  "You find a trailing cable across a walkway and you can move it in thirty seconds. What do you do?",
                options: [
                  "Report it and carry on with your job",
                  "Move it, then carry on",
                  "Mark it with a cone and leave it for the site team",
                  "Take a photo for the incident log",
                ],
                correct: 1,
                explain:
                  "Under a minute to fix means fix it. Reporting a hazard you could have removed leaves it there.",
              },
              {
                t: "multiple",
                prompt: "When is eye protection required?",
                options: [
                  "Brazing a single joint",
                  "Walking across the site car park",
                  "Any brazing work",
                  "Opening a chiller panel",
                ],
                correct: [0, 2],
                explain:
                  "Every braze, including one joint. Gloves cover the open panel; boots cover the car park.",
              },
              {
                t: "tf",
                prompt: "Near misses only need reporting if someone was actually hurt.",
                correct: false,
                explain:
                  "The opposite: near misses are the cheapest warning we get, and they are worth reporting precisely because nobody was hurt.",
              },
              {
                t: "order",
                prompt: "Put these in the order you should do them after an incident.",
                items: [
                  "Make the area safe",
                  "Check whether anyone is hurt",
                  "Tell your scheduler",
                  "Write the report the same day",
                ],
                explain:
                  "People first, then the area, then the people who need to know, then the record.",
              },
              {
                t: "fill",
                prompt: "A report written a week later is a ______ about what happened.",
                accepted: ["guess"],
                explain:
                  "Which is why we ask for it on the day, while you still remember the detail.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Data Privacy Basics",
    slug: "data-privacy-basics",
    category: "Compliance",
    stage: "First 30 Days",
    level: "Beginner",
    summary:
      "What counts as personal data, what you can do with it, and who to tell when it goes wrong.",
    description: p(
      "Required annually. Thirty minutes, with a short assessment at the end.",
    ),
    visibility: "ASSIGNED_ONLY",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: 21,
    requiresPassingQuizzes: true,
    sections: [
      {
        title: "What counts",
        units: [
          {
            kind: "text",
            title: "Personal data is broader than you think",
            minutes: 6,
            html:
              p(
                "Personal data is anything that identifies a living person, directly or in combination with something else. A name obviously counts. So does a service history tied to a site contact, a photo of an engineer on a job, and an email address made of someone's initials.",
              ) +
              p(
                "The test is not whether the data feels sensitive. It is whether it points at a person.",
              ),
          },
          {
            kind: "text",
            title: "Only what you need",
            minutes: 5,
            html:
              p(
                "Collect the minimum that does the job, keep it only as long as it is useful, and do not copy it somewhere it will be forgotten.",
              ) +
              p(
                "The most common real breach at a company our size is not a hacker. It is a spreadsheet emailed to a personal address so someone could work on it at home.",
              ),
          },
          {
            kind: "embed",
            title: "The regulator's one-page summary",
            minutes: 4,
          },
        ],
      },
      {
        title: "When it goes wrong",
        units: [
          {
            kind: "text",
            title: "Reporting a breach",
            minutes: 5,
            html:
              p(
                "Tell the data protection lead within twenty-four hours of noticing. Not once you have worked out how bad it is — as soon as you notice.",
              ) +
              p(
                "You will not be in trouble for reporting something that turns out to be nothing. You will be in trouble for sitting on something that turns out to be serious.",
              ),
          },
          {
            kind: "quiz",
            title: "Privacy assessment",
            minutes: 8,
            passMark: 80,
            attempts: 3,
            timeLimitSeconds: 480,
            questions: [
              {
                t: "multiple",
                prompt: "Which of these are personal data?",
                options: [
                  "A photo of an engineer working on a site",
                  "A site's postcode with no contact name",
                  "An email address made of someone's initials",
                  "A service history tied to a named site contact",
                ],
                correct: [0, 2, 3],
                explain:
                  "A bare postcode does not point at a person on its own. The other three do, directly or in combination.",
              },
              {
                t: "single",
                prompt:
                  "You notice a colleague emailed a customer list to their personal address. When do you report it?",
                options: [
                  "Once you have confirmed it was actually misused",
                  "Within twenty-four hours of noticing",
                  "At the next monthly compliance meeting",
                  "Only if the customer complains",
                ],
                correct: 1,
                explain:
                  "As soon as you notice. Working out how bad it is comes after reporting, not before.",
              },
              {
                t: "tf",
                prompt:
                  "The most common real breach at a company this size is an external attacker.",
                correct: false,
                explain:
                  "It is ordinary convenience — data moved somewhere it should not be so someone could get work done.",
              },
              {
                t: "match",
                prompt: "Match each principle to what it means in practice.",
                pairs: [
                  ["Minimisation", "Collect only what does the job"],
                  ["Retention", "Keep it only as long as it is useful"],
                  ["Accuracy", "Correct it when you learn it is wrong"],
                ],
                explain:
                  "These three cover almost every day-to-day decision you will actually face.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Handling Difficult Conversations",
    slug: "handling-difficult-conversations",
    category: "Customer Service",
    stage: "4–6 Months",
    level: "Intermediate",
    summary:
      "How to open a hard conversation, stay in it, and finish with something agreed.",
    description: p(
      "For anyone who deals with unhappy customers or has to raise something awkward with a colleague.",
    ),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "Before you start",
        units: [
          {
            kind: "text",
            title: "Decide what good looks like",
            minutes: 6,
            html:
              p(
                "Before you start a difficult conversation, decide what a good outcome looks like for both people, and write it down in one sentence. If you cannot write that sentence, the conversation is not ready yet — ten more minutes of thinking now will save you an hour of repair work later.",
              ) +
              p(
                "A good outcome is almost never 'they admit I was right'. It is usually 'we both know what happens next'.",
              ),
          },
          {
            kind: "video",
            title: "Opening without a fight",
            minutes: 9,
            seconds: 531,
            transcript: [
              [0, "The first thirty seconds decide how the rest of it goes."],
              [30, "Name the thing plainly, say why it matters, then stop talking."],
              [
                88,
                "Most people fill the silence with the thing you actually needed to hear.",
              ],
              [180, "What you must not do is soften it until the point disappears."],
            ],
          },
        ],
      },
      {
        title: "In the room",
        units: [
          {
            kind: "text",
            title: "When it gets heated",
            minutes: 6,
            html:
              p(
                "If someone raises their voice, lower yours. Slow down. Repeat back what you heard before you answer it — not as a technique, but because you are probably about to answer the wrong thing.",
              ) +
              p(
                "You are allowed to pause a conversation. 'I want to give this a proper answer, can we pick it up at four' is a legitimate move, not a retreat.",
              ),
          },
          {
            kind: "assignment",
            title: "Write your opening",
            minutes: 15,
            instructions:
              "Think of a conversation you have been putting off. Write the one-sentence outcome, then the first three sentences you would actually say out loud. Keep it under 150 words. Your manager will read it and reply — nobody else sees it.",
          },
          {
            kind: "quiz",
            title: "Check your approach",
            minutes: 4,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "What does a good outcome for a difficult conversation usually look like?",
                options: [
                  "They admit you were right",
                  "You both know what happens next",
                  "Nobody raises their voice",
                  "It finishes inside ten minutes",
                ],
                correct: 1,
                explain:
                  "Agreement on what happens next is something you can both act on. Being right is not.",
              },
              {
                t: "tf",
                prompt:
                  "If someone raises their voice, matching their energy shows you are taking it seriously.",
                correct: false,
                explain:
                  "Lower yours and slow down. Matching it turns a conversation into an argument.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Leading Your First Team",
    slug: "leading-your-first-team",
    category: "Leadership",
    level: "Advanced",
    summary: "The shift from doing the work to being responsible for it.",
    description: p(
      "For new and about-to-be managers. Take it before your first direct report starts.",
    ),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "The shift",
        units: [
          {
            kind: "text",
            title: "Your job changed",
            minutes: 6,
            html:
              p(
                "You were promoted because you were good at the work. The job you have now is not that work. It is making sure the work happens, which mostly means removing things that are in the way and being clear about what good looks like.",
              ) +
              p(
                "The hardest part for most new managers is letting someone do a job at seventy per cent of the quality you would have managed, and not taking it back.",
              ),
          },
          {
            kind: "video",
            title: "Running a one to one that is worth having",
            minutes: 10,
            seconds: 604,
            transcript: [
              [
                0,
                "A one to one is not a status update. You can get status from the board.",
              ],
              [35, "Thirty minutes, every two weeks, and they own the agenda."],
              [
                120,
                "Your job is to listen, unblock, and be honest earlier than is comfortable.",
              ],
            ],
          },
        ],
      },
      {
        title: "Practicalities",
        units: [
          {
            kind: "text",
            title: "Delegating without dumping",
            minutes: 6,
            html:
              p(
                "Say what the outcome is, what the constraints are, and when you want to see it. Then leave it alone until then.",
              ) +
              p(
                "Checking in every day is not support. It tells the person you do not think they can do it, which usually becomes true.",
              ),
          },
          {
            kind: "quiz",
            title: "Check your thinking",
            minutes: 6,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "A report delivers something at roughly seventy per cent of the quality you would have produced. What is usually the right move?",
                options: [
                  "Redo it yourself so the standard holds",
                  "Accept it and give specific feedback for next time",
                  "Ask someone more senior to redo it",
                  "Say nothing; they will work it out",
                ],
                correct: 1,
                explain:
                  "Taking it back teaches them nothing and teaches you to keep doing their job. Saying nothing is just as bad.",
              },
              {
                t: "tf",
                prompt: "A one to one is a good place to get a status update.",
                correct: false,
                explain:
                  "Status is available elsewhere. Spending the half hour on it wastes the only slot that is theirs.",
              },
              {
                t: "free",
                prompt:
                  "Describe one thing you currently do that your team could do instead, and what would have to be true for you to hand it over.",
                sample:
                  "I approve every quote under £500. I could hand that over if the team had a written limit and I reviewed a sample monthly instead of every one.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Spreadsheets for Everyday Work",
    slug: "spreadsheets-for-everyday-work",
    category: "Software Skills",
    level: "Beginner",
    summary: "The dozen things that cover almost everything most people need.",
    description: p(
      "No prior experience assumed. Practical, and you can stop after any lesson.",
    ),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: false,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "Getting around",
        units: [
          {
            kind: "video",
            title: "Rows, columns and the bits that matter",
            minutes: 7,
            seconds: 412,
            transcript: [
              [0, "Almost everything you will do lives in four features."],
              [25, "Filters, sorting, a handful of formulas, and pivot tables."],
              [90, "Everything else is decoration until you need it."],
            ],
          },
          {
            kind: "text",
            title: "Five formulas that cover most jobs",
            minutes: 8,
            html:
              h2("Learn these in this order") +
              ul([
                "SUM — add a range",
                "COUNTIF — count things matching a condition",
                "XLOOKUP — pull a value from another table",
                "IF — branch on a condition",
                "TEXTJOIN — stitch columns into a sentence",
              ]) +
              p(
                "If you learn only the first three you will already be faster than most people in the building.",
              ),
          },
        ],
      },
      {
        title: "Not making a mess",
        units: [
          {
            kind: "text",
            title: "Sheets other people can read",
            minutes: 5,
            html:
              p(
                "One header row, no merged cells, no blank rows in the middle of data, and dates stored as dates. That is most of it.",
              ) +
              p(
                "If you find yourself colouring cells to mean something, add a column instead. Colour cannot be filtered or counted, and it is invisible to anyone who cannot see it.",
              ),
          },
          {
            kind: "quiz",
            title: "Quick check",
            minutes: 4,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "You want to count how many service visits were in the north region. Which formula?",
                options: ["SUM", "COUNTIF", "XLOOKUP", "TEXTJOIN"],
                correct: 1,
                explain:
                  "COUNTIF counts rows matching a condition. SUM adds values rather than counting rows.",
              },
              {
                t: "tf",
                prompt:
                  "Colouring cells is a good way to record a status other people can filter on.",
                correct: false,
                explain:
                  "Colour cannot be filtered or counted, and it is invisible to anyone who cannot distinguish it. Use a column.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Fire Safety and Evacuation",
    slug: "fire-safety-and-evacuation",
    category: "Safety",
    summary: "Alarms, routes, roll call, and what your role actually is.",
    description: p("Annual. Fifteen minutes."),
    visibility: "ASSIGNED_ONLY",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: 14,
    requiresPassingQuizzes: true,
    sections: [
      {
        title: "If the alarm sounds",
        units: [
          {
            kind: "text",
            title: "Leave, do not investigate",
            minutes: 4,
            html:
              p(
                "When the alarm sounds you leave by the nearest route and go to your assembly point. You do not go back for a laptop, and you do not go and look.",
              ) +
              p(
                "The only people who investigate are the fire marshals, and they are trained to.",
              ),
          },
          {
            kind: "pdf",
            title: "Site evacuation maps",
            minutes: 5,
            pages: 3,
            downloadable: true,
          },
          {
            kind: "text",
            title: "Your assembly point",
            minutes: 3,
            html:
              p(
                "Every site has a named assembly point and a named person doing roll call. Find out which is yours on your first visit, not during an alarm.",
              ) +
              p(
                "If you are with a visitor, they are your responsibility until roll call is done.",
              ),
          },
        ],
      },
      {
        title: "Roll call and re-entry",
        units: [
          {
            kind: "text",
            title: "Waiting for the all clear",
            minutes: 3,
            html: p(
              "Nobody goes back inside until the fire marshal gives the all clear, including for car keys and coats.",
            ),
          },
          {
            kind: "quiz",
            title: "Fire safety check",
            minutes: 5,
            passMark: 80,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "The alarm sounds and your laptop is on your desk. What do you do?",
                options: [
                  "Grab it on your way past",
                  "Leave by the nearest route without it",
                  "Wait to see if it is a drill",
                  "Find a fire marshal first",
                ],
                correct: 1,
                explain:
                  "Nothing on your desk is worth the thirty seconds. Leave by the nearest route.",
              },
              {
                t: "tf",
                prompt:
                  "You should check where the smoke is coming from before evacuating.",
                correct: false,
                explain: "Only fire marshals investigate, and they are trained for it.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Anti-Bribery and Corruption",
    slug: "anti-bribery-and-corruption",
    category: "Compliance",
    summary: "Gifts, hospitality and the line you cannot cross.",
    description: p("Required for anyone who deals with suppliers or customers."),
    visibility: "ASSIGNED_ONLY",
    status: "PUBLISHED",
    hasCertificate: true,
    dueInDays: 30,
    requiresPassingQuizzes: true,
    sections: [
      {
        title: "Where the line is",
        units: [
          {
            kind: "text",
            title: "Gifts and hospitality",
            minutes: 6,
            html:
              p(
                "A working lunch is fine. A weekend away is not. The awkward middle is where the policy actually matters, so the rule is simple: anything over £50, or anything at all during a live tender, gets declared.",
              ) +
              p(
                "Declaring something is not an admission. It is the thing that makes it fine.",
              ),
          },
          {
            kind: "text",
            title: "Facilitation payments",
            minutes: 4,
            html:
              p(
                "A payment to make someone do their job faster is a bribe, however small and however normal it seems locally. There is no threshold below which it is fine.",
              ) +
              p(
                "If you are ever asked for one, say no and tell your manager the same day.",
              ),
          },
        ],
      },
      {
        title: "In practice",
        units: [
          {
            kind: "text",
            title: "Declaring something",
            minutes: 3,
            html: p(
              "Declarations go in the register within five working days. It takes about a minute, and it is the thing that protects you.",
            ),
          },
          {
            kind: "quiz",
            title: "Where would you draw it?",
            minutes: 6,
            passMark: 80,
            attempts: 3,
            timeLimitSeconds: null,
            questions: [
              {
                t: "multiple",
                prompt: "Which of these must be declared?",
                options: [
                  "A £15 sandwich lunch with a supplier",
                  "A £70 bottle of wine at Christmas",
                  "A £20 coffee voucher during a live tender",
                  "A conference ticket worth £300",
                ],
                correct: [1, 2, 3],
                explain:
                  "Over £50, or anything at all during a live tender. The sandwich lunch is neither.",
              },
              {
                t: "tf",
                prompt: "Declaring a gift suggests you did something wrong.",
                correct: false,
                explain: "Declaring is what makes it fine. Not declaring is the problem.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Serving Customers on the Phone",
    slug: "serving-customers-on-the-phone",
    category: "Customer Service",
    stage: "First 60 Days",
    level: "Beginner",
    summary: "Opening, holding, escalating, and closing a call people do not dread.",
    description: p("For the service desk and anyone covering it."),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: false,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "The call",
        units: [
          {
            kind: "text",
            title: "The first fifteen seconds",
            minutes: 5,
            html:
              p(
                "Say who you are, say the company, and ask an open question. Then let them talk until they stop, even if you worked out the problem in the first sentence.",
              ) +
              p(
                "Interrupting to be efficient costs you the detail that turns out to matter, and it costs you the rest of the call.",
              ),
          },
          {
            kind: "audio",
            title: "Two calls, one good and one bad",
            minutes: 9,
            seconds: 523,
          },
          {
            kind: "text",
            title: "Putting someone on hold",
            minutes: 4,
            html:
              p(
                "Ask before you do it, say roughly how long, and come back inside that time even if you have nothing yet.",
              ) +
              p(
                "Coming back at ninety seconds with 'still looking' beats silence at three minutes, every time.",
              ),
          },
        ],
      },
      {
        title: "Escalating and closing",
        units: [
          {
            kind: "text",
            title: "When to escalate",
            minutes: 4,
            html:
              p(
                "Escalate when you cannot fix it inside the call and the customer needs a date, or when they ask for a manager. Do not escalate to avoid an awkward conversation.",
              ) +
              p(
                "Tell them who you are passing it to and when they will hear back. Then make sure that happens.",
              ),
          },
          {
            kind: "quiz",
            title: "Call handling check",
            minutes: 4,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt:
                  "You put a customer on hold saying it will be about a minute. Two minutes later you still have nothing. What do you do?",
                options: [
                  "Keep looking; interrupting wastes their time",
                  "Come back, say you are still looking, and give a new estimate",
                  "Transfer them to someone else",
                  "End the call and ring back later",
                ],
                correct: 1,
                explain:
                  "Coming back with nothing beats silence. Silence is what makes people feel dropped.",
              },
              {
                t: "tf",
                prompt:
                  "If you work out the problem in the first sentence, it saves time to interrupt and fix it.",
                correct: false,
                explain:
                  "You lose the detail that turns out to matter, and you lose the rest of the call.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Giving Feedback That Lands",
    slug: "giving-feedback-that-lands",
    category: "Leadership",
    level: "Intermediate",
    summary: "Specific, timely, and about the work.",
    description: p("Short course. Useful whether or not you manage anyone."),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: false,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "How to say it",
        units: [
          {
            kind: "text",
            title: "Name the behaviour, not the person",
            minutes: 5,
            html:
              p(
                "'The report went out with last month's figures' is feedback. 'You are careless' is a verdict, and there is nothing anyone can do with it.",
              ) +
              p(
                "Say what happened, what it caused, and what you want instead. Three sentences is usually enough.",
              ),
          },
          {
            kind: "text",
            title: "Say it within the week",
            minutes: 4,
            html: p(
              "Feedback saved up for a review is feedback the person could not act on. If it was worth saying in March, it was worth saying in March.",
            ),
          },
        ],
      },
      {
        title: "Receiving it too",
        units: [
          {
            kind: "text",
            title: "How to take feedback",
            minutes: 4,
            html: p(
              "Ask one clarifying question, thank them, and go away and think about it. Arguing in the moment teaches people not to bother next time.",
            ),
          },
          {
            kind: "quiz",
            title: "Feedback check",
            minutes: 3,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt: "Which of these is feedback rather than a verdict?",
                options: [
                  "You are careless",
                  "The report went out with last month's figures",
                  "You need to care more about quality",
                  "That was not good enough",
                ],
                correct: 1,
                explain:
                  "It names what happened. The others name the person, and nobody can act on that.",
              },
              {
                t: "tf",
                prompt: "Saving feedback for a formal review makes it easier to hear.",
                correct: false,
                explain: "It makes it impossible to act on. Say it within the week.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Writing Clear Internal Emails",
    slug: "writing-clear-internal-emails",
    category: "Software Skills",
    summary: "Shorter, clearer, and with the ask in the first line.",
    description: p("Twenty minutes. Applies to chat messages too."),
    visibility: "CATALOG",
    status: "PUBLISHED",
    hasCertificate: false,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "Structure",
        units: [
          {
            kind: "text",
            title: "Put the ask first",
            minutes: 5,
            html:
              p(
                "Start with what you need and by when. Context goes underneath, for the people who need it.",
              ) +
              p(
                "Most internal email is read on a phone between two other things. If the ask is in paragraph four, it did not happen.",
              ),
          },
          {
            kind: "text",
            title: "Subject lines that survive a full inbox",
            minutes: 4,
            html:
              p(
                "Say the thing and the deadline. 'Quote approval needed by Thursday' beats 'Quick question'.",
              ) +
              p(
                "If the subject line could apply to fifty other emails, it will be treated like fifty other emails.",
              ),
          },
        ],
      },
      {
        title: "Who to send it to",
        units: [
          {
            kind: "text",
            title: "To, cc, and reply all",
            minutes: 4,
            html:
              p(
                "People in To are being asked to do something. People in cc are being told. If you cannot say which someone is, they probably do not need the email.",
              ) +
              p(
                "Reply all is for information everyone in the thread needs. It is almost never for thanks.",
              ),
          },
          {
            kind: "quiz",
            title: "Email check",
            minutes: 3,
            passMark: 70,
            attempts: null,
            timeLimitSeconds: null,
            questions: [
              {
                t: "single",
                prompt: "Which subject line is most likely to get acted on?",
                options: [
                  "Quick question",
                  "Following up",
                  "Quote approval needed by Thursday",
                  "Important",
                ],
                correct: 2,
                explain:
                  "It says the thing and the deadline. The other three could be any of a hundred emails.",
              },
              {
                t: "tf",
                prompt: "Someone in cc is being asked to do something.",
                correct: false,
                explain: "To is being asked. cc is being told.",
              },
            ],
          },
        ],
      },
    ],
  },

  {
    title: "Your First 30 Days at Northwind",
    slug: "your-first-30-days-at-northwind",
    category: "Onboarding",
    stage: "First 30 Days",
    level: "Beginner",
    summary: "A draft follow-on to onboarding, covering weeks two to four.",
    description: p("Still being written. Not yet assigned to anyone."),
    visibility: "ASSIGNED_ONLY",
    status: "DRAFT",
    hasCertificate: false,
    dueInDays: null,
    requiresPassingQuizzes: false,
    sections: [
      {
        title: "Weeks two to four",
        units: [
          {
            kind: "text",
            title: "Your first site visit",
            minutes: 6,
            html: p(
              "You will shadow an engineer for a full day in week two. Wear boots, bring a notebook, and do not touch anything without being asked to.",
            ),
          },
        ],
      },
    ],
  },
] as const;

export const SEED_PATHS = [
  {
    title: "First 30 Days",
    slug: "first-30-days",
    description: "Everything a new starter needs, in the order to take it.",
    courseSlugs: [
      "new-hire-onboarding",
      "workplace-safety-essentials",
      "data-privacy-basics",
    ],
    enforceOrder: true,
    hasCertificate: true,
  },
  {
    title: "Customer Service Pro",
    slug: "customer-service-pro",
    description: "Take the service desk from competent to genuinely good.",
    courseSlugs: [
      "serving-customers-on-the-phone",
      "handling-difficult-conversations",
      "writing-clear-internal-emails",
    ],
    enforceOrder: false,
    hasCertificate: true,
  },
  {
    title: "New Manager Track",
    slug: "new-manager-track",
    description: "For anyone about to get their first direct report.",
    courseSlugs: [
      "leading-your-first-team",
      "giving-feedback-that-lands",
      "handling-difficult-conversations",
    ],
    enforceOrder: false,
    hasCertificate: true,
  },
] as const;

export const SEED_GROUPS = [
  { name: "Operations", description: "Scheduling and field engineering." },
  { name: "Customer Service", description: "Service desk and account care." },
  { name: "Sales", description: "New contracts and renewals." },
  { name: "Leadership", description: "Regional and functional managers." },
  { name: "New Hires", description: "Everyone in their first ninety days." },
] as const;

export const SEED_BADGES = [
  {
    name: "Fast starter",
    description: "Finished your first course inside a week.",
    iconKey: "rocket" as const,
    criteria: "Finish a course within 7 days of being enrolled",
  },
  {
    name: "Perfect score",
    description: "Answered every question correctly.",
    iconKey: "medal" as const,
    criteria: "Score 100% on any quiz",
  },
  {
    name: "Six week streak",
    description: "Six weeks of learning in a row.",
    iconKey: "fire" as const,
    criteria: "Hit your weekly goal six weeks running",
  },
  {
    name: "Fully compliant",
    description: "Every required course, done and in date.",
    iconKey: "certificate" as const,
    criteria: "Hold a valid certificate for every compliance course",
  },
  {
    name: "On target",
    description: "Hit your weekly goal four times.",
    iconKey: "target" as const,
    criteria: "Hit your weekly goal 4 times",
  },
  {
    name: "Mentor",
    description: "Helped five teammates across the line.",
    iconKey: "handshake" as const,
    criteria: "Be credited by five teammates as having helped them finish",
  },
] as const;

export const SEED_LEVELS = [
  { number: 1, name: "Getting started", pointsRequired: 0 },
  { number: 2, name: "Finding your feet", pointsRequired: 250 },
  { number: 3, name: "Competent", pointsRequired: 600 },
  { number: 4, name: "Practitioner", pointsRequired: 1000 },
  { number: 5, name: "Specialist", pointsRequired: 1750 },
  { number: 6, name: "Advanced", pointsRequired: 2750 },
  { number: 7, name: "Expert", pointsRequired: 4500 },
  { number: 8, name: "Mentor", pointsRequired: 7000 },
] as const;
