"use client";

import Link from "next/link";
import {
  CaretDown,
  ChalkboardTeacher,
  Check,
  GraduationCap,
  SlidersHorizontal,
} from "@phosphor-icons/react/dist/ssr";
import type { Session } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { VIEW_HOME, VIEW_LABEL, viewsFor, type View } from "@/lib/navigation";

const VIEW_ICON: Record<View, PhosphorIcon> = {
  admin: SlidersHorizontal,
  teach: ChalkboardTeacher,
  learner: GraduationCap,
};

const VIEW_HINT: Record<View, string> = {
  admin: "People, courses and settings for everyone",
  teach: "The courses you teach, and your learners",
  learner: "Your own learning",
};

/**
 * Admin, Instructor, Learner: which view this is, and the way to the others.
 *
 * Only the views the person's role has — an instructor sees Instructor and
 * Learner, and a learner, who has one view, sees nothing at all. DECISIONS 216.
 */
export function RoleSwitcher({ session, current }: { session: Session; current: View }) {
  const views = viewsFor(session.user.role);
  if (views.length < 2) return null;

  const Icon = VIEW_ICON[current];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Switch view, now ${VIEW_LABEL[current]}`}
        >
          <Icon weight={ICON_WEIGHT} aria-hidden />
          <span className="hidden sm:inline">{VIEW_LABEL[current]}</span>
          <CaretDown weight={ICON_WEIGHT} aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Switch view
        </DropdownMenuLabel>
        {views.map((view) => {
          const ItemIcon = VIEW_ICON[view];
          const here = view === current;
          return (
            <DropdownMenuItem key={view} asChild>
              <Link
                href={VIEW_HOME[view]}
                aria-current={here ? "page" : undefined}
                className="items-start"
              >
                <ItemIcon size={16} weight={ICON_WEIGHT} aria-hidden className="mt-0.5" />
                <span className="flex-1">
                  <span className="block font-medium">{VIEW_LABEL[view]}</span>
                  <span className="block text-xs text-muted-foreground">
                    {VIEW_HINT[view]}
                  </span>
                </span>
                {here ? (
                  <Check size={16} weight="bold" aria-hidden className="mt-0.5" />
                ) : null}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
