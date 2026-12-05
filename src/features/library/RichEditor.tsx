import { useEffect, useRef } from 'react'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import { Bold, Highlighter, Italic, List, ListOrdered, Quote, Redo2, Undo2 } from 'lucide-react'

const MARKUP_PREFIX = '<!--bac-studio-rich-v1-->'

function editorContent(value: string): string | JSONContent {
  if (value.startsWith(MARKUP_PREFIX)) return value.slice(MARKUP_PREFIX.length)
  return {
    type: 'doc',
    content: value.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : undefined,
    })),
  }
}

interface Props {
  id: string
  value: string
  onChange?: (value: string) => void
}

export default function RichEditor({ id, value, onChange }: Props) {
  const updateRef = useRef(onChange)
  const editorValue = useRef(value)
  useEffect(() => {
    updateRef.current = onChange
  }, [onChange])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: false, linkOnPaste: false },
      }),
      Highlight,
    ],
    editorProps: {
      attributes: { id, 'aria-labelledby': id + '-label', 'aria-multiline': 'true', role: 'textbox' },
    },
    content: editorContent(value),
    editable: Boolean(onChange),
    onUpdate({ editor }) {
      const current = editor.isEmpty ? '' : MARKUP_PREFIX + editor.getHTML()
      editorValue.current = current
      updateRef.current?.(current)
    },
  })

  useEffect(() => {
    if (!editor || editorValue.current === value) return
    editorValue.current = value
    editor.commands.setContent(editorContent(value), { emitUpdate: false })
  }, [editor, value])

  if (!editor) return null

  return (
    <div className={onChange ? 'lib-rich-editor' : 'lib-rich-readonly'}>
      {onChange && (
        <div className="lib-editor-controls" role="toolbar" aria-label="Mise en forme">
          <button
            type="button"
            aria-label="Titre"
            title="Titre"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            H2
          </button>
          <button
            type="button"
            aria-label="Sous-titre"
            title="Sous-titre"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            H3
          </button>
          <button
            type="button"
            aria-label="Gras"
            title="Gras"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={16} />
          </button>
          <button
            type="button"
            aria-label="Italique"
            title="Italique"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={16} />
          </button>
          <button
            type="button"
            aria-label="Surligner"
            title="Surligner"
            onClick={() => editor.chain().focus().toggleHighlight().run()}
          >
            <Highlighter size={16} />
          </button>
          <button
            type="button"
            aria-label="Liste à puces"
            title="Liste à puces"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={16} />
          </button>
          <button
            type="button"
            aria-label="Liste numérotée"
            title="Liste numérotée"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={16} />
          </button>
          <button
            type="button"
            aria-label="Citation"
            title="Citation"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote size={16} />
          </button>
          <button
            type="button"
            aria-label="Annuler"
            title="Annuler"
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            aria-label="Rétablir"
            title="Rétablir"
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 size={16} />
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  )
}
