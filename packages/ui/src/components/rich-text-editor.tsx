"use client";

import { Suspense, lazy } from "react";

import { cn } from "@corelearn/ui/lib/utils";
import { Skeleton } from "@corelearn/ui/components/skeleton";

export type RichTextEditorProps = {
  /** HTML string. Tiptap owns the document once mounted. */
  content: string;
  onChange?: (html: string) => void;
  placeholder?: string;
  /** Accessible name for the editing surface, e.g. "Lesson content". */
  label: string;
  editable?: boolean;
  className?: string;
  /**
   * "boxed" (the default) is a bordered card with its formatting bar always
   * showing. "bare" sits on the page with no box, and shows the formatting bar
   * only while the text is being edited: the one-page lesson editor, where a
   * box and a bar on every text block was most of what an author saw.
   */
  chrome?: "boxed" | "bare";
  /** Puts the cursor in the text as it mounts, for a block just added. */
  focusOnMount?: boolean;
};

/**
 * Tiptap, loaded on demand.
 *
 * ProseMirror and its plugins are a large dependency that only the course
 * builder needs, so the editor is split behind React.lazy: a learner reading a
 * lesson never downloads it. The fallback is shaped like the editor rather
 * than a spinner, so the layout does not jump when it arrives.
 */
const Editor = lazy(() => import("@corelearn/ui/components/rich-text-editor-impl"));

function EditorSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-card border border-border bg-card", className)}>
      <div className="flex gap-1 border-b border-border p-2">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="size-8 rounded-control" />
        ))}
      </div>
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    </div>
  );
}

export function RichTextEditor(props: RichTextEditorProps) {
  return (
    <Suspense
      fallback={
        <EditorSkeleton {...(props.className ? { className: props.className } : {})} />
      }
    >
      <Editor {...props} />
    </Suspense>
  );
}
