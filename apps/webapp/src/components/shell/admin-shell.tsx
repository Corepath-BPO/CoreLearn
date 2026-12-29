"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { List, MagnifyingGlass, SidebarSimple, X } from "@phosphor-icons/react/dist/ssr";
import type { Session } from "@corelearn/contracts";
import { useSession } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { KbdHint } from "@corelearn/ui/components/kbd-hint";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { TenantWordmark } from "@/components/tenant-logo";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { AppCommandMenu } from "@/components/shell/app-command-menu";
import { AvatarMenu } from "@/components/shell/avatar-menu";
import { NotificationsPopover } from "@/components/shell/notifications-popover";
import { RoleSwitcher } from "@/components/shell/role-switcher";
import { ShellError } from "@/components/shell/shell-error";
import { useArea, type Area } from "@/lib/area";
import {
  ADMIN_NAV,
  TEACH_NAV,
  canAccessAdmin,
  editedCourseId,
  isActive,
  viewsFor,
  visibleAdminNav,
} from "@/lib/navigation";
import { useStoredFlag } from "@/lib/use-stored-flag";

const COLLAPSE_KEY = "corelearn.admin.sidebar.collapsed";
const SIDEBAR_ID = "app-sidebar";

function SidebarNav({
  session,
  collapsed,
  onNavigate,
}: {
  session: Session;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const area = useArea();
  const groups = visibleAdminNav(
    session.permissions,
    area === "teach" ? TEACH_NAV : ADMIN_NAV,
    session.tenant.features,
  );

  return (
    <nav
      aria-label={area === "teach" ? "Teaching" : "Admin"}
      className="flex-1 overflow-y-auto px-3 py-4"
    >
      {groups.map((group) => (
        <div key={group.label} className="pb-5 last:pb-0">
          {!collapsed ? (
            <p className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
          ) : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(item, pathname);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex h-9 items-center gap-2.5 rounded-control px-2 text-sm font-medium transition-colors duration-150",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-primary-soft text-primary-soft-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon size={18} weight={active ? "fill" : ICON_WEIGHT} aria-hidden />
                    {collapsed ? (
                      <span className="sr-only">{item.label}</span>
                    ) : (
                      item.label
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The instructor area's page for an administration address, if it has one. */
const TEACH_SECTIONS = [
  "/courses",
  "/paths",
  "/enrollments",
  "/grading",
  "/reports",
  "/preferences",
];

function teachingEquivalent(pathname: string, search: string): string {
  const rest = pathname.replace(/^\/admin/, "");
  const kept = TEACH_SECTIONS.some(
    (section) => rest === section || rest.startsWith(`${section}/`),
  );
  return kept ? `/teach${rest}${search}` : "/teach";
}

/**
 * The shell of both working areas: administration, and the instructor's.
 *
 * Denser than the learner side by design: a collapsible sidebar rather than a
 * top bar, because admins move between ten destinations rather than four. The
 * collapsed state persists, since it is a workspace preference rather than a
 * per-page decision. Which area it is comes from the layout, through
 * AreaProvider; the instructor area has its own, shorter sidebar.
 *
 * The course editor has the whole window: the sidebar is out of the way there
 * until Menu, in the top bar, is pressed. DECISIONS 314.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const area: Area = useArea();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useStoredFlag(COLLAPSE_KEY);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  /*
   * The course whose editor has had the menu opened in it. Never stored, and
   * never the stored flag above: the editor hiding the sidebar is not the
   * person choosing to. Forgotten as soon as the address is not that course,
   * so the next one opened, or this one opened again, has the whole window.
   * Taken from the address, which the server knows too, so an editor link
   * never paints the sidebar first.
   */
  const courseId = editedCourseId(pathname);
  const [menuOpenIn, setMenuOpenIn] = useState<string | null>(null);
  if (menuOpenIn !== null && menuOpenIn !== courseId) setMenuOpenIn(null);
  const sidebarShown = courseId === null || menuOpenIn === courseId;

  /*
   * An instructor's work is in the instructor area, so administration's
   * addresses — an old bookmark, a link from an email — take them to the same
   * page there. DECISIONS 216.
   */
  const instructorInAdmin = area === "admin" && session.data?.user.role === "INSTRUCTOR";
  useEffect(() => {
    if (instructorInAdmin) {
      router.replace(teachingEquivalent(pathname, window.location.search) as never);
    }
  }, [instructorInAdmin, pathname, router]);

  if (session.error) {
    return <ShellError error={session.error} onRetry={() => void session.refetch()} />;
  }

  if (instructorInAdmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-busy>
        <Skeleton className="h-9 w-48" />
      </div>
    );
  }

  const allowed =
    session.data === undefined ||
    (area === "teach"
      ? viewsFor(session.data.user.role).includes("teach")
      : canAccessAdmin(session.data.permissions));

  // The nav never links here without permission, but the URL is still typeable.
  if (!allowed) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4">
        <EmptyState
          illustration={<ErrorIllustration />}
          title="That area is for admins and instructors"
          body="Your account does not have access to the admin tools. If you think it should, ask your organization's admin."
          action={
            <Button asChild>
              <Link href="/">Back to my learning</Link>
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      {/*
       * sticky rather than fixed: fixed would take the rail out of the flex
       * row, and the content column's width would have to be kept in step with
       * it by hand, through the collapse animation as well. h-dvh is what makes
       * the nav's overflow-y-auto mean anything — without a bounded height the
       * rail grows to the length of the page and leaves with it.
       */}
      <aside
        id={SIDEBAR_ID}
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-card transition-[width] duration-200 ease-out-quick",
          // Not displayed rather than narrowed to nothing, so its links are
          // out of reach of Tab and of a screen reader as well.
          sidebarShown && "md:flex md:flex-col",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-border px-3",
            collapsed && "justify-center",
          )}
        >
          <Link
            href={`/${area}` as never}
            className="flex items-center gap-2 rounded-control"
          >
            <TenantWordmark showName={!collapsed} />
          </Link>
        </div>

        {session.data ? (
          <SidebarNav session={session.data} collapsed={collapsed} />
        ) : (
          <div className="space-y-2 p-3">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <Skeleton key={row} className="h-9 w-full" />
            ))}
          </div>
        )}

        <div className="border-t border-border p-2">
          <Button
            variant="ghost"
            size="sm"
            className={cn("w-full", collapsed && "px-0")}
            onClick={() => {
              setCollapsed(!collapsed);
            }}
            aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          >
            <SidebarSimple weight={ICON_WEIGHT} />
            {!collapsed ? "Collapse" : null}
          </Button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/30"
            aria-label="Close the navigation"
            onClick={() => {
              setDrawerOpen(false);
            }}
          />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col bg-card shadow-overlay">
            <div className="flex h-16 items-center justify-between border-b border-border px-3">
              <span className="flex items-center gap-2">
                <TenantWordmark />
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setDrawerOpen(false);
                }}
                aria-label="Close the navigation"
              >
                <X />
              </Button>
            </div>
            {session.data ? (
              <SidebarNav
                session={session.data}
                collapsed={false}
                onNavigate={() => {
                  setDrawerOpen(false);
                }}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => {
                setDrawerOpen(true);
              }}
              aria-label="Open the navigation"
            >
              <List />
            </Button>

            {/* The same button opens and closes it, so focus stays where it is. */}
            {courseId !== null ? (
              <Button
                variant="outline"
                size="sm"
                className="hidden md:inline-flex"
                aria-expanded={sidebarShown}
                aria-controls={SIDEBAR_ID}
                onClick={() => {
                  setMenuOpenIn(sidebarShown ? null : courseId);
                }}
              >
                <SidebarSimple weight={sidebarShown ? "fill" : ICON_WEIGHT} />
                Menu
              </Button>
            ) : null}

            <Button
              variant="outline"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                setPaletteOpen(true);
              }}
            >
              <MagnifyingGlass weight={ICON_WEIGHT} />
              <span
                className={cn(
                  "hidden sm:inline",
                  // Beside the sidebar on a small tablet, Menu needs the room.
                  courseId !== null && sidebarShown && "md:sr-only lg:not-sr-only",
                )}
              >
                Search or jump to
              </span>
              <KbdHint keys={["Mod", "K"]} size="sm" />
            </Button>

            <div className="ml-auto flex items-center gap-2">
              {session.data ? (
                <RoleSwitcher session={session.data} current={area} />
              ) : null}
              <NotificationsPopover />
              {session.data ? (
                <AvatarMenu session={session.data} area={area} />
              ) : (
                <Skeleton className="size-9 rounded-full" />
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>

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
