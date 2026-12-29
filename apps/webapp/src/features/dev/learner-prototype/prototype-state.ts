/**
 * The made-up learner behind the L1 prototype (COR-92). Nothing here is
 * saved or sent anywhere: it is held in the browser so the owner can try the
 * To do home and the player changes before they are built.
 *
 * The names follow plan §7 L1 (`kind`, `nextAction`), so the real screens can
 * take the API's list (COR-91) without a second vocabulary.
 */

export type LearnerKind = "COURSE" | "POLICY" | "LIVE";

export const KIND_LABELS: Record<LearnerKind, string> = {
  COURSE: "Course",
  POLICY: "Policy",
  LIVE: "Live training",
};

export type TodoState = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED";

export type TodoItem = {
  id: string;
  title: string;
  category: string;
  kind: LearnerKind;
  state: TodoState;
  progressPercent: number;
  minutesRemaining: number;
  totalMinutes: number;
  /** When it is due, if an admin set a date. */
  dueAt: Date | null;
  /** When its certificate runs out, for a completed course that has one. */
  certificateExpiresAt: Date | null;
  /** Last opened, for the "in progress with no date" tail of the list. */
  lastOpenedAt: Date | null;
  /** The lesson Resume opens (Q3), once a course is started. */
  nextUnitTitle: string | null;
};

/** Monday 29 December 2026, 10:00: "today" for every date on the page. */
export const NOW = new Date(2026, 11, 29, 10, 0);

const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000);

export const FIRE_SAFETY_ID = "fire-safety";

export const INITIAL_ITEMS: readonly TodoItem[] = [
  {
    id: "manual-handling",
    title: "Manual Handling at Work",
    category: "Health and safety",
    kind: "COURSE",
    state: "IN_PROGRESS",
    progressPercent: 43,
    minutesRemaining: 32,
    totalMinutes: 55,
    dueAt: day(2),
    certificateExpiresAt: null,
    lastOpenedAt: day(-1),
    nextUnitTitle: "Lifting from the floor",
  },
  {
    id: FIRE_SAFETY_ID,
    title: "Fire Safety Essentials",
    category: "Health and safety",
    kind: "COURSE",
    state: "IN_PROGRESS",
    progressPercent: 25,
    minutesRemaining: 18,
    totalMinutes: 24,
    dueAt: day(-3),
    certificateExpiresAt: null,
    lastOpenedAt: day(-6),
    nextUnitTitle: "Leave the building",
  },
  {
    id: "data-protection",
    title: "Data Protection Basics",
    category: "Compliance",
    kind: "COURSE",
    state: "NOT_STARTED",
    progressPercent: 0,
    minutesRemaining: 40,
    totalMinutes: 40,
    dueAt: day(12),
    certificateExpiresAt: null,
    lastOpenedAt: null,
    nextUnitTitle: null,
  },
  {
    id: "forklift",
    title: "Forklift Refresher",
    category: "Warehouse",
    kind: "COURSE",
    state: "COMPLETED",
    progressPercent: 100,
    minutesRemaining: 0,
    totalMinutes: 35,
    dueAt: null,
    certificateExpiresAt: day(21),
    lastOpenedAt: day(-340),
    nextUnitTitle: null,
  },
  {
    id: "customer-calls",
    title: "Customer Conversations",
    category: "Service",
    kind: "COURSE",
    state: "IN_PROGRESS",
    progressPercent: 20,
    minutesRemaining: 48,
    totalMinutes: 60,
    dueAt: null,
    certificateExpiresAt: null,
    lastOpenedAt: day(-2),
    nextUnitTitle: "Opening the call",
  },
  {
    id: "first-aid",
    title: "First Aid Awareness",
    category: "Health and safety",
    kind: "COURSE",
    state: "COMPLETED",
    progressPercent: 100,
    minutesRemaining: 0,
    totalMinutes: 30,
    dueAt: null,
    certificateExpiresAt: day(300),
    lastOpenedAt: day(-65),
    nextUnitTitle: null,
  },
  {
    id: "hazard-signs",
    title: "Hazard Signs and Labels",
    category: "Warehouse",
    kind: "COURSE",
    state: "EXPIRED",
    progressPercent: 100,
    minutesRemaining: 0,
    totalMinutes: 20,
    dueAt: null,
    certificateExpiresAt: day(-55),
    lastOpenedAt: day(-420),
    nextUnitTitle: null,
  },
];

/** A certificate this close to running out puts its course back on To do. */
export const EXPIRY_WARNING_DAYS = 30;

const DAY_MS = 86_400_000;

export function expiresSoon(item: TodoItem, now: Date = NOW): boolean {
  if (item.state !== "COMPLETED" || item.certificateExpiresAt === null) return false;
  const left = item.certificateExpiresAt.getTime() - now.getTime();
  return left >= 0 && left <= EXPIRY_WARNING_DAYS * DAY_MS;
}

/**
 * Plan §4 screen 1: overdue, then due soonest, then renew soon, then in
 * progress with no date (most recently opened first). Completed and expired
 * courses are not on To do; a completed one comes back only while its
 * certificate is about to run out.
 */
export function todoOrder(items: readonly TodoItem[], now: Date = NOW): TodoItem[] {
  const rank = (item: TodoItem): [number, number] => {
    if (item.state === "NOT_STARTED" || item.state === "IN_PROGRESS") {
      if (item.dueAt !== null) {
        // Overdue and due share one band, earliest date first, so an overdue
        // course is always above one that is merely due.
        return [0, item.dueAt.getTime()];
      }
      return [3, -(item.lastOpenedAt?.getTime() ?? 0)];
    }
    if (expiresSoon(item, now) && item.certificateExpiresAt !== null) {
      return [2, item.certificateExpiresAt.getTime()];
    }
    return [Number.POSITIVE_INFINITY, 0];
  };
  return items
    .map((item) => ({ item, key: rank(item) }))
    .filter(({ key }) => Number.isFinite(key[0]))
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1])
    .map(({ item }) => item);
}

export type HomeTab = "TODO" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED";

export function itemsForTab(
  tab: HomeTab,
  items: readonly TodoItem[],
  now: Date = NOW,
): TodoItem[] {
  if (tab === "TODO") return todoOrder(items, now);
  return items.filter((item) => item.state === tab);
}

/** The one action a row offers, named for what happens next (plan §4, 1.2). */
export function nextActionOf(item: TodoItem, now: Date = NOW): string {
  if (expiresSoon(item, now)) return "Open course";
  switch (item.state) {
    case "NOT_STARTED":
      return "Start";
    case "IN_PROGRESS":
      return "Resume";
    case "COMPLETED":
    case "EXPIRED":
      return "Open course";
  }
}

export function markFinished(items: readonly TodoItem[], id: string): TodoItem[] {
  return items.map((item) =>
    item.id === id
      ? {
          ...item,
          state: "COMPLETED",
          progressPercent: 100,
          minutesRemaining: 0,
          lastOpenedAt: NOW,
          nextUnitTitle: null,
          certificateExpiresAt: new Date(2027, 11, 29),
        }
      : item,
  );
}

/* ---------------------------------------------------------------- player */

export type ProtoLesson = {
  id: string;
  title: string;
  minutes: number;
  /** Reading paragraphs, or null for the quiz. */
  body: readonly string[] | null;
};

export type ProtoModule = { id: string; title: string; lessons: readonly ProtoLesson[] };

export const FIRE_SAFETY_MODULES: readonly ProtoModule[] = [
  {
    id: "m1",
    title: "If the alarm sounds",
    lessons: [
      {
        id: "raise",
        title: "Raise the alarm",
        minutes: 4,
        body: [
          "If you discover a fire, break the glass on the nearest call point. Do not wait to check whether someone else has done it.",
        ],
      },
      {
        id: "leave",
        title: "Leave the building",
        minutes: 6,
        body: [
          "Walk, don't run, to the nearest exit. Leave your belongings behind and close doors as you go: a closed door holds smoke back for up to twenty minutes.",
          "Never use a lift. Lifts can stop between floors when the power is cut.",
          "Go to your assembly point and give your name to the fire marshal, so nobody goes back into the building to look for you.",
        ],
      },
    ],
  },
  {
    id: "m2",
    title: "Fire extinguishers",
    lessons: [
      {
        id: "choose",
        title: "Choosing an extinguisher",
        minutes: 6,
        body: [
          "Every extinguisher has a coloured band that tells you what it is for. Red is water, for paper, wood and fabric. Cream is foam. Black is carbon dioxide, for electrical fires.",
          "Only tackle a fire if it is small, you have been trained, and you have a clear way out behind you.",
        ],
      },
      { id: "quiz", title: "Fire safety check", minutes: 2, body: null },
    ],
  },
];

export type ProtoQuestion = {
  id: string;
  prompt: string;
  options: readonly string[];
  correct: number;
  explanation: string;
};

export const QUIZ_PASS_PERCENT = 80;
export const QUIZ_ATTEMPTS = 3;

export const QUIZ: readonly ProtoQuestion[] = [
  {
    id: "q1",
    prompt: "A small fire starts in a bin of paper. Which extinguisher do you use?",
    options: [
      "Water (red band)",
      "Carbon dioxide (black band)",
      "Either, it doesn't matter",
    ],
    correct: 0,
    explanation:
      "Water is for paper, wood and fabric. Carbon dioxide is for electrical fires.",
  },
  {
    id: "q2",
    prompt: "The alarm sounds while you are on the third floor. How do you get out?",
    options: [
      "Take the lift, it is quicker",
      "Walk down the stairs",
      "Wait at your desk",
    ],
    correct: 1,
    explanation:
      "Lifts can stop between floors when the power is cut. Always use the stairs.",
  },
];

export function scoreOf(answers: Readonly<Record<string, number>>): number {
  const right = QUIZ.filter(
    (question) => answers[question.id] === question.correct,
  ).length;
  return Math.round((right / QUIZ.length) * 100);
}
