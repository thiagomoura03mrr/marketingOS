import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { CharacterCount } from '@tiptap/extensions'
import { useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { RichTextEditor } from './arc/rich-text-editor'
import DOMPurify from 'dompurify'
import { Button } from './arc/button'
import { Skeleton } from './arc/skeleton'
import './editor.css'

interface Props {
  initial: string
  onChange: (draft: { html: string; text: string }) => void
  onDone: () => void
  onDiscard: () => void
}

const limit = 6000
const extensions = [
  StarterKit.configure({
    heading: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    link: false,
    horizontalRule: false,
    underline: false,
    strike: false,
    dropcursor: false,
    trailingNode: false,
  }),
  CharacterCount.configure({ limit, autoTrim: false }),
]

export default function PassageEditor({ initial, onChange, onDone, onDiscard }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [warning, setWarning] = useState('')
  const messageId = useId()
  const [content] = useState(() =>
    DOMPurify.sanitize(initial, {
      ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'ul', 'ol', 'li'],
      ALLOWED_ATTR: ['start'],
    }),
  )
  const editor = useEditor({
    extensions,
    content,
    immediatelyRender: false,
    autofocus: 'end',
    enablePasteRules: false,
    editorProps: {
      attributes: {
        class: 'rich',
        'aria-label': 'Editar trecho',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-describedby': messageId,
        lang: 'pt-BR',
        spellcheck: 'true',
      },
      handleDOMEvents: {
        paste(view, event) {
          event.preventDefault()
          const text = event.clipboardData?.getData('text/plain')
          if (!text) {
            setWarning('Só é possível colar texto neste trecho.')
            return true
          }
          // Evita que CharacterCount corte uma colagem longa sem avisar.
          const {
            doc,
            selection: { from, to },
          } = view.state
          const remaining =
            limit -
            doc.textBetween(0, from, '', ' ').length -
            doc.textBetween(to, doc.content.size, '', ' ').length
          if (text.length > remaining) {
            setWarning('Texto não colado. O limite é de 6.000 caracteres por trecho.')
          } else {
            view.pasteText(text)
          }
          return true
        },
        drop(_, event) {
          event.preventDefault()
          setWarning('Para inserir texto, copie e cole no trecho.')
          return true
        },
      },
    },
    onUpdate({ editor }) {
      setWarning('')
      onChange({ html: editor.getHTML(), text: editor.getText({ blockSeparator: '\n' }) })
    },
  })

  useEffect(() => {
    if (editor) editor.view.dom.closest('.passage-editor')?.scrollIntoView({ block: 'center' })
  }, [editor])
  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      !editor || editor.isDestroyed
        ? null
        : {
            empty: !editor.state.doc.textContent.trim(),
            count: editor.state.doc.textContent.length,
          },
  })
  if (!editor || !state) return <Skeleton label="Carregando editor…" />
  const current = editor
  const canFinish = !state.empty && state.count <= limit
  const message =
    warning ||
    (state.empty
      ? 'Escreva o trecho antes de concluir.'
      : state.count >= limit
        ? 'Limite de 6.000 caracteres por trecho.'
        : '')
  function cancelDiscard() {
    setConfirming(false)
    current.commands.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (confirming && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancelDiscard()
    } else if (!confirming && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      event.stopPropagation()
      if (canFinish) onDone()
    }
  }

  return (
    <div className="passage-editor" onKeyDownCapture={onKeyDown}>
      <div inert={confirming}>
        <RichTextEditor editor={editor} />
        <div role="status" id={messageId} className="pe-message">
          {message}
        </div>
      </div>
      {confirming ? (
        <div key="confirm" className="pe-actions" role="group" aria-label="Confirmar descarte">
          <span>Descartar o rascunho deste trecho?</span>
          <Button type="button" className="btn sm" autoFocus onClick={cancelDiscard}>
            Cancelar
          </Button>
          <Button type="button" className="btn sm destructive" onClick={onDiscard}>
            Descartar
          </Button>
        </div>
      ) : (
        <div className="pe-actions">
          <Button type="button" className="btn sm" onClick={() => setConfirming(true)}>
            Descartar
          </Button>
          <Button
            type="button"
            className="btn sm primary"
            disabled={!canFinish}
            title="Concluir edição (⌘↵)"
            aria-keyshortcuts="Meta+Enter Control+Enter"
            onClick={onDone}
          >
            Concluir
          </Button>
        </div>
      )}
    </div>
  )
}
