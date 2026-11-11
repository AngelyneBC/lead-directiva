"use client";

import { useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Italic, Link2, List, ListOrdered, Strikethrough, Underline } from "lucide-react";
import { cn } from "@/lib/utils";
import { toEditorHtml } from "@/lib/rich-text";

/**
 * Editor de texto con formato. Atajos:
 *  Ctrl+B negrita · Ctrl+I cursiva · Ctrl+U subrayado · Ctrl+Shift+S tachado
 *  "- " o "* " al inicio de línea → viñetas · "1. " → lista numerada
 *  Enter → nuevo párrafo · Shift+Enter → salto de línea · Tab / Shift+Tab → sangría en listas
 * El HTML se envía en un campo oculto `name` (se limpia en el servidor).
 */
export function RichTextEditor({
  name,
  defaultValue,
  placeholder,
  autoFocus,
  minHeight = 120,
  id,
}: {
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  autoFocus?: boolean;
  minHeight?: number;
  id?: string;
}) {
  const [initial] = useState(() => toEditorHtml(defaultValue));
  const [html, setHtml] = useState(initial);
  const editor = useEditor({
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    content: initial,
    extensions: [
      StarterKit.configure({
        heading: false,
        code: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        // 16px en el celular: así el iPhone no hace zoom al escribir
        class: "rich px-3 py-2 text-base text-zinc-900 focus:outline-none sm:text-sm",
        style: `min-height:${minHeight}px`,
      },
    },
    onUpdate: ({ editor }) => setHtml(editor.isEmpty ? "" : editor.getHTML()),
  });

  return (
    <div className="rounded-lg border border-zinc-300 bg-white shadow-xs focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
      <Toolbar editor={editor} />
      {editor ? (
        <EditorContent editor={editor} />
      ) : (
        <div className="px-3 py-2 text-sm text-zinc-400" style={{ minHeight }}>
          {placeholder}
        </div>
      )}
      <input type="hidden" name={name} value={html} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor | null }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            underline: e.isActive("underline"),
            strike: e.isActive("strike"),
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            link: e.isActive("link"),
          }
        : null,
  });
  const run = (fn: (e: Editor) => void) => () => editor && fn(editor);

  const setLink = (e: Editor) => {
    const prev = (e.getAttributes("link").href as string | undefined) ?? "";
    const url = window.prompt("Enlace (deja vacío para quitarlo):", prev || "https://");
    if (url === null) return;
    const clean = url.trim();
    if (!clean || clean === "https://") e.chain().focus().extendMarkRange("link").unsetLink().run();
    else e.chain().focus().extendMarkRange("link").setLink({ href: clean }).run();
  };

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200 px-1.5 py-1">
      <ToolButton title="Negrita (Ctrl+B)" active={state?.bold} onClick={run((e) => e.chain().focus().toggleBold().run())}>
        <Bold className="size-4" />
      </ToolButton>
      <ToolButton title="Cursiva (Ctrl+I)" active={state?.italic} onClick={run((e) => e.chain().focus().toggleItalic().run())}>
        <Italic className="size-4" />
      </ToolButton>
      <ToolButton title="Subrayado (Ctrl+U)" active={state?.underline} onClick={run((e) => e.chain().focus().toggleUnderline().run())}>
        <Underline className="size-4" />
      </ToolButton>
      <ToolButton title="Tachado (Ctrl+Shift+S)" active={state?.strike} onClick={run((e) => e.chain().focus().toggleStrike().run())}>
        <Strikethrough className="size-4" />
      </ToolButton>
      <span className="mx-1 h-5 w-px bg-zinc-200" />
      <ToolButton title="Viñetas (escribe “- ” al inicio)" active={state?.bullet} onClick={run((e) => e.chain().focus().toggleBulletList().run())}>
        <List className="size-4" />
      </ToolButton>
      <ToolButton title="Lista numerada (escribe “1. ” al inicio)" active={state?.ordered} onClick={run((e) => e.chain().focus().toggleOrderedList().run())}>
        <ListOrdered className="size-4" />
      </ToolButton>
      <ToolButton title="Enlace" active={state?.link} onClick={run(setLink)}>
        <Link2 className="size-4" />
      </ToolButton>
      <span className="ml-auto hidden pr-1.5 text-[11px] text-zinc-400 md:inline">Shift+Enter: salto de línea</span>
    </div>
  );
}

function ToolButton({
  title,
  active,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={!!active}
      // Que el clic no le quite el foco (ni la selección) al editor
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 sm:p-1.5",
        active && "bg-zinc-200/70 text-zinc-900"
      )}
    >
      {children}
    </button>
  );
}

/** Muestra un texto ya limpiado en el servidor (ver renderRichText) */
export function RichTextView({ html, className }: { html: string; className?: string }) {
  return <div className={cn("rich text-sm text-zinc-700", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
