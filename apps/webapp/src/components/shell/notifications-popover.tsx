"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bell,
  CheckCircle,
  Certificate as CertificateIcon,
  Clock,
  Medal,
  Trophy,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import type { Notification, NotificationType } from "@corelearn/contracts";
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadNotificationCount,
} from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@corelearn/ui/components/popover";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { AllCaughtUpIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { toInternalHref } from "@/lib/navigation";

/** Total map, so a new notification type cannot ship without an icon. */
const TYPE_ICONS: Record<NotificationType, PhosphorIcon> = {
  COURSE_ASSIGNED: CertificateIcon,
  DUE_SOON: Clock,
  OVERDUE: Warning,
  SUBMISSION_GRADED: CheckCircle,
  CERTIFICATE_EARNED: CertificateIcon,
  BADGE_EARNED: Medal,
  COURSE_COMPLETED: Trophy,
};

const TYPE_TONES: Record<NotificationType, string> = {
  COURSE_ASSIGNED: "text-muted-foreground",
  DUE_SOON: "text-warning-foreground",
  OVERDUE: "text-destructive",
  SUBMISSION_GRADED: "text-primary-strong",
  CERTIFICATE_EARNED: "text-primary-strong",
  BADGE_EARNED: "text-reward-foreground",
  COURSE_COMPLETED: "text-primary-strong",
};

function NotificationRow({
  notification,
  onNavigate,
}: {
  notification: Notification;
  onNavigate: () => void;
}) {
  const Icon = TYPE_ICONS[notification.type];

  return (
    <li>
      <Link
        href={toInternalHref(notification.href, "/notifications")}
        onClick={onNavigate}
        className={cn(
          "flex gap-3 px-3 py-3 transition-colors duration-150 hover:bg-muted",
          !notification.readAt && "bg-primary-soft/40",
        )}
      >
        <Icon
          size={18}
          weight={ICON_WEIGHT}
          aria-hidden
          className={cn("mt-0.5 shrink-0", TYPE_TONES[notification.type])}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-pretty">
            {notification.title}
          </span>
          <span className="mt-0.5 block text-xs text-pretty text-muted-foreground">
            {notification.body}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {formatRelativeDay(new Date(notification.createdAt))}
          </span>
        </span>
        {!notification.readAt ? (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
            <span className="sr-only">Unread</span>
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export function NotificationsPopover() {
  const [open, setOpen] = useState(false);
  const notifications = useNotifications();
  const unread = useUnreadNotificationCount();
  const markAllRead = useMarkAllNotificationsRead();

  const count = unread.data ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            count > 0 ? `Notifications, ${String(count)} unread` : "Notifications"
          }
        >
          <Bell />
          {count > 0 ? (
            <span
              aria-hidden
              className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-semibold text-destructive-foreground tabular-nums"
            >
              {count > 9 ? "9+" : count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-88 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-medium">Notifications</p>
          {count > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                markAllRead.mutate();
              }}
              disabled={markAllRead.isPending}
            >
              Mark all read
            </Button>
          ) : null}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {notifications.isPending ? (
            <div className="space-y-3 p-3" aria-busy>
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex gap-3">
                  <Skeleton className="size-5 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.error ? (
            <div className="px-3 py-6 text-center" role="alert">
              <p className="text-sm">Could not load notifications.</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void notifications.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : notifications.data && notifications.data.length > 0 ? (
            <ul className="divide-y divide-border">
              {notifications.data.slice(0, 8).map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onNavigate={() => {
                    setOpen(false);
                  }}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              size="sm"
              illustration={<AllCaughtUpIllustration size={64} />}
              title="You are all caught up"
              body="Reminders and certificates will show up here."
            />
          )}
        </div>

        <div className="border-t border-border p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            asChild
            onClick={() => {
              setOpen(false);
            }}
          >
            <Link href="/notifications">See all notifications</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
