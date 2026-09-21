import Link from "next/link";
import { ArrowRight, Palette, TextAa } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";

const DEV_ROUTES = [
  {
    href: "/dev/kitchen-sink",
    title: "Kitchen sink",
    description:
      "Colour, type, radius, depth, buttons and icons, read from the live theme.",
    Icon: Palette,
  },
  {
    href: "/dev/type",
    title: "Type specimen",
    description: "Bricolage Grotesque and Figtree at the sizes CoreLearn actually uses.",
    Icon: TextAa,
  },
] as const;

/**
 * Placeholder root. The learner home replaces this in M4; the shell and
 * role-aware routing arrive in M3.
 */
export default function FoundationPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-sm font-medium text-primary-strong">CoreLearn · Milestone 0</p>
      <h1 className="mt-2 font-display text-4xl">Foundation is up</h1>
      <p className="mt-4 max-w-reading text-base text-muted-foreground">
        The monorepo, design tokens, fonts and shared packages are wired. Screens start
        landing in M3. Until then, these two pages are what there is to review.
      </p>

      <ul className="mt-10 space-y-4">
        {DEV_ROUTES.map(({ href, title, description, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-start gap-4 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:bg-muted"
            >
              <Icon
                size={24}
                weight="bold"
                className="mt-0.5 text-primary-strong"
                aria-hidden
              />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {description}
                </span>
              </span>
              <ArrowRight size={20} className="mt-1 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10">
        <Button asChild>
          <Link href="/dev/kitchen-sink">
            Open the kitchen sink
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </main>
  );
}
