import type { Metadata } from "next";

import { Section } from "@/features/dev/section";

export const metadata: Metadata = {
  title: "Type specimen",
  description: "The proposed pairing and one alternative, side by side.",
};

const WEIGHTS = [
  { className: "font-normal", label: "Regular 400" },
  { className: "font-medium", label: "Medium 500" },
  { className: "font-semibold", label: "Semibold 600" },
  { className: "font-bold", label: "Bold 700" },
] as const;

type Pairing = {
  readonly id: string;
  readonly name: string;
  readonly display: string;
  readonly body: string;
  /** Tailwind classes that switch the two faces for this pairing. */
  readonly displayClass: string;
  readonly bodyClass: string;
  readonly rationale: string;
  readonly against: string;
};

const PAIRINGS: readonly Pairing[] = [
  {
    id: "proposed",
    name: "Proposed",
    display: "Bricolage Grotesque",
    body: "Figtree",
    displayClass: "font-display",
    bodyClass: "font-sans",
    rationale:
      "Bricolage has enough character to carry a headline without decoration around it, and Figtree stays quiet underneath it at every size. The pair reads as a product, not a document.",
    against:
      "Bricolage is idiosyncratic. On a compliance course title it can feel more playful than the subject wants.",
  },
  {
    id: "alternative",
    name: "Alternative",
    display: "Instrument Serif",
    body: "Inter",
    displayClass: "font-[family-name:var(--font-instrument-serif)]",
    bodyClass: "font-[family-name:var(--font-inter)]",
    rationale:
      "A warm display serif against a neutral workhorse. It reads as more considered and editorial, which suits certificates and long reading.",
    against:
      "Instrument Serif has one weight, so headline hierarchy has to come from size alone. Inter is everywhere, which costs some distinctiveness.",
  },
];

export default function TypeSpecimenPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="pb-6">
        <p className="text-sm font-medium text-primary-strong">Milestone 1</p>
        <h1 className="mt-1 font-display text-4xl">Type specimen</h1>
        <p className="mt-3 max-w-reading text-base text-muted-foreground">
          Two pairings on the same content, at the sizes CoreLearn actually uses. The
          proposed pairing is what every screen is currently built on; switching is a
          two-line change in <code className="font-mono text-sm">theme.css</code> until
          screens start landing in M3.
        </p>
      </header>

      {PAIRINGS.map((pairing) => (
        <Section
          key={pairing.id}
          title={`${pairing.name} — ${pairing.display} + ${pairing.body}`}
          note={pairing.rationale}
        >
          <div className="space-y-8">
            <div className="space-y-4">
              <p className={`${pairing.displayClass} text-6xl`}>Course complete</p>
              <p className={`${pairing.displayClass} text-4xl`}>
                Workplace Safety Essentials
              </p>
              <p className={`${pairing.displayClass} text-2xl`}>Due this week</p>
            </div>

            <div className="space-y-2">
              {WEIGHTS.map((weight) => (
                <p key={weight.label} className="flex items-baseline gap-6">
                  <span className="w-32 shrink-0 font-mono text-xs text-muted-foreground">
                    {weight.label}
                  </span>
                  <span className={`${pairing.bodyClass} text-lg ${weight.className}`}>
                    Pick up where you left off — 12 min left
                  </span>
                </p>
              ))}
            </div>

            <div className="rounded-card border border-border bg-card p-6">
              <p className="text-xs font-medium text-muted-foreground">Lesson body</p>
              <p className={`${pairing.bodyClass} mt-3 max-w-reading text-reading`}>
                A good safety briefing is short, specific and repeated. Cover the three
                hazards people will actually meet on their shift, name the person to call
                when something goes wrong, and finish. Anything longer gets skimmed, and a
                skimmed briefing is the same as no briefing at all.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-card border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted-foreground">
                  Stats, tabular figures
                </p>
                <p className={`${pairing.displayClass} mt-2 text-4xl tabular-nums`}>
                  1,184 / 11:08
                </p>
                <p className={`${pairing.displayClass} text-4xl tabular-nums`}>
                  7,770 / 00:41
                </p>
              </div>
              <div className="rounded-card border border-warning-foreground/25 bg-warning-soft p-5">
                <p className="text-xs font-medium text-warning-foreground">
                  The case against
                </p>
                <p
                  className={`${pairing.bodyClass} mt-2 text-sm text-warning-foreground`}
                >
                  {pairing.against}
                </p>
              </div>
            </div>
          </div>
        </Section>
      ))}

      <Section
        title="Numerals"
        note="Stats, tables and timers use tabular figures so digits do not shift as values change. This is on by default for table cells, time and output elements."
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
