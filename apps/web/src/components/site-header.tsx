"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { List, X } from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { NAV_LINKS, signInUrl, signUpUrl } from "@/lib/site";

/**
 * The marketing header.
 *
 * "Sign in" stays visible at every width, because the single most common
 * reason anyone arrives here already having heard of CoreLearn is to get into
 * it — burying that behind a hamburger costs more than the space it saves.
 * The rest of the nav collapses.
 *
 * The mobile panel is a disclosure rather than a modal: it pushes the page
 * down instead of trapping focus, which is the lighter pattern for four links
 * and needs no escape hatch to get out of.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-control outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => {
            setOpen(false);
          }}
        >
          <BrandMark size={28} label="CoreLearn home" />
          <span className="font-display text-lg">CoreLearn</span>
        </Link>

        <nav aria-label="Main" className="ml-6 hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const current = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "rounded-control px-3 py-2 text-sm font-medium transition-colors duration-150",
                      current
                        ? "bg-primary-soft text-primary-soft-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <a href={signInUrl}>Sign in</a>
          </Button>
          <Button size="sm" asChild className="hidden sm:inline-flex">
            <a href={signUpUrl}>Start free</a>
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close the menu" : "Open the menu"}
            onClick={() => {
              setOpen((current) => !current);
            }}
          >
            {open ? <X weight={ICON_WEIGHT} /> : <List weight={ICON_WEIGHT} />}
          </Button>
        </div>
      </div>

      {open ? (
        <nav
          id="site-menu"
          aria-label="Main"
          className="border-t border-border bg-background md:hidden"
        >
          <ul className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={pathname === link.href ? "page" : undefined}
                  className="block rounded-control px-3 py-3 font-medium transition-colors duration-150 hover:bg-muted aria-[current=page]:text-primary-strong"
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="px-3 py-3 sm:hidden">
              <Button asChild className="w-full">
                <a href={signUpUrl}>Start free</a>
              </Button>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
