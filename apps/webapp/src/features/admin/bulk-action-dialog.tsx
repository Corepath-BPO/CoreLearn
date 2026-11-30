"use client";

import { useState } from "react";
import type { BulkResult } from "@corelearn/api-client";

import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";

/** "Ada", "Ada and Bo", "Ada, Bo and Cleo". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

/**
 * The question a bulk action asks, and — when some rows could not be done —
 * which, and the API's reason for each, grouped so ten courses people are on
 * read as one sentence rather than ten.
 *
 * When every row was done it simply closes: the list behind it already shows
 * the change. DECISIONS 217.
 */
export function BulkActionDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  doneVerb,
  tone = "default",
  names,
  run,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  /** "Keep it" unless said otherwise, which suits undoing something, not sending it. */
  cancelLabel?: string;
  pendingLabel: string;
  /** Past tense, for the summary: "Archived", "Deleted". */
  doneVerb: string;
  tone?: "default" | "destructive";
  /** Row names by id, to say which were left. */
  names: ReadonlyMap<string, string>;
  run: () => Promise<BulkResult>;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);

  function close() {
    setResult(null);
    setError(null);
    onClose();
  }

  if (result) {
    const byReason = new Map<string, string[]>();
    for (const refusal of result.refused) {
      const list = byReason.get(refusal.message) ?? [];
      list.push(names.get(refusal.id) ?? "One of them");
      byReason.set(refusal.message, list);
    }
    const left = [...byReason].map(
      ([reason, who]) => `${listOf(who)}: ${reason.replace(/\.$/, "")}.`,
    );
    return (
      <ConfirmDialog
        open={open}
        title={
          result.done.length === 0
            ? "None of them could be done"
            : `${doneVerb} ${String(result.done.length)} of ${String(
                result.done.length + result.refused.length,
              )}`
        }
        body={`Left as they were — ${left.join(" ")}`}
        cancelLabel="Close"
        onCancel={close}
      />
    );
  }

  return (
    <ConfirmDialog
      open={open}
      title={title}
      body={body}
      tone={tone}
      confirmLabel={confirmLabel}
      {...(cancelLabel ? { cancelLabel } : {})}
      pendingLabel={pendingLabel}
      pending={pending}
      error={error}
      onConfirm={() => {
        setPending(true);
        setError(null);
        run()
          .then((outcome) => {
            if (outcome.refused.length === 0) close();
            else setResult(outcome);
          })
          .catch((cause: unknown) => {
            setError(cause instanceof Error ? cause.message : "That did not work.");
          })
          .finally(() => {
            setPending(false);
          });
      }}
      onCancel={close}
    />
  );
}
