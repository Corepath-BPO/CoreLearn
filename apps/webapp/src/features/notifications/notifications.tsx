"use client";

import Link from "next/link";
import {
  CalendarBlank,
  CheckCircle,
  Clock,
  Medal,
  SealCheck,
  Trophy,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@corelearn/api-client";
import type { Notification, NotificationType } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { AllCaughtUpIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { useProductName } from "@/lib/use-product-name";

const ICONS: Record<NotificationType, PhosphorIcon> = {
  COURSE_ASSIGNED: CalendarBlank,
  DUE_SOON: Clock,
  OVERDUE: Warning,
  SUBMISSION_GRADED: CheckCircle,
  CERTIFICATE_EARNED: SealCheck,
  BADGE_EARNED: Medal,
  COURSE_COMPLETED: Trophy,
};

/** Only overdue is loud. Everything else is information, not an alarm. */
const TONES: Record<NotificationType, string> = {
  COURSE_ASSIGNED: "bg-muted text-muted-foreground",
  DUE_SOON: "bg-warning-soft text-warning-foreground",
  OVERDUE: "bg-destructive text-destructive-foreground",
  SUBMISSION_GRADED: "bg-primary-soft text-primary-soft-foreground",
  CERTIFICATE_EARNED: "bg-primary-soft text-primary-soft-foreground",
  BADGE_EARNED: "bg-reward text-reward-foreground",
  COURSE_COMPLETED: "bg-primary-soft text-primary-soft-foreground",
};

function NotificationsSkeleton() {
  return (
    <div className="max-w-2xl space-y-2" aria-busy>
      {[0, 1, 2, 3, 4].map((row) => (
        <Skeleton key={row} className="h-20 w-full rounded-card" />
      ))}
    </div>
  );
}

/**
 * One notification.
 *
 * The whole row is the link, and following it marks the notification read —
 * clicking through to the thing a notification is about is the clearest
 * possible signal that you have seen it, and making someone do both is busywork.
 */
function Row({ notification }: { notification: Notification }) {
  const markRead = useMarkNotificationRead();
  const Icon = ICONS[notification.type];
  const unread = notification.readAt === null;

  return (
    <li>
      <Link
        href={notification.href as never}
        onClick={() => {
          if (unread) markRead.mutate(notification.id);
        }}
        className={cn(
          "flex items-start gap-4 rounded-card border p-4 transition-colors duration-150",
          unread ? "border-border bg-card" : "border-transparent bg-transparent",
          "hover:border-input hover:bg-card",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            unread ? TONES[notification.type] : "bg-muted text-muted-foreground",
          )}
        >
          <Icon size={20} weight={ICON_WEIGHT} />
        </span>

        <div className="min-w-0 flex-1">
          <p className={cn("text-pretty", unread ? "font-medium" : "text-foreground")}>
            {notification.title}
          </p>
          <p className="max-w-reading pt-0.5 text-sm text-pretty text-muted-foreground">
            {notification.body}
          </p>
          <p className="pt-1 text-xs text-muted-foreground">
            {formatRelativeDay(new Date(notification.createdAt))}
          </p>
        </div>

        {unread ? (
          <>
            <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />
            <span className="sr-only">Unread</span>
          </>
        ) : null}
      </Link>
    </li>
  );
}

export function Notifications() {
  const productName = useProductName();
  const notifications = useNotifications();
  const markAll = useMarkAllNotificationsRead();

  if (notifications.isPending) {
    return (
      <>
        <PageHeader
          title="Notifications"
          description={`Everything ${productName} has told you.`}
        />
        <NotificationsSkeleton />
      </>
    );
  }

  if (notifications.error) {
    return (
      <>
        <PageHeader title="Notifications" />
        <HomeError
          error={notifications.error}
          onRetry={() => void notifications.refetch()}
          title="Your notifications could not load"
        />
      </>
    );
  }

  const items = notifications.data ?? [];
  const unreadCount = items.filter((item) => item.readAt === null).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={`Everything ${productName} has told you.`}
        actions={
          unreadCount > 0 ? (
            <Button
              variant="outline"
              disabled={markAll.isPending}
              onClick={() => {
                markAll.mutate();
              }}
            >
              {markAll.isPending ? "Marking…" : `Mark ${String(unreadCount)} as read`}
            </Button>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<AllCaughtUpIllustration />}
          title="Nothing to catch up on"
          body="Assignments, due dates and anything you earn will show up here."
          action={
            <Button asChild>
              <Link href="/learning">Go to My learning</Link>
            </Button>
          }
        />
      ) : (
        <>
          <p className="pb-3 text-sm text-muted-foreground" aria-live="polite">
            {unreadCount === 0
              ? "All read."
              : unreadCount === 1
                ? "1 unread"
                : `${String(unreadCount)} unread`}
          </p>
          <ul className="max-w-2xl space-y-2">
            {items.map((notification) => (
              <Row key={notification.id} notification={notification} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
