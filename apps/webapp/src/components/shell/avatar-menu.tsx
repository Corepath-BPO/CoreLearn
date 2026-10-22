"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Buildings,
  GearSix,
  SignOut,
  SlidersHorizontal,
} from "@phosphor-icons/react/dist/ssr";
import { hasPermission, type Session } from "@corelearn/contracts";
import { useLogout } from "@corelearn/api-client";

import { Avatar, AvatarFallback, AvatarImage } from "@corelearn/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { LEARNER_SECONDARY_NAV, canAccessAdmin } from "@/lib/navigation";

function initials(session: Session): string {
  return `${session.user.firstName[0] ?? ""}${session.user.lastName[0] ?? ""}`.toUpperCase();
}

/**
 * The person's own menu, under their initials.
 *
 * Two versions, because the two areas are for different jobs. In learning it
 * holds the learner's own pages — achievements, certificates, notes — and the
 * way into administration. In administration those are somebody else's
 * concern: it holds this person's preferences and, for whoever may change
 * them, the organisation's settings. Going the other way is the header's
 * "View as learner".
 */
export function AvatarMenu({
  session,
  area,
}: {
  session: Session;
  area: "learner" | "admin";
}) {
  const router = useRouter();
  const logout = useLogout();
  const showAdminLink = area === "learner" && canAccessAdmin(session.permissions);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="rounded-full"
          aria-label={`Account menu for ${session.user.firstName} ${session.user.lastName}`}
        >
          <Avatar className="size-9">
            {session.user.avatarUrl ? (
              <AvatarImage src={session.user.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback className="bg-primary-soft text-sm text-primary-soft-foreground">
              {initials(session)}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="text-sm font-medium">
            {session.user.firstName} {session.user.lastName}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {session.user.email}
          </p>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {area === "learner" ? (
          LEARNER_SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href}>
                  <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
                  {item.label}
                </Link>
              </DropdownMenuItem>
            );
          })
        ) : (
          <>
            <DropdownMenuItem asChild>
              <Link href="/admin/preferences">
                <GearSix size={16} weight={ICON_WEIGHT} aria-hidden />
                Your preferences
              </Link>
            </DropdownMenuItem>
            {hasPermission(session, "settings:manage") ? (
              <DropdownMenuItem asChild>
                <Link href="/admin/settings">
                  <Buildings size={16} weight={ICON_WEIGHT} aria-hidden />
                  Organisation settings
                </Link>
              </DropdownMenuItem>
            ) : null}
          </>
        )}

        {showAdminLink ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/admin">
                <SlidersHorizontal size={16} weight={ICON_WEIGHT} aria-hidden />
                Switch to admin
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={() => {
            logout.mutate(undefined, {
              onSuccess: () => {
                router.push("/login");
              },
            });
          }}
        >
          <SignOut size={16} weight={ICON_WEIGHT} aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
