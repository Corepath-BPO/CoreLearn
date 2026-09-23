"use client";

import { useMemo } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
// Placeholder moved into @tiptap/extensions in Tiptap 3; the old
// @tiptap/extension-placeholder package is published from packages-deprecated.
import { Placeholder } from "@tiptap/extensions";
import {
  ListBullets,
  ListNumbers,
  Quotes,
  TextB,
  TextHOne,
  TextHTwo,
  TextItalic,
} from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import type { RichTextEditorProps } from "@corelearn/ui/components/rich-text-editor";

type ToolbarAction = {
  readonly label: string;
  readonly icon: PhosphorIcon;
  readonly isActive: (editor: Editor) => boolean;
  readonly run: (editor: Editor) => void;
};

const ACTIONS: readonly ToolbarAction[] = [
  {
    label: "Bold",
    icon: TextB,
    isActive: (e) => e.isActive("bold"),
    run: (e) => e.chain().focus().toggleBold().run(),
  },
  {
    label: "Italic",
    icon: TextItalic,
    isActive: (e) => e.isActive("italic"),
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    label: "Heading 1",
    icon: TextHOne,
    isActive: (e) => e.isActive("heading", { level: 1 }),
    run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    label: "Heading 2",
    icon: TextHTwo,
    isActive: (e) => e.isActive("heading", { level: 2 }),
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    label: "Bulleted list",
    icon: ListBullets,
    isActive: (e) => e.isActive("bulletList"),
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    label: "Numbered list",
    icon: ListNumbers,
    isActive: (e) => e.isActive("orderedList"),
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    label: "Quote",
    icon: Quotes,
    isActive: (e) => e.isActive("blockquote"),
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
];

/** How the document itself is set, inside the editing surface. */
const PROSE_CLASS = cn(
  "min-h-40 max-w-reading px-4 py-3 text-reading outline-none",
  "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:font-display [&_h1]:text-3xl",
  "[&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-2xl",
  "[&_p]:my-3",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6",
  "[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_p.is-editor-empty:first-child::before]:pointer-events-none",
  "[&_p.is-editor-empty:first-child::before]:float-left",
  "[&_p.is-editor-empty:first-child::before]:h-0",
  "[&_p.is-editor-empty:first-child::before]:text-muted-foreground",
  "[&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]",
);

/**
 * The actual Tiptap editor. Only ever reached through the lazy wrapper in
 * rich-text-editor.tsx, so ProseMirror stays out of the initial bundle.
 */
export default function RichTextEditorImpl({
  content,
  onChange,
  placeholder = "Write the lesson. Type / for blocks.",
  label,
  editable = true,
  className,
}: RichTextEditorProps) {
  /*
   * `useEditor` compares its non-callback options by identity on every render
   * and calls `editor.setOptions` when any of them changed. A fresh extensions
   * array and a fresh `editorProps` object would therefore be rebuilt, and
   * pushed into the view, on every keystroke — the hook re-renders on each
   * transaction so the toolbar can show what is active. Memoising both leaves
   * the editor alone between renders. Callbacks are exempt from that
   * comparison and always read fresh, so `onChange` does not belong here.
   */
  const extensions = useMemo(
    () => [StarterKit, Placeholder.configure({ placeholder })],
    [placeholder],
  );
  const editorProps = useMemo(
    () => ({ attributes: { class: PROSE_CLASS, "aria-label": label } }),
    [label],
  );

  const editor = useEditor({
    extensions,
    content,
    editable,
    // Tiptap renders on the client only; rendering immediately would mismatch
    // the server HTML during hydration.
    immediatelyRender: false,
    editorProps,
    onUpdate: ({ editor: instance }) => {
      onChange?.(instance.getHTML());
    },
  });

  if (!editor) return null;

  return (
    <div className={cn("rounded-card border border-border bg-card", className)}>
      {editable ? (
        <div
          className="flex flex-wrap items-center gap-1 border-b border-border p-2"
          role="toolbar"
          aria-label={`${label} formatting`}
        >
          {ACTIONS.map((action) => {
            const Icon = action.icon;
            const active = action.isActive(editor);
            return (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  action.run(editor);
                }}
                aria-label={action.label}
                aria-pressed={active}
                className={cn(
                  "inline-flex size-8 items-center justify-center rounded-control transition-colors duration-150",
                  active
                    ? "bg-primary-soft text-primary-soft-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
              </button>
            );
          })}
        </div>
      ) : null}

      <EditorContent editor={editor} />
    </div>
  );
}
