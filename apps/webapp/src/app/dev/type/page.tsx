import type { Metadata } from "next";

import { Section } from "@/features/dev/section";

export const metadata: Metadata = {
  title: "Type specimen",
  description: "Bricolage Grotesque and Figtree, at the sizes CoreLearn actually uses.",
};

const WEIGHTS = [
  { className: "font-normal", label: "Regular 400" },
  { className: "font-medium", label: "Medium 500" },
  { className: "font-semibold", label: "Semibold 600" },
  { className: "font-bold", label: "Bold 700" },
] as const;

export default function TypeSpecimenPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="pb-6">
        <p className="text-sm font-medium text-primary-strong">Milestone 0</p>
        <h1 className="mt-1 font-display text-4xl">Type specimen</h1>
        <p className="mt-3 max-w-reading text-base text-muted-foreground">
          The proposed pairing. An alternative pairing is added here in M1 so the two can
          be compared side by side before any screens are built on top of them.
        </p>
      </header>

      <Section
        title="Bricolage Grotesque — display"
        note="Page titles, big numbers and celebration moments. It has enough character to carry a headline without needing decoration around it."
      >
        <div className="space-y-6">
          <p className="font-display text-6xl">Course complete</p>
          <p className="font-display text-4xl">Workplace Safety Essentials</p>
          <p className="font-display text-2xl">Due this week</p>
          <div className="space-y-2 pt-2">
            {WEIGHTS.map((weight) => (
              <p key={weight.label} className="flex items-baseline gap-6">
                <span className="w-32 shrink-0 font-mono text-xs text-muted-foreground">
                  {weight.label}
                </span>
                <span className={`font-display text-2xl ${weight.className}`}>
                  Leading Your First Team
                </span>
              </p>
            ))}
          </div>
        </div>
      </Section>

      <Section
        title="Figtree — UI and body"
        note="Every control, label, table cell and paragraph. It stays legible at 12px and does not fight the display face."
      >
        <div className="space-y-6">
          <div className="space-y-2">
            {WEIGHTS.map((weight) => (
              <p key={weight.label} className="flex items-baseline gap-6">
                <span className="w-32 shrink-0 font-mono text-xs text-muted-foreground">
                  {weight.label}
                </span>
                <span className={`text-lg ${weight.className}`}>
                  Pick up where you left off — 12 min left
                </span>
              </p>
            ))}
          </div>

          <div className="rounded-card border border-border bg-card p-6">
            <p className="text-xs font-medium text-muted-foreground">Lesson body</p>
            <p className="mt-3 max-w-reading text-reading">
              A good safety briefing is short, specific and repeated. Cover the three
              hazards people will actually meet on their shift, name the person to call
              when something goes wrong, and finish. Anything longer gets skimmed, and a
              skimmed briefing is the same as no briefing at all.
            </p>
          </div>
        </div>
      </Section>

      <Section
        title="Numerals"
        note="Stats, tables and timers use tabular figures so digits do not shift as values change."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-card border border-border bg-card p-6">
            <p className="text-xs font-medium text-muted-foreground">Tabular — correct</p>
            <p className="mt-2 font-display text-4xl tabular-nums">1,184 / 11:08</p>
            <p className="font-display text-4xl tabular-nums">7,770 / 00:41</p>
          </div>
          <div className="rounded-card border border-border bg-card p-6">
            <p className="text-xs font-medium text-muted-foreground">
              Proportional — drifts
            </p>
            <p className="mt-2 font-display text-4xl">1,184 / 11:08</p>
            <p className="font-display text-4xl">7,770 / 00:41</p>
          </div>
        </div>
      </Section>
    </main>
  );
}
