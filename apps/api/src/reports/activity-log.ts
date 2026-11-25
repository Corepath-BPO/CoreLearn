import { type Prisma } from "@corelearn/database";

/**
 * One line in a dashboard's "Lately" feed, written inside the caller's
 * transaction so it exists only if what it describes does. DECISIONS 241.
 *
 * Nothing in the API wrote these before — only the demo seeder did — so every
 * real organisation's feed said "Nothing has happened yet today" whatever had
 * happened. The summary is a verb phrase after the actor's name, as the seed's
 * were: "completed Workplace Safety Essentials".
 *
 * Course-related events target the course, whatever they are about, because an
 * instructor's feed is "what happened on my courses" and filters on that.
 */
export async function logActivity(
  tx: Prisma.TransactionClient,
  event: {
    tenantId: string;
    actorId: string;
    action: Prisma.ActivityEventUncheckedCreateInput["action"];
    targetType: Prisma.ActivityEventUncheckedCreateInput["targetType"];
    targetId: string;
    summary: string;
  },
): Promise<void> {
  await tx.activityEvent.create({ data: event });
}

/** Several at once — an enrolment wizard run can make dozens. */
export async function logActivities(
  tx: Prisma.TransactionClient,
  events: Parameters<typeof logActivity>[1][],
): Promise<void> {
  if (events.length === 0) return;
  await tx.activityEvent.createMany({ data: events });
}
