import React, { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Undo2,
  Unlink,
} from 'lucide-react';
import { sanitizeRichHtml, sanitizeSafeHref } from '../../lib/admin/html-sanitize';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  minHeightClass?: string;
  label?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  minHeightClass = 'min-h-[200px]',
  label,
}) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: {
          openOnClick: false,
          HTMLAttributes: {
            rel: 'noopener noreferrer',
            target: '_blank',
          },
        },
      }),
    ],
    content: sanitizeRichHtml(value || '<p></p>'),
    editorProps: {
      attributes: {
        class: `prose prose-sm max-w-none p-3.5 text-sm text-[#0B0A0F] focus:outline-none ${minHeightClass}`,
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(sanitizeRichHtml(ed.getHTML()));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const currentClean = sanitizeRichHtml(editor.getHTML());
    const nextClean = sanitizeRichHtml(value || '');
    if (nextClean !== currentClean && Math.abs(nextClean.length - currentClean.length) > 12) {
      editor.commands.setContent(nextClean || '<p></p>', { emitUpdate: false });
    }
  }, [value, editor]);

  const setLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href || 'https://';
    const raw = window.prompt('Enter destination URL (https:// or /path):', prev);
    if (raw === null) return;
    const safe = sanitizeSafeHref(raw);
    if (!safe) {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
  };

  if (!editor) {
    return (
      <div className={`rounded-lg border border-[#D8C7FA] bg-white p-3 ${minHeightClass}`}>
        Loading editor...
      </div>
    );
  }

  const btnCls = (active: boolean) =>
    `rounded p-1.5 text-xs transition-colors ${
      active
        ? 'bg-[#0B0A0F] text-[#FAF9F6]'
        : 'text-[#4A435C] hover:bg-[#EFECE6] hover:text-[#0B0A0F]'
    }`;

  return (
    <div className="space-y-1.5">
      {label && <span className="block text-xs font-semibold text-[#0B0A0F]">{label}</span>}
      <div className="overflow-hidden rounded-lg border border-[#D8C7FA] bg-white">
        <div className="flex flex-wrap items-center gap-1 border-b border-[#D8C7FA] bg-[#FAF9F6] px-2 py-1.5">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnCls(editor.isActive('bold'))}
            aria-label="Bold"
            title="Bold"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnCls(editor.isActive('italic'))}
            aria-label="Italic"
            title="Italic"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={btnCls(editor.isActive('heading', { level: 2 }))}
            aria-label="Heading 2"
            title="Heading 2"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={btnCls(editor.isActive('heading', { level: 3 }))}
            aria-label="Heading 3"
            title="Heading 3"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-[#D8C7FA]" />
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnCls(editor.isActive('bulletList'))}
            aria-label="Bullet list"
            title="Bullet list"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnCls(editor.isActive('orderedList'))}
            aria-label="Numbered list"
            title="Numbered list"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={btnCls(editor.isActive('blockquote'))}
            aria-label="Quote"
            title="Quote"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-[#D8C7FA]" />
          <button
            type="button"
            onClick={setLink}
            className={btnCls(editor.isActive('link'))}
            aria-label="Insert link"
            title="Insert link"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetLink().run()}
              className={btnCls(false)}
              aria-label="Remove link"
              title="Remove link"
            >
              <Unlink className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="mx-1 h-4 w-px bg-[#D8C7FA]" />
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={`${btnCls(false)} disabled:opacity-30`}
            aria-label="Undo"
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={`${btnCls(false)} disabled:opacity-30`}
            aria-label="Redo"
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};
