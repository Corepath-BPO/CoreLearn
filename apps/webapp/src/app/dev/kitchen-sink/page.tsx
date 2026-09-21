import type { Metadata } from "next";
import {
  Certificate,
  CheckCircle,
  Clock,
  Fire,
  GraduationCap,
  PlayCircle,
  Trophy,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";

import { API_RESOURCES, queryKeys } from "@corelearn/api-client";
import { RoleSchema, UnitTypeSchema } from "@corelearn/contracts";
import { Button } from "@corelearn/ui/components/button";
import { cn } from "@corelearn/ui/lib/utils";

import { Section } from "@/features/dev/section";
import { PrimaryScale } from "@/features/dev/primary-scale";
import { Swatch } from "@/features/dev/swatch";
import { TOKEN_GROUPS, TYPE_SCALE } from "@/features/dev/tokens";
import { ShowcaseContent } from "@/features/dev/showcase-content";
import { ShowcaseControls } from "@/features/dev/showcase-controls";
import { ShowcaseData } from "@/features/dev/showcase-data";
import { ShowcaseGamification } from "@/features/dev/showcase-gamification";
import { ShowcaseProgress } from "@/features/dev/showcase-progress";

export const metadata: Metadata = {
  title: "Kitchen sink",
  description: "Every design token and primitive, in one place.",
};

const RADII = [
  {
    className: "rounded-control",
    label: "control",
    size: "6px",
    use: "Buttons, inputs, chips",
  },
  {
    className: "rounded-card",
    label: "card",
    size: "10px",
    use: "Cards, tables, panels",
  },
  {
    className: "rounded-hero",
    label: "hero",
    size: "16px",
    use: "Hero surfaces, dialogs",
  },
  {
    className: "rounded-full",
    label: "full",
    size: "full",
    use: "Pills, avatars, rings",
  },
] as const;

const BUTTON_VARIANTS = [
  "default",
  "reward",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const;

const ICON_WEIGHTS = ["regular", "bold", "fill", "duotone"] as const;

const JUMP_LINKS = [
  { href: "#colour", label: "Colour" },
  { href: "#scale", label: "Primary scale" },
  { href: "#type", label: "Type" },
  { href: "#foundations", label: "Radius and depth" },
  { href: "#progress", label: "Progress" },
  { href: "#rewards", label: "Rewards" },
  { href: "#content", label: "Content" },
  { href: "#controls", label: "Controls" },
  { href: "#data", label: "Data" },
] as const;

const SAMPLE_ICONS = [
  { Icon: GraduationCap, label: "Course" },
  { Icon: PlayCircle, label: "Resume" },
  { Icon: CheckCircle, label: "Complete" },
  { Icon: Clock, label: "Time left" },
  { Icon: Fire, label: "Streak" },
  { Icon: Trophy, label: "Badge" },
  { Icon: Certificate, label: "Certificate" },
  { Icon: UsersThree, label: "Group" },
] as const;

export default function KitchenSinkPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="pb-6">
        <p className="text-sm font-medium text-primary-strong">Milestone 1</p>
        <h1 className="mt-1 font-display text-4xl">Kitchen sink</h1>
        <p className="mt-3 max-w-reading text-base text-muted-foreground">
          Every token and every component, in every state. Token values are read off the
          document at runtime, so this page cannot drift from theme.css.
        </p>

        <nav aria-label="Sections" className="mt-6 flex flex-wrap gap-2">
          {JUMP_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium transition-colors duration-150 hover:bg-muted"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      <div id="colour" />
      {TOKEN_GROUPS.map((group) => (
        <Section key={group.title} title={group.title} note={group.note}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.tokens.map((token) => (
              <Swatch key={token.name} token={token} />
            ))}
          </div>
        </Section>
      ))}

      <div id="scale" />
      <Section
        title="Primary scale"
        note="Generated in OKLCH so the lightness steps are perceptually even. 500 and 700 round-trip exactly to the two brand greens; lightness decreases monotonically and chroma peaks at 500. The contrast test asserts all three."
      >
        <PrimaryScale />
      </Section>

      <div id="type" />
      <Section
        title="Type scale"
        note="Bricolage Grotesque for display, Figtree for UI and body. The scale stops at 60px. Larger steps are cleared from the theme, so an off-scale size generates no rule at all and shows up immediately."
      >
        <ul className="space-y-5">
          {TYPE_SCALE.map((step) => (
            <li key={step.className} className="flex items-baseline gap-6">
              <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                {step.px}px
              </span>
              <span
                className={cn(
                  step.className,
                  step.px >= 24 ? "font-display" : "font-sans",
                  "truncate",
                )}
              >
                {step.sample}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-10 rounded-card border border-border bg-card p-6">
          <p className="text-xs font-medium text-muted-foreground">
            Lesson reading style — 18px / 1.65 line height / 70ch measure
          </p>
          <p className="mt-3 max-w-reading text-reading">
            Before you start a difficult conversation, decide what a good outcome looks
            like for both people, and write it down in one sentence. If you cannot write
            that sentence, the conversation is not ready yet — ten more minutes of
            thinking now will save you an hour of repair work later.
          </p>
        </div>
      </Section>

      <Section
        title="Radius hierarchy"
        note="Radius follows hierarchy, not one value everywhere."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RADII.map((radius) => (
            <div key={radius.label} className="space-y-3">
              <div
                className={cn(
                  radius.className,
                  "flex h-24 items-center justify-center border border-border bg-primary-soft text-primary-soft-foreground",
                )}
              >
                <span className="font-mono text-xs">{radius.size}</span>
              </div>
              <div>
                <p className="text-sm font-medium">rounded-{radius.label}</p>
                <p className="text-xs text-muted-foreground">{radius.use}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Depth"
        note="Two levels only, tinted with the foreground rather than neutral grey. Tailwind's default shadow scale is removed from the theme."
      >
        <div className="grid gap-6 sm:grid-cols-3">
          <div className="rounded-card border border-border bg-card p-6">
            <p className="text-sm font-medium">Border only</p>
            <p className="mt-1 text-xs text-muted-foreground">
              The default for most surfaces
            </p>
          </div>
          <div className="rounded-card bg-card p-6 shadow-raised">
            <p className="text-sm font-medium">shadow-raised</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cards that sit above the page
            </p>
          </div>
          <div className="rounded-hero bg-card p-6 shadow-overlay">
            <p className="text-sm font-medium">shadow-overlay</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Dialogs, drawers, popovers
            </p>
          </div>
        </div>
      </Section>

      <Section
        title="Button"
        note="Default height is 44px, the minimum touch target for a primary control. The 36px size is for dense admin tables."
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            {BUTTON_VARIANTS.map((variant) => (
              <Button key={variant} variant={variant}>
                {variant === "default" ? "Continue lesson" : variant}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small — 36px</Button>
            <Button size="default">Default — 44px</Button>
            <Button size="lg">Large — 48px</Button>
            <Button size="icon" aria-label="Play lesson">
              <PlayCircle />
            </Button>
            <Button size="icon-sm" variant="outline" aria-label="Mark complete">
              <CheckCircle />
            </Button>
            <Button disabled>Disabled</Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button>
              <PlayCircle />
              Continue lesson
            </Button>
            <Button variant="reward">
              <Trophy />
              Claim certificate
            </Button>
          </div>
        </div>
      </Section>

      <Section
        title="Icons"
        note="Phosphor is the only icon family, at one standard weight. These rows exist so the weight can be picked at the M1 review."
      >
        <div className="space-y-6">
          {ICON_WEIGHTS.map((weight) => (
            <div key={weight} className="flex flex-wrap items-center gap-6">
              <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">
                {weight}
              </span>
              <div className="flex flex-wrap items-center gap-5">
                {SAMPLE_ICONS.map(({ Icon, label }) => (
                  <span key={label} className="flex items-center gap-2 text-sm">
                    <Icon size={20} weight={weight} aria-hidden />
                    <span className="text-muted-foreground">{label}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Package wiring"
        note="Proof the workspace graph resolves: these values are imported from @corelearn/contracts and @corelearn/api-client, not written on this page."
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-border bg-card p-4">
            <dt className="text-sm font-medium">Roles — contracts</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {RoleSchema.options.map((role) => (
                <span
                  key={role}
                  className="rounded-full bg-muted px-2.5 py-1 font-mono text-xs"
                >
                  {role}
                </span>
              ))}
            </dd>
          </div>

          <div className="rounded-card border border-border bg-card p-4">
            <dt className="text-sm font-medium">Unit types — contracts</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {UnitTypeSchema.options.map((unitType) => (
                <span
                  key={unitType}
                  className="rounded-full bg-muted px-2.5 py-1 font-mono text-xs"
                >
                  {unitType}
                </span>
              ))}
            </dd>
          </div>

          <div className="rounded-card border border-border bg-card p-4 sm:col-span-2">
            <dt className="text-sm font-medium">Query keys — api-client</dt>
            <dd className="mt-2 font-mono text-xs text-muted-foreground">
              {API_RESOURCES.length} resources ·{" "}
              {JSON.stringify(queryKeys.resource("courses"))}
            </dd>
          </div>
        </dl>
      </Section>

      <div id="progress" />
      <ShowcaseProgress />

      <div id="rewards" />
      <ShowcaseGamification />

      <div id="content" />
      <ShowcaseContent />

      <div id="controls" />
      <ShowcaseControls />

      <div id="data" />
      <ShowcaseData />
    </main>
  );
}
