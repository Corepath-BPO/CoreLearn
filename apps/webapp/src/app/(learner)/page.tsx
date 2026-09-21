import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Flask, Palette, TextAa } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { PageHeader } from "@corelearn/ui/components/page-header";

export const metadata: Metadata = {
  title: "Home",
  description: "What to do next.",
};

const DEV_ROUTES = [
  {
    href: "/dev/kitchen-sink",
    title: "Kitchen sink",
    description: "Every design token and component, in every state.",
    Icon: Palette,
  },
  {
    href: "/dev/data",
    title: "Mock data layer",
    description: "Live queries through the real hooks. Drive the toolbar against them.",
    Icon: Flask,
  },
  {
    href: "/dev/type",
    title: "Type specimen",
    description: "The chosen pairing, with the alternative kept for the record.",
    Icon: TextAa,
  },
] as const;

/**
 * The learner home replaces this in M4 — the Continue card, the weekly goal,
 * due soon, in progress and recommendations. For now it is the way into the
 * development reference pages, inside the real shell.
 */
export default function HomePage() {
  return (
    <>
      <PageHeader
        title="CoreLearn"
        description="The shell, navigation and data layer are live. The learner home lands in M4."
      />

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DEV_ROUTES.map(({ href, title, description, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex h-full items-start gap-4 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:bg-muted"
            >
              <Icon
                size={24}
                weight="bold"
                aria-hidden
                className="mt-0.5 text-primary-strong"
              />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="mt-1 block text-sm text-pretty text-muted-foreground">
                  {description}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-8 rounded-card border border-border bg-card p-5">
        <p className="font-medium">Checking the shells</p>
        <p className="mt-1.5 max-w-reading text-sm text-muted-foreground">
          Switch persona in the toolbar at the bottom-left. A learner sees no route into
          the admin area; an instructor sees a shorter sidebar than an admin. The command
          palette opens with <kbd className="font-sans">Cmd</kbd>/
          <kbd className="font-sans">Ctrl</kbd> + <kbd className="font-sans">K</kbd> in
          both shells.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <Link href="/admin">
              Open the admin shell
              <ArrowRight />
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link href="/login">See the sign-in screen</Link>
          </Button>
        </div>
      </div>
    </>
  );
}
