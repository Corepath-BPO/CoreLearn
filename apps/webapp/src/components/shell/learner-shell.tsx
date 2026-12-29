"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { DotsThreeOutline, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { useGamification, useSession } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@corelearn/ui/components/sheet";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { TenantWordmark } from "@/components/tenant-logo";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { AppCommandMenu } from "@/components/shell/app-command-menu";
import { AvatarMenu } from "@/components/shell/avatar-menu";
import { RoleSwitcher } from "@/components/shell/role-switcher";
import { NotificationsPopover } from "@/components/shell/notifications-popover";
import { ShellError } from "@/components/shell/shell-error";
import {
  LEARNER_MOBILE_MORE,
  LEARNER_MOBILE_NAV,
  LEARNER_NAV,
  hasFeature,
  isActive,
} from "@/lib/navigation";

/**
 * The learner shell.
 *
 * Desktop gets a top bar; phones get a bottom tab bar instead, because the
 * learner side is designed mobile-first and a thumb reaches the bottom of the
 * screen, not the top. The tab bar carries four tabs — a fifth makes every
 * target too narrow to hit comfortably — so the rest of the main bar is
 * behind More.
 */

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-control">
      <TenantWordmark nameClassName="text-lg" />
    </Link>
  );
}

function StreakSlot() {
  const gamification = useGamification();

  if (gamification.isPending) return <Skeleton className="h-7 w-20 rounded-full" />;
  if (!gamification.data) return null;

  return (
    <Link href="/achievements" className="rounded-full">
      <StreakChip
        size="sm"
        weeks={gamification.data.streak.weeks}
        freezeAvailable={gamification.data.streak.freezeAvailable}
      />
    </Link>
  );
}

export function LearnerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const session = useSession();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // The sheet has no trigger of its own, so focus is sent back to More by hand.
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const features = session.data?.tenant.features;
  const mainNav = LEARNER_NAV.filter((item) => hasFeature(item, features));
  const moreNav = LEARNER_MOBILE_MORE.filter((item) => hasFeature(item, features));
  const moreActive = moreNav.some((item) => isActive(item, pathname));

  if (session.error) {
    return <ShellError error={session.error} onRetry={() => void session.refetch()} />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6 lg:gap-4 lg:px-8">
          <Wordmark />

          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {mainNav.map((item) => {
                const active = isActive(item, pathname);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex h-9 items-center rounded-control px-2 text-sm font-medium transition-colors duration-150 lg:px-3",
                        active
                          ? "bg-primary-soft text-primary-soft-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {/* The palette binds Cmd/Ctrl+K itself; this is the discoverable way in. */}
            <Button
              variant="outline"
              size="sm"
              className="hidden text-muted-foreground lg:inline-flex"
              onClick={() => {
                setPaletteOpen(true);
              }}
            >
              <MagnifyingGlass weight={ICON_WEIGHT} />
              Search
              <KbdHint keys={["Mod", "K"]} size="sm" />
            </Button>

            {session.data ? <StreakSlot /> : null}
            {session.data ? (
              <RoleSwitcher session={session.data} current="learner" />
            ) : null}
            <NotificationsPopover />
            {session.data ? (
              <AvatarMenu session={session.data} area="learner" />
            ) : (
              <Skeleton className="size-9 rounded-full" />
            )}
          </div>
        </div>
      </header>

      {/* Bottom padding clears the mobile tab bar. */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
        {children}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden"
      >
        <ul className="flex items-stretch">
          {LEARNER_MOBILE_NAV.map((item) => {
            const active = isActive(item, pathname);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150",
                    active ? "text-primary-strong" : "text-muted-foreground",
                  )}
                >
                  <Icon size={22} weight={active ? "fill" : ICON_WEIGHT} aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              ref={moreButtonRef}
              type="button"
              aria-haspopup="dialog"
              aria-current={moreActive ? "page" : undefined}
              onClick={() => {
                setMoreOpen(true);
              }}
              className={cn(
                "flex h-16 w-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150",
                moreActive ? "text-primary-strong" : "text-muted-foreground",
              )}
            >
              <DotsThreeOutline
                size={22}
                weight={moreActive ? "fill" : ICON_WEIGHT}
                aria-hidden
              />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="pb-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            moreButtonRef.current?.focus();
          }}
        >
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">
              The rest of the learner pages.
            </SheetDescription>
          </SheetHeader>
          <ul className="px-2">
            {moreNav.map((item) => {
              const active = isActive(item, pathname);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      setMoreOpen(false);
                    }}
                    className={cn(
                      "flex min-h-12 items-center gap-3 rounded-control px-3 font-medium hover:bg-muted",
                      active && "text-primary-strong",
                    )}
                  >
                    <Icon size={22} weight={active ? "fill" : ICON_WEIGHT} aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>

      {session.data ? (
        <AppCommandMenu
          session={session.data}
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
        />
      ) : null}
    </div>
  );
}
