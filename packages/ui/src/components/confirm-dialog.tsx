"use client";

import { useRef, type ReactNode } from "react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";

import { Button } from "@corelearn/ui/components/button";
import { cn } from "@corelearn/ui/lib/utils";

type ConfirmButton = {
  /** Says what the button does: "Delete section", not "OK". */
  confirmLabel: string;
  /** Shown on the button while it runs: "Deleting…". */
  pendingLabel: string;
  /** While the answer is still being worked out — say, a check is loading. */
  confirmDisabled?: boolean;
  onConfirm: () => void;
};

/**
 * No button but the one that closes: for when the answer turned out to be
 * "you can't", and the dialog is left only to say why.
 */
type NothingToConfirm = {
  confirmLabel?: never;
  pendingLabel?: never;
  confirmDisabled?: never;
  onConfirm?: never;
};

export type ConfirmDialogProps = (ConfirmButton | NothingToConfirm) & {
  open: boolean;
  /** The question: "Delete “Section 2”?" */
  title: string;
  /** What happens, and what cannot be undone. */
  body: ReactNode;
  cancelLabel?: string;
  pending?: boolean;
  /** What went wrong, shown in the dialog so it stays with the question. */
  error?: string | null;
  tone?: "destructive" | "default";
  /**
   * A third answer, between keeping things and confirming: "Throw them away"
   * beside "Save them" and "Keep editing". Shown in the destructive colour,
   * since it is only ever the answer that loses something.
   */
  alternative?: { label: string; onSelect: () => void };
  onCancel: () => void;
};

/**
 * "Are you sure?" for something that cannot be undone, in the middle of the
 * screen, where it cannot be missed.
 *
 * An alert dialog rather than a line under the page: those appeared below the
 * outline or above a table, out of sight of the button that asked, so pressing
 * Delete seemed to do nothing. Focus starts on the safe choice, Escape keeps
 * things as they are, and the dialog stays open while the action runs so an
 * error is shown beside the question that caused it.
 *
 * Closing it puts focus back on whatever asked. Radix does that for a dialog
 * with a trigger, and this one is opened from state, so it has none.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  pendingLabel,
  cancelLabel = "Keep it",
  pending = false,
  error = null,
  tone = "destructive",
  alternative,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const askedFrom = useRef<HTMLElement | null>(null);

  return (
    <AlertDialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50" />
        <AlertDialogPrimitive.Content
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            askedFrom.current = active instanceof HTMLElement ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            // Gone with the menu or the row it was in: nothing to go back to.
            if (!askedFrom.current?.isConnected) return;
            event.preventDefault();
            askedFrom.current.focus({ preventScroll: true });
          }}
          className={cn(
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-card border bg-background p-6 shadow-overlay duration-200 outline-none sm:max-w-md",
          )}
        >
          <div className="space-y-2">
            <AlertDialogPrimitive.Title className="font-display text-lg text-balance">
              {title}
            </AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description className="text-sm text-pretty text-muted-foreground">
              {body}
            </AlertDialogPrimitive.Description>
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="ghost" disabled={pending}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            {alternative ? (
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={pending}
                onClick={alternative.onSelect}
              >
                {alternative.label}
              </Button>
            ) : null}
            {/* Not AlertDialog.Action, which closes as it is pressed: this
                stays open until the work is done or has failed. */}
            {onConfirm ? (
              <Button
                variant={tone}
                disabled={pending || confirmDisabled}
                onClick={onConfirm}
              >
                {pending ? pendingLabel : confirmLabel}
              </Button>
            ) : null}
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
