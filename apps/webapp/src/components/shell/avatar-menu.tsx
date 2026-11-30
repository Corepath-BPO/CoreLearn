"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Buildings, GearSix, SignOut } from "@phosphor-icons/react/dist/ssr";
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

import { hasFeature, LEARNER_SECONDARY_NAV } from "@/lib/navigation";

function initials(session: Session): string {
  return `${session.user.firstName[0] ?? ""}${session.user.lastName[0] ?? ""}`.toUpperCase();
}

/**
 * The person's own menu, under their initials.
 *
 * Two versions, because the areas are for different jobs. In learning it
 * holds the learner's own pages — achievements, certificates, notes. In
 * administration and the instructor area those are somebody else's concern:
 * it holds this person's preferences and, in administration for whoever may
 * change them, the organisation's settings. Moving between the areas is the
 * header's role switcher. DECISIONS 216.
 */
export function AvatarMenu({
  session,
  area,
}: {
  session: Session;
  area: "learner" | "admin" | "teach";
}) {
  const router = useRouter();
  const logout = useLogout();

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
          LEARNER_SECONDARY_NAV.filter((item) =>
            hasFeature(item, session.tenant.features),
          ).map((item) => {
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
              <Link href={area === "teach" ? "/teach/preferences" : "/admin/preferences"}>
                <GearSix size={16} weight={ICON_WEIGHT} aria-hidden />
                Your preferences
              </Link>
            </DropdownMenuItem>
            {area === "admin" && hasPermission(session, "settings:manage") ? (
              <DropdownMenuItem asChild>
                <Link href="/admin/settings">
                  <Buildings size={16} weight={ICON_WEIGHT} aria-hidden />
                  Organisation settings
                </Link>
              </DropdownMenuItem>
            ) : null}
          </>
        )}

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
