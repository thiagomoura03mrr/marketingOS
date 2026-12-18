import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Copy, Download, FileText, PencilLine, Sparkles, Trash2, UsersRound } from 'lucide-react'
import { Alert } from '../arc/alert'
import { Button } from '../arc/button'
import { Dialog, DialogContent } from '../arc/dialog'
import { ScrollArea } from '../arc/scroll-area'
import { SearchField } from '../arc/search-field'
import SegmentedControl from '../arc/segmented-control'
import { Select } from '../arc/select'
import { useApp } from '../store'
import { Empty, IconButton } from '../ui'
import type { Meeting } from './types'
import { MeetingSummary } from './MeetingSummary'
import { useMeetings } from './session'
import './transcript.css'

type Props = {
  meeting: Meeting
  onBack: () => void
  onDelete: () => Promise<void>
  onRenameSpeaker?: (id: string, name: string) => Promise<void>
}

const views = [
  { value: 'turns', label: 'Falas' },
  { value: 'raw', label: 'Original' },
]
const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
})

function speakerLabel(id: string) {
  const number = /^speaker_(\d+)$/.exec(id)
  return number ? 'Falante ' + (Number(number[1]) + 1) : 'Falante não identificado'
}

function timestamp(seconds: number | null) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return ''
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + pad((seconds / 60) % 60) + ':' + pad(seconds % 60)
}

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Keep the source characters, including accents, in highlighted results.
function matches(text: string, term: string) {
  if (!term) return text
  const plain = fold(text)
  if (!plain.includes(term)) return null
  const offsets: number[] = []
  if (plain.length !== text.length) {
    for (const part of text.matchAll(/\P{M}\p{M}*/gu)) {
      const length = fold(part[0]).length
      for (let i = 0; i < length; i++) offsets.push(part.index)
    }
    offsets.push(text.length)
  }
  const parts: ReactNode[] = []
  let from = 0
  for (let i = plain.indexOf(term); i >= 0; i = plain.indexOf(term, i + term.length)) {
    const start = offsets[i] ?? i
    const end = offsets[i + term.length] ?? i + term.length
    parts.push(text.slice(from, start), <mark key={i}>{text.slice(start, end)}</mark>)
    from = end
  }
  parts.push(text.slice(from))
  return parts
}

export function Transcript({ meeting, onBack, onDelete, onRenameSpeaker }: Props) {
  const { notify } = useApp()
  const { summaries, updateSummary, clearSummaryError } = useMeetings()
  const summary = summaries[meeting.id]
  const hasNotes = !!(meeting.summary || summary?.generating || summary?.error)
  const [notesOpen, setNotesOpen] = useState(hasNotes)
  const [raw, setRaw] = useState(!meeting.segments.length)
  const [query, setQuery] = useState('')
  const term = useDeferredValue(fold(query.trim()))
  const viewport = useRef<HTMLDivElement>(null)
  const [dialog, setDialog] = useState<'rename' | 'delete' | 'summary' | null>(null)
  const [speaker, setSpeaker] = useState('')
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const trigger = useRef<HTMLButtonElement | null>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const speakers = useMemo(
    () => [...new Set(meeting.segments.map((s) => s.speaker))].filter((id) => /^speaker_\d+$/.test(id)),
    [meeting.segments],
  )

  const content = useMemo(() => {
    if (notesOpen) return null
    if (raw) {
      const result = matches(meeting.text, term)
      return result && <p className="transcript-text">{result}</p>
    }
    const turns: ReactNode[] = []
    meeting.segments.forEach(({ speaker, start, text }, index) => {
      const result = matches(text, term)
      if (!result) return
      const time = timestamp(start)
      turns.push(
        <li key={index} className="transcript-turn">
          <div className="transcript-byline">
            <strong>{meeting.speakerNames?.[speaker] || speakerLabel(speaker)}</strong>
            {time && <span>{time}</span>}
          </div>
          <p className="transcript-text">{result}</p>
        </li>,
      )
    })
    return turns.length ? <ol>{turns}</ol> : null
  }, [meeting, raw, term, notesOpen])

  useLayoutEffect(() => {
    if (!viewport.current) return
    viewport.current.scrollTop = 0
    if (!notesOpen && raw && term) viewport.current.querySelector('mark')?.scrollIntoView({ block: 'center' })
  }, [term, raw, notesOpen, summary?.generating])

  // A search only filters the display. Copy and download always include the full transcript.
  function exportText() {
    if (raw) return meeting.text
    return meeting.segments
      .map(({ speaker, start, text }) => {
        const time = timestamp(start)
        const label = meeting.speakerNames?.[speaker] || speakerLabel(speaker)
        return (time ? '[' + time + '] ' : '') + label + ': ' + text
      })
      .join('\n\n')
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(exportText())
      notify('Transcrição copiada')
    } catch {
      notify('O navegador bloqueou a cópia. Você pode baixar a transcrição em TXT.')
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([exportText()], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.download =
      (meeting.title
        .replace(/[^\p{L}\p{N} _-]/gu, '')
        .trim()
        .slice(0, 90) || 'Transcrição') + '.txt'
    link.href = url
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function selectSpeaker(id: string) {
    setSpeaker(id)
    setName(meeting.speakerNames?.[id] ?? '')
    setError('')
  }

  function promptSummary() {
    trigger.current =
      document.activeElement instanceof HTMLButtonElement ? document.activeElement : toggle.current
    setError('')
    setDialog('summary')
  }

  async function confirm() {
    if (pending) return
    if (dialog === 'summary') {
      setDialog(null)
      setNotesOpen(true)
      trigger.current = toggle.current
      void updateSummary(meeting.id)
      return
    }
    setPending(true)
    setError('')
    try {
      if (dialog === 'delete') await onDelete()
      else if (dialog === 'rename' && onRenameSpeaker) await onRenameSpeaker(speaker, name.trim())
      setDialog(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a alteração.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="meeting-transcript" aria-label="Leitor de transcrição">
      <header data-notes={notesOpen}>
        <div className="transcript-actions">
          <Button className="btn sm subtle" onClick={onBack}>
            <ArrowLeft size={15} /> Voltar
          </Button>
          {!!meeting.segments.length && (
            <Button
              ref={toggle}
              className="btn sm transcript-summary-toggle"
              onClick={() => (notesOpen || hasNotes ? setNotesOpen(!notesOpen) : promptSummary())}
            >
              {notesOpen ? (
                <>
                  <FileText size={14} />
                  Ver transcrição
                </>
              ) : (
                <>
                  <Sparkles size={14} />
                  {hasNotes ? 'Ver resumo' : 'Gerar resumo'}
                </>
              )}
            </Button>
          )}
          {!notesOpen && (
            <>
              <IconButton
                label={raw ? 'Copiar texto original' : 'Copiar transcrição completa'}
                icon={Copy}
                onClick={copy}
              />
              <IconButton label="Baixar transcrição em TXT" icon={Download} onClick={download} />
              <Button
                className="icon-btn"
                aria-label="Excluir transcrição"
                title="Excluir transcrição"
                disabled={!!summary?.generating || !!summary?.actionId}
                onClick={(event) => {
                  trigger.current = event.currentTarget
                  setError('')
                  setDialog('delete')
                }}
              >
                <Trash2 size={16} />
              </Button>
            </>
          )}
        </div>
        {!notesOpen && (
          <>
            <h2 className="panel-title" title={meeting.title}>
              {meeting.title}
            </h2>
            <div className="transcript-meta">
              <time dateTime={meeting.createdAt} title="Data da transcrição">
                {Number.isFinite(Date.parse(meeting.createdAt))
                  ? dateTime.format(new Date(meeting.createdAt))
                  : '—'}
              </time>
              {speakers.length > 0 && onRenameSpeaker && (
                <Button
                  className="transcript-speakers"
                  aria-label="Editar nomes dos falantes"
                  title="Editar nomes dos falantes"
                  onClick={(event) => {
                    trigger.current = event.currentTarget
                    selectSpeaker(speakers[0])
                    setDialog('rename')
                  }}
                >
                  <UsersRound size={14} />
                  {speakers.length === 1 ? '1 falante' : speakers.length + ' falantes'}
                  <PencilLine size={12} />
                </Button>
              )}
            </div>
            <div className="transcript-tools">
              <SearchField
                label="Buscar na transcrição"
                placeholder="Buscar na transcrição"
                value={query}
                onValueChange={setQuery}
                maxLength={180}
              />
              {!!meeting.segments.length && (
                <SegmentedControl
                  label="Exibição da transcrição"
                  value={raw ? 'raw' : 'turns'}
                  options={views}
                  onValueChange={(value) => setRaw(value === 'raw')}
                />
              )}
            </div>
          </>
        )}
      </header>
      <ScrollArea
        label={notesOpen ? 'Resumo' : 'Transcrição'}
        viewportRef={viewport}
        className="transcript-scroll"
        fade={14}
      >
        <div className="transcript-page">
          {notesOpen ? (
            <>
              <MeetingSummary
                meeting={meeting}
                status={summary?.generating ? 'summarizing' : summary?.error ? 'error' : 'ready'}
                error={summary?.error}
                onRegenerate={promptSummary}
                pendingAction={summary?.actionId}
                onActionItemChange={(actionId, done) => void updateSummary(meeting.id, { actionId, done })}
              />
              {summary?.error && meeting.summary && (
                <Button className="btn sm previous-summary" onClick={() => clearSummaryError(meeting.id)}>
                  Ver resumo anterior
                </Button>
              )}
            </>
          ) : (
            content || (
              <Empty text="Nenhuma ocorrência">
                <Button className="btn sm" onClick={() => setQuery('')}>
                  {raw ? 'Mostrar texto completo' : 'Mostrar todas as falas'}
                </Button>
              </Empty>
            )
          )}
        </div>
      </ScrollArea>
      <Dialog open={!!dialog} onOpenChange={(open) => !open && !pending && setDialog(null)}>
        <DialogContent
          title={
            dialog === 'delete'
              ? 'Excluir transcrição?'
              : dialog === 'summary'
                ? meeting.summary
                  ? 'Gerar outro resumo?'
                  : 'Gerar resumo da reunião?'
                : 'Editar nomes dos falantes'
          }
          description={
            dialog === 'delete'
              ? 'A transcrição, os nomes, o resumo e as tarefas desta reunião serão apagados deste Mac. Essa ação é permanente.'
              : dialog === 'summary'
                ? 'O OpenRouter receberá as falas desta reunião para gerar o resumo. O uso pode consumir créditos. O áudio e os nomes editados ficam fora do envio.'
                : 'O nome será aplicado a todas as falas dessa pessoa nesta reunião. Deixe em branco para restaurar o rótulo original.'
          }
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const target = trigger.current
            ;(target?.isConnected ? target : toggle.current)?.focus({ preventScroll: true })
          }}
        >
          <form
            className="transcript-dialog"
            onSubmit={(event) => {
              event.preventDefault()
              void confirm()
            }}
          >
            {dialog === 'summary' && meeting.summary && (
              <Alert tone="warning">
                O novo resumo substituirá o anterior. Só tarefas idênticas manterão a marca de conclusão.
              </Alert>
            )}
            {dialog === 'rename' && (
              <>
                <Select
                  label="Falante"
                  value={speaker}
                  disabled={pending}
                  onValueChange={selectSpeaker}
                  options={speakers.map((id) => ({
                    value: id,
                    label: [speakerLabel(id), meeting.speakerNames?.[id]].filter(Boolean).join(' · '),
                  }))}
                />
                <label className="field">
                  <input
                    aria-label="Nome do falante"
                    placeholder="Nome do falante"
                    maxLength={80}
                    disabled={pending}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
              </>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <div>
              <Button disabled={pending} onClick={() => setDialog(null)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                loading={pending}
                className={dialog === 'delete' ? 'btn destructive' : 'btn primary'}
                disabled={dialog === 'rename' && name.trim() === (meeting.speakerNames?.[speaker] ?? '')}
              >
                {dialog === 'delete' ? 'Excluir' : dialog === 'summary' ? 'Gerar com IA' : 'Salvar nome'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
