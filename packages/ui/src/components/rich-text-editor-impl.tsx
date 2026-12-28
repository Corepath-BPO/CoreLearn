"use client";

import { useMemo } from "react";
import { EditorContent, Mark, useEditor, type Editor } from "@tiptap/react";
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

import { TEXT_TONES, type TextTone } from "@corelearn/contracts";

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

/**
 * Coloured text: `<span data-tone="red">`, one of a few named colours.
 *
 * A mark of our own rather than Tiptap's text-style and colour extensions,
 * which write a `style` attribute with any colour at all. The API keeps only
 * a tone it knows on a span, so this writes exactly that (DECISIONS 279).
 */
const Tone = Mark.create({
  name: "tone",
  addAttributes() {
    return {
      tone: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-tone"),
        renderHTML: (attributes) => ({ "data-tone": attributes.tone as string }),
      },
    };
  },
  parseHTML() {
    return TEXT_TONES.map((tone) => ({ tag: `span[data-tone="${tone}"]` }));
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

/** The swatch and the name read out for each tone, in the order offered. */
const TONES: readonly { tone: TextTone; label: string; swatch: string }[] = [
  { tone: "red", label: "Red text", swatch: "bg-tone-red" },
  { tone: "amber", label: "Amber text", swatch: "bg-tone-amber" },
  { tone: "green", label: "Green text", swatch: "bg-tone-green" },
  { tone: "blue", label: "Blue text", swatch: "bg-tone-blue" },
];

/** The same colour again takes it off; another one replaces it. */
function toggleTone(editor: Editor, tone: TextTone): void {
  const chain = editor.chain().focus();
  if (editor.isActive("tone", { tone })) chain.unsetMark("tone").run();
  else chain.setMark("tone", { tone }).run();
}

/** How the document itself is set, inside the editing surface. */
const PROSE_CLASS = cn(
  "max-w-reading text-reading outline-none",
  // The sizes a learner sees, so a heading is as much of one here as there.
  "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:font-display [&_h1]:text-4xl [&_h1]:font-semibold",
  "[&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-3xl [&_h2]:font-semibold",
  "[&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold",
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
  chrome = "boxed",
  focusOnMount = false,
}: RichTextEditorProps) {
  const bare = chrome === "bare";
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
    () => [StarterKit, Tone, Placeholder.configure({ placeholder })],
    [placeholder],
  );
  const editorProps = useMemo(
    () => ({
      attributes: {
        class: cn(PROSE_CLASS, bare ? "min-h-8 py-1" : "min-h-40 px-4 py-3"),
        "aria-label": label,
      },
    }),
    [label, bare],
  );

  const editor = useEditor({
    extensions,
    content,
    editable,
    autofocus: focusOnMount ? "end" : false,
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
    <div
      className={cn(
        bare ? "group/rte relative" : "rounded-card border border-border bg-card",
        className,
      )}
    >
      {editable ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-1",
            bare
              ? // Out of the way until the text is being edited, then just above it.
                "absolute -top-11 left-0 z-10 hidden rounded-control border border-border bg-card p-1 shadow-raised group-focus-within/rte:flex"
              : "border-b border-border p-2",
          )}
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

          <span className="mx-1 h-5 w-px bg-border" aria-hidden />

          {TONES.map(({ tone, label: name, swatch }) => {
            const active = editor.isActive("tone", { tone });
            return (
              <button
                key={tone}
                type="button"
                onClick={() => {
                  toggleTone(editor, tone);
                }}
                aria-label={name}
                aria-pressed={active}
                className={cn(
                  "inline-flex size-8 items-center justify-center rounded-control transition-colors duration-150",
                  active ? "bg-primary-soft" : "hover:bg-muted",
                )}
              >
                <span className={cn("size-4 rounded-full", swatch)} aria-hidden />
              </button>
            );
          })}
        </div>
      ) : null}

      <EditorContent editor={editor} />
    </div>
  );
}
