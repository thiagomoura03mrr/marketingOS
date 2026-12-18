import type { RefObject } from 'react'
import { ArrowUp, Mic, Paperclip, X } from 'lucide-react'

export function Composer({
  field,
  label,
  placeholder,
  text,
  update,
  send,
  dictate,
  dictated,
  attachment,
  remove,
  toggle,
  expanded,
}: {
  field: RefObject<HTMLTextAreaElement | null>
  label: string
  placeholder: string
  text: string
  update: (value: string) => void
  send: () => void
  dictate: () => void
  dictated: boolean
  attachment?: string
  remove: () => void
  toggle: () => void
  expanded: boolean
}) {
  return (
    <div className="dsx-composer">
      <textarea
        ref={field}
        rows={3}
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          send()
        }}
      />
      <div className="dsx-actions">
        <button
          className="ds-button is-icon"
          aria-label="Anexar fonte de exemplo"
          title="Anexar fonte de exemplo"
          aria-expanded={expanded}
          onClick={toggle}
        >
          <Paperclip />
        </button>
        {attachment && (
          <button className="dsx-attachment" aria-label={'Remover ' + attachment} onClick={remove}>
            <span>{attachment}</span>
            <X />
          </button>
        )}
        {dictated && <span role="status">Ditado simulado</span>}
        {text.trim() ? (
          <button className="ds-button is-icon" aria-label="Enviar pergunta" onClick={send}>
            <ArrowUp />
          </button>
        ) : (
          <button className="ds-button is-icon" aria-label="Simular ditado" title="Simular ditado" onClick={dictate}>
            <Mic />
          </button>
        )}
      </div>
    </div>
  )
}
