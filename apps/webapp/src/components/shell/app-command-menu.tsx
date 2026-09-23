"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Books,
  Plus,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import type { Session } from "@corelearn/contracts";
import {
  CommandMenu,
  type CommandMenuGroup,
} from "@corelearn/ui/components/command-menu";

import {
  ADMIN_NAV,
  LEARNER_NAV,
  LEARNER_SECONDARY_NAV,
  canAccessAdmin,
  canSee,
} from "@/lib/navigation";

/**
 * The Cmd/Ctrl+K palette, in both shells.
 *
 * Navigation for everyone; admins additionally get actions. The action list is
 * filtered by the same permission list the sidebar uses, so the palette can
 * never offer a shortcut to something the nav hides.
 */
export function AppCommandMenu({
  session,
  open,
  onOpenChange,
}: {
  session: Session;
  /** Controlled so a visible Search button can open it too. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const { permissions } = session;

  const go = (href: Route) => () => {
    router.push(href);
  };

  const groups: CommandMenuGroup[] = [
    {
      heading: "Go to",
      items: [...LEARNER_NAV, ...LEARNER_SECONDARY_NAV].map((item) => ({
        id: `nav-${item.href}`,
        label: item.label,
        icon: item.icon,
        onSelect: go(item.href),
      })),
    },
  ];

  if (canAccessAdmin(permissions)) {
    const adminItems = ADMIN_NAV.flatMap((group) => group.items)
      .filter((item) => canSee(item, permissions))
      .map((item) => ({
        id: `admin-${item.href}`,
        label: `Admin: ${item.label}`,
        keywords: ["admin", item.label.toLowerCase()],
        icon: item.icon,
        onSelect: go(item.href),
      }));

    groups.push({ heading: "Admin", items: adminItems });

    const actions = [
      permissions.includes("course:create")
        ? {
            id: "action-create-course",
            label: "Create course",
            keywords: ["new", "add"],
            icon: Plus,
            onSelect: go("/admin/courses?new=1"),
          }
        : null,
      permissions.includes("enrollment:manage")
        ? {
            id: "action-enrol-group",
            label: "Enrol a group",
            keywords: ["assign", "add people", "enrollment"],
            icon: UsersThree,
            onSelect: go("/admin/enrollments?new=1"),
          }
        : null,
      permissions.includes("user:invite")
        ? {
            id: "action-invite",
            label: "Invite people",
            keywords: ["add user", "new starter"],
            icon: UserPlus,
            onSelect: go("/admin/users?invite=1"),
          }
        : null,
      permissions.includes("submission:grade")
        ? {
            id: "action-grade",
            label: "Grade submissions",
            keywords: ["marking", "queue"],
            icon: Books,
            onSelect: go("/admin/grading"),
          }
        : null,
    ].filter((item) => item !== null);

    if (actions.length > 0) groups.push({ heading: "Actions", items: actions });
  } else {
    groups.push({
      heading: "Actions",
      items: [
        {
          id: "action-browse",
          label: "Browse the catalog",
          keywords: ["find a course", "enrol"],
          icon: ArrowRight,
          onSelect: go("/catalog"),
        },
      ],
    });
  }

  return (
    <CommandMenu
      groups={groups}
      placeholder="Search or jump to…"
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange ? { onOpenChange } : {})}
    />
  );
}
