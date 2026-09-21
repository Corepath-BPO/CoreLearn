/** The token groups rendered on the kitchen sink, in the order they matter. */
export type TokenGroup = {
  readonly title: string;
  readonly note: string;
  readonly tokens: readonly TokenSpec[];
};

export type TokenSpec = {
  /** CSS custom property name, without the leading `--`. */
  readonly name: string;
  /** Token whose colour should be used for the label drawn on the swatch. */
  readonly on?: string;
  readonly note?: string;
};

export const TOKEN_GROUPS: readonly TokenGroup[] = [
  {
    title: "Surfaces",
    note: "The base is an off-white with a faint green tint, never pure white.",
    tokens: [
      { name: "background", on: "foreground" },
      { name: "card", on: "card-foreground" },
      { name: "popover", on: "popover-foreground" },
      {
        name: "muted",
        on: "muted-foreground",
        note: "Sunken areas, table headers, skeletons",
      },
      { name: "foreground", on: "background" },
      { name: "muted-foreground", on: "background", note: "Secondary text" },
    ],
  },
  {
    title: "Lines and fields",
    note: "Most surfaces are separated by a border rather than a shadow.",
    tokens: [
      { name: "border", on: "foreground" },
      { name: "input", on: "foreground" },
      { name: "ring", on: "primary-foreground", note: "Focus rings" },
    ],
  },
  {
    title: "Brand — green means progress and go",
    note: "White text on --primary is about 2.2:1 and fails AA. Green buttons take dark text; green text takes --primary-strong.",
    tokens: [
      {
        name: "primary",
        on: "primary-foreground",
        note: "Buttons, progress fills, active states",
      },
      {
        name: "primary-strong",
        on: "card",
        note: "Links and green text on light backgrounds",
      },
      {
        name: "primary-soft",
        on: "primary-soft-foreground",
        note: "Selected rows, tinted highlights",
      },
      { name: "primary-foreground", on: "primary" },
      { name: "primary-soft-foreground", on: "primary-soft" },
    ],
  },
  {
    title: "Reward — gold means you earned something",
    note: "Points, badges, streaks and celebrations only. Fills, with dark text. Kept separate from green so rewards stay special.",
    tokens: [
      { name: "reward", on: "reward-foreground" },
      { name: "reward-foreground", on: "reward" },
    ],
  },
  {
    title: "Status",
    note: "Colour is never the only signal — every status also carries an icon or a word.",
    tokens: [
      { name: "warning-soft", on: "warning-foreground", note: "Due soon" },
      { name: "warning-foreground", on: "warning-soft" },
      {
        name: "destructive",
        on: "destructive-foreground",
        note: "Destructive actions and overdue",
      },
      { name: "info-soft", on: "info-foreground" },
      { name: "info-foreground", on: "info-soft" },
    ],
  },
  {
    title: "Charts",
    note: "Five series, starting with the brand green.",
    tokens: [
      { name: "chart-1", on: "primary-foreground" },
      { name: "chart-2", on: "card" },
      { name: "chart-3", on: "reward-foreground" },
      { name: "chart-4", on: "card" },
      { name: "chart-5", on: "card" },
    ],
  },
];

/** Type scale from the brief, in px. The scale stops at 60. */
export const TYPE_SCALE = [
  { className: "text-6xl", px: 60, sample: "Course complete" },
  { className: "text-5xl", px: 48, sample: "Nice work, Priya" },
  { className: "text-4xl", px: 36, sample: "Workplace Safety Essentials" },
  { className: "text-3xl", px: 30, sample: "My learning" },
  { className: "text-2xl", px: 24, sample: "Due this week" },
  { className: "text-xl", px: 20, sample: "Handling difficult conversations" },
  { className: "text-lg", px: 18, sample: "3 lessons to your certificate" },
  { className: "text-base", px: 16, sample: "Pick up where you left off." },
  { className: "text-sm", px: 14, sample: "12 min left · Due Friday" },
  { className: "text-xs", px: 12, sample: "Updated 2 days ago" },
] as const;
