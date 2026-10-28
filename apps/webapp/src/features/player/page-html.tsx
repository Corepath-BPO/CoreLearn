"use client";

import { cn } from "@corelearn/ui/lib/utils";

/** The reading styles a lesson's text has always had, for authored HTML. */
const PROSE =
  "max-w-reading text-reading [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-medium [&_h3]:text-lg [&_li]:my-1 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0";

/** Authored in the course builder and cleaned by the API, not user-submitted. */
export function Html({ html, className }: { html: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
