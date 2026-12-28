import { HttpStatus } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";

import { ApiException } from "../common/api-error.js";

/**
 * Refuses a write that would link to a record the caller's organisation
 * cannot see. F-23 (COR-67).
 *
 * Ids are global, so a foreign key accepts another organisation's group,
 * course, path or person; and row-level security checks only the new row's
 * own `tenant_id`, which is the caller's. Nothing in the database stops a
 * membership row joining one organisation's person to another's group. So
 * every id somebody sends is counted first, inside the caller's transaction,
 * where row-level security hides every other organisation's rows: if fewer
 * are found than were sent, one of them is not ours.
 *
 * A 422 on the field that carried it, rather than a 404: the request named
 * something that does not exist here, which is what a stale screen sends too
 * — a group somebody else deleted a moment ago. The message is the same
 * whether the id is another organisation's or nobody's, so it confirms
 * nothing about other organisations.
 *
 * Call it before writing anything, so a refusal leaves no half-done work even
 * before the transaction rolls back.
 */
export async function assertOwn(
  tx: Prisma.TransactionClient,
  kind: "group" | "course" | "path" | "person",
  field: string,
  ids: readonly string[],
): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;

  const where = { id: { in: unique } };
  const found =
    kind === "group"
      ? await tx.group.count({ where })
      : kind === "course"
        ? await tx.course.count({ where })
        : kind === "path"
          ? await tx.learningPath.count({ where })
          : await tx.user.count({ where });

  if (found !== unique.length) {
    // VALIDATION_FAILED's usual "Check the highlighted fields." would point at
    // nothing on most of these screens, so the message says what is wrong.
    throw new ApiException(
      {
        code: "VALIDATION_FAILED",
        message: MESSAGES[kind],
        fieldErrors: { [field]: [MESSAGES[kind]] },
      },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

const MESSAGES = {
  group: "One of those groups no longer exists.",
  course: "One of those courses no longer exists.",
  path: "One of those learning paths no longer exists.",
  person: "One of those people no longer exists.",
} as const;
