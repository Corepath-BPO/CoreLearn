import { Injectable } from "@nestjs/common";
import { NotificationSchema, type Notification } from "@corelearn/contracts";

import { notFound } from "../common/api-error.js";
import { iso, isoOrNull } from "../common/mappers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";

const NOTIFICATION_SELECT = {
  id: true,
  userId: true,
  type: true,
  title: true,
  body: true,
  href: true,
  readAt: true,
  createdAt: true,
} as const;

type NotificationRow = {
  id: string;
  userId: string;
  type: Notification["type"];
  title: string;
  body: string;
  href: string;
  readAt: Date | null;
  createdAt: Date;
};

function toNotification(row: NotificationRow): Notification {
  return NotificationSchema.parse({
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    href: row.href,
    readAt: isoOrNull(row.readAt),
    createdAt: iso(row.createdAt),
  });
}

/**
 * Somebody's own notifications.
 *
 * Like notes, these are scoped to the person asking on every method. Nothing
 * here takes a permission: a notification is addressed to one person, and
 * there is no role that makes somebody else's inbox your business.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: RequestContext,
  ) {}

  async list(): Promise<Notification[]> {
    const session = this.context.requireSession();

    const rows = await this.prisma.scoped.notification.findMany({
      where: { userId: session.userId },
      select: NOTIFICATION_SELECT,
      orderBy: { createdAt: "desc" },
      /*
       * Capped. The panel shows a scrolling list rather than a paginated one,
       * and somebody with two years of notifications does not want all of
       * them arriving at once to render fifty.
       */
      take: 50,
    });

    return rows.map(toNotification);
  }

  /** The number on the bell. */
  async unreadCount(): Promise<number> {
    const session = this.context.requireSession();

    return this.prisma.scoped.notification.count({
      where: { userId: session.userId, readAt: null },
    });
  }

  async markRead(notificationId: string): Promise<Notification> {
    const session = this.context.requireSession();

    /*
     * updateMany with the user in the filter, rather than update by id: a
     * notification belonging to somebody else matches nothing and the count
     * says so, instead of the write succeeding on a row that was not theirs.
     */
    const updated = await this.prisma.scoped.notification.updateMany({
      where: { id: notificationId, userId: session.userId, readAt: null },
      data: { readAt: new Date() },
    });

    const row = await this.prisma.scoped.notification.findFirst({
      where: { id: notificationId, userId: session.userId },
      select: NOTIFICATION_SELECT,
    });

    if (!row) throw notFound("That notification");

    // Marking an already-read one again is not an error — a second click on a
    // slow connection should not produce a failure.
    void updated;

    return toNotification(row);
  }

  async markAllRead(): Promise<void> {
    const session = this.context.requireSession();

    await this.prisma.scoped.notification.updateMany({
      where: { userId: session.userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
