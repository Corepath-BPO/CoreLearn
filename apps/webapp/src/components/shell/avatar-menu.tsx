"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignOut, SlidersHorizontal } from "@phosphor-icons/react/dist/ssr";
import type { Session } from "@corelearn/contracts";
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

export function AvatarMenu({ session }: { session: Session }) {
  const router = useRouter();
  const logout = useLogout();
  const showAdminLink = canAccessAdmin(session.permissions);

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

        {LEARNER_SECONDARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem key={item.href} asChild>
              <Link href={item.href}>
                <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
                {item.label}
              </Link>
            </DropdownMenuItem>
          );
        })}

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
