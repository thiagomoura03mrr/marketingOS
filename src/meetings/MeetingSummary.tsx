// Adapted from the user-supplied Arc Pro Meeting summary · https://uiarc.dev/components/meeting-summary
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, type AnimationPlaybackControls } from 'motion/react'
import { AudioLines, CalendarDays, Check, CircleAlert, Copy, MicOff, RotateCcw, Sparkles } from 'lucide-react'
import { Avatar } from '../arc/avatar'
import { Button } from '../arc/button'
import { TextShimmer } from '../arc/text-shimmer'
import { Tooltip } from '../arc/tooltip'
import { motionTokens } from '../arc/motion-tokens'
import useReducedMotion from '../arc/use-reduced-motion'
import type { Meeting, Segment, SummaryAction, SummaryPoint } from './types'
import styles from './meeting-summary.module.css'

export interface MeetingSummaryProps {
  meeting: Meeting
  status: 'summarizing' | 'ready' | 'error'
  error?: string
  onRegenerate: () => void
  onActionItemChange: (id: string, done: boolean) => void
  pendingAction?: string
}

type MeetingSummaryData = NonNullable<Meeting['summary']>
type MeetingPerson = { id: string; name: string; number?: string }
type Section = 'summary' | 'decisions' | 'actions'
type Chunk = { text: string; tick: number }
type Plan = { chunks: Map<string, Chunk[]>; sectionTick: Partial<Record<Section, number>>; total: number }

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/* Fast chunked streaming: 3 to 8 words per tick, a tick every 34ms, a short beat between sections. */
const CHUNK_SIZES = [4, 6, 3, 5, 7, 4, 5, 8, 3, 6]
const TICK_MS = 34
const SECTION_PAUSE = 3

const SIZE_SPRING = { ...motionTokens.spring.snappy, visualDuration: 0.24 } as const
const EASE_OUT = motionTokens.ease.standard
const FADE_IN = { duration: motionTokens.duration.fast, ease: EASE_OUT } as const
const FADE_OUT = { duration: motionTokens.duration.instant, ease: EASE_OUT } as const
/* The check draws from the short leg to the tip on a 16px grid. */
const CHECK_PATH = 'M4.25 8.25 L6.75 10.75 L11.75 5.5'

const pad = (value: number) => String(value).padStart(2, '0')
/** 252 seconds reads 04:12; past an hour, 1:04:12. */
function formatTimestamp(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

const date = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
})

function formatDue(due: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due)
  return iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : due
}

function metadata(meeting: Meeting) {
  const people = new Map<string, MeetingPerson>()
  const lastEnd = meeting.segments.at(-1)?.end
  for (const { speaker } of meeting.segments) {
    const id = /^speaker_(\d+)$/.exec(speaker)
    if (!id || people.has(speaker)) continue
    const name = meeting.speakerNames?.[speaker]
    const number = String(Number(id[1]) + 1)
    people.set(speaker, { id: speaker, name: name || 'Falante ' + number, number: name ? undefined : number })
  }
  const when = Number.isFinite(Date.parse(meeting.createdAt))
    ? 'Transcrição de ' + date.format(new Date(meeting.createdAt))
    : ''
  const duration =
    lastEnd && Number.isFinite(lastEnd) && lastEnd > 0
      ? '≈ ' + (lastEnd < 60 ? Math.ceil(lastEnd) + ' s' : Math.round(lastEnd / 60) + ' min')
      : ''
  const words = (meeting.text.match(/\S+/g) ?? []).length
  return { people, attendees: [...people.values()], when, duration, words }
}

function buildPlan(meeting: MeetingSummaryData): Plan {
  const chunks = new Map<string, Chunk[]>()
  const sectionTick: Plan['sectionTick'] = {}
  let tick = 0,
    size = 0
  const sections: [Section, SummaryPoint[]][] = [
    ['summary', meeting.summary],
    ['decisions', meeting.decisions],
    ['actions', meeting.actionItems],
  ]
  for (const [section, points] of sections) {
    if (!points.length) continue
    if (tick > 0) tick += SECTION_PAUSE
    sectionTick[section] = tick++
    for (const point of points) {
      const words = point.text.split(/\s+/).filter(Boolean)
      const list: Chunk[] = []
      for (let i = 0; i < words.length;) {
        const n = CHUNK_SIZES[size++ % CHUNK_SIZES.length]
        list.push({ text: words.slice(i, i + n).join(' ') + (i + n < words.length ? ' ' : ''), tick: tick++ })
        i += n
      }
      chunks.set(point.id, list)
    }
  }
  return { chunks, sectionTick, total: tick }
}

function toMarkdown(meeting: Meeting, info: ReturnType<typeof metadata>) {
  const notes = meeting.summary
  if (!notes) return ''
  const lines = ['# ' + meeting.title, [info.when, info.duration].filter(Boolean).join(' · ')]
  const source = (point: SummaryPoint) => {
    const start = meeting.segments[point.segment]?.start
    return start == null ? '' : ' [' + formatTimestamp(start) + ']'
  }
  if (notes.summary.length)
    lines.push('', '## Resumo', ...notes.summary.map((point) => '- ' + point.text + source(point)))
  if (notes.decisions.length)
    lines.push('', '## Decisões', ...notes.decisions.map((point) => '- ' + point.text + source(point)))
  if (notes.actionItems.length)
    lines.push(
      '',
      '## Próximos passos',
      ...notes.actionItems.map((item) => {
        const meta = [
          item.ownerId && info.people.get(item.ownerId)?.name,
          item.due && 'prazo ' + formatDue(item.due),
        ]
          .filter(Boolean)
          .join(', ')
        return (item.done ? '- [x] ' : '- [ ] ') + item.text + (meta ? ' (' + meta + ')' : '') + source(item)
      }),
    )
  return lines.join('\n')
}

/**
 * Springs an element to the size of its content whenever that content grows or shrinks, so the card glides between
 * states instead of jumping. A change on the cross axis (the window resizing) cuts straight to the new size.
 */
function useAutoSize(reduced: boolean) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = outer.current,
      content = inner.current
    if (!box || !content || typeof ResizeObserver === 'undefined') return
    const main = () => content.offsetHeight
    const cross = () => content.offsetWidth
    let size = main(),
      other = cross()
    let controls: AnimationPlaybackControls | undefined
    const release = () => {
      box.style.height = ''
      box.style.overflow = ''
      controls = undefined
    }
    const observer = new ResizeObserver(() => {
      const next = main(),
        nextOther = cross()
      const resized = nextOther !== other
      other = nextOther
      if (next === size) return
      const from = controls ? box.getBoundingClientRect().height : size
      size = next
      controls?.stop()
      if (reduced || resized) {
        release()
        return
      }
      box.style.overflow = 'hidden'
      controls = animate(box, { height: [from, next] }, { ...SIZE_SPRING, onComplete: release })
    })
    observer.observe(content)
    return () => {
      observer.disconnect()
      controls?.stop()
      release()
    }
  }, [reduced])
  return { outer, inner }
}

function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg className={styles.spinner} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity=".2" strokeWidth="1.75" />
      <path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

/**
 * The action item checkbox: Arc's Checkbox geometry at 16px. A crisp square with a 5px radius, an accent fill that
 * grows in and a check that draws on, a 32px hit area from a pseudo element so the focus ring still hugs the square.
 * A native button with role="checkbox", so Space and Enter both toggle.
 */
function ActionCheck({
  checked,
  onCheckedChange,
  label,
  reduced,
  busy,
  blocked,
}: {
  checked: boolean
  busy: boolean
  blocked: boolean
  onCheckedChange: (next: boolean) => void
  label: string
  reduced: boolean
}) {
  const none = { duration: 0 }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-busy={busy || undefined}
      aria-disabled={blocked || undefined}
      aria-label={label}
      className={styles.checkbox}
      data-checked={checked || undefined}
      onClick={() => {
        if (!blocked) onCheckedChange(!checked)
      }}
    >
      <motion.span
        className={styles.checkFill}
        aria-hidden="true"
        initial={false}
        animate={{ opacity: checked ? 1 : 0, scale: checked ? 1 : 0.7 }}
        transition={
          reduced
            ? none
            : { duration: checked ? motionTokens.duration.fast : motionTokens.duration.instant, ease: EASE_OUT }
        }
      />
      <svg className={styles.checkMark} viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
        <motion.path
          d={CHECK_PATH}
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={
            reduced
              ? none
              : {
                  pathLength: {
                    duration: checked ? motionTokens.duration.standard : motionTokens.duration.instant,
                    delay: checked ? 0.04 : 0,
                    ease: EASE_OUT,
                  },
                  opacity: {
                    duration: checked ? motionTokens.duration.instant / 2 : motionTokens.duration.instant,
                    delay: checked ? 0.04 : 0,
                  },
                }
          }
        />
      </svg>
    </button>
  )
}

/** A count that crossfades when it changes, in tabular numerals so the label beside it never shifts. */
function Count({ value, reduced }: { value: number; reduced: boolean }) {
  return (
    <span className={styles.count}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          initial={reduced ? false : { opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0, transition: FADE_IN }}
          exit={
            reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -2, transition: FADE_OUT }
          }
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function Streamed({ text, chunks, tick }: { text: string; chunks?: Chunk[]; tick: number | null }) {
  if (tick === null || !chunks) return <>{text}</>
  return (
    <>
      {chunks
        .filter((chunk) => chunk.tick <= tick)
        .map((chunk, index) => (
          <span key={index} className={styles.chunk}>
            {chunk.text}
          </span>
        ))}
    </>
  )
}

function Face({ person }: { person: MeetingPerson }) {
  return (
    <span className={styles.face} aria-hidden="true">
      {person.number || <Avatar name={person.name} />}
    </span>
  )
}

// The drawer clips its scrolling viewport, which can be shorter than the window.
function QuoteCard({
  id,
  quote,
  speaker,
  pinned,
  reduced,
}: {
  id: string
  quote: Segment
  speaker?: MeetingPerson
  pinned: boolean
  reduced: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [above, setAbove] = useState(false)
  useLayoutEffect(() => {
    const node = ref.current
    const row = node?.parentElement
    if (!node || !row) return
    let viewport = row.parentElement
    while (viewport && !/auto|scroll/.test(getComputedStyle(viewport).overflowY))
      viewport = viewport.parentElement
    const place = () => {
      const bounds = viewport?.getBoundingClientRect()
      const rect = row.getBoundingClientRect()
      const belowSpace = Math.min(window.innerHeight, bounds?.bottom ?? Infinity) - rect.bottom - 20
      const aboveSpace = rect.top - Math.max(0, bounds?.top ?? 0) - 20
      const flip = node.scrollHeight + 2 > belowSpace && aboveSpace > belowSpace
      setAbove(flip)
      node.style.maxHeight = Math.max(88, flip ? aboveSpace : belowSpace) + 'px'
    }
    place()
    viewport?.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    const observer = new ResizeObserver(place)
    observer.observe(row)
    if (viewport) observer.observe(viewport)
    return () => {
      viewport?.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
      observer.disconnect()
    }
  }, [])
  return (
    <motion.div
      ref={ref}
      id={id}
      role="tooltip"
      className={styles.quote}
      data-above={above || undefined}
      data-pinned={pinned || undefined}
      initial={reduced ? false : { opacity: 0, y: above ? 3 : -3 }}
      animate={{ opacity: 1, y: 0, transition: reduced ? { duration: 0 } : FADE_IN }}
      exit={{ opacity: 0, transition: reduced ? { duration: 0 } : FADE_OUT }}
    >
      <div className={styles.quoteHead}>
        {speaker && <Face person={speaker} />}
        <span className={styles.quoteName}>{speaker?.name ?? 'Falante não identificado'}</span>
        {quote.start != null && <span className={styles.quoteTime}>{formatTimestamp(quote.start)}</span>}
      </div>
      <p className={styles.quoteText}>“{quote.text}”</p>
    </motion.div>
  )
}

// A short hover intent on the first row, then instant switching. A touch or
// keyboard activation pins the source so longer passages can be scrolled.
function useQuote(status: MeetingSummaryProps['status']) {
  const [active, setActive] = useState<string | null>(null)
  const [pinned, setPinned] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const clear = useCallback(() => {
    window.clearTimeout(timer.current)
    setActive(null)
    setPinned(false)
  }, [])
  useEffect(() => {
    clear()
    return () => window.clearTimeout(timer.current)
  }, [status, clear])
  useEffect(() => {
    if (!active) return
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target
          .closest('[role="tooltip"],button[aria-expanded]')
          ?.closest('[data-quote-row]')
          ?.getAttribute('data-quote-row') === active
      )
        return
      clear()
    }
    // Escape dismisses just the quote, even in the drawer's Radix focus trap.
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Tab') return clear()
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      clear()
    }
    window.addEventListener('keydown', dismiss, true)
    document.addEventListener('pointerdown', outside, true)
    return () => {
      window.removeEventListener('keydown', dismiss, true)
      document.removeEventListener('pointerdown', outside, true)
    }
  }, [active, clear])

  function focus(id: string) {
    window.clearTimeout(timer.current)
    setPinned(false)
    setActive(id)
  }
  return {
    active,
    pinned,
    clear,
    focus,
    enter(id: string) {
      window.clearTimeout(timer.current)
      if (pinned) return
      if (active) setActive(id)
      else timer.current = window.setTimeout(() => setActive(id), 260)
    },
    leave() {
      window.clearTimeout(timer.current)
      if (!pinned) timer.current = window.setTimeout(clear, 90)
    },
    toggle(id: string) {
      window.clearTimeout(timer.current)
      if (active === id && pinned) return clear()
      setPinned(true)
      setActive(id)
    },
  }
}

function Timestamp({
  id,
  segment,
  start,
  control,
}: {
  id: string
  segment: number
  start: number | null
  control: ReturnType<typeof useQuote>
}) {
  const open = control.active === id
  const time = start == null ? '' : formatTimestamp(start)
  return (
    <button
      type="button"
      className={styles.timestamp}
      aria-label={time ? 'Trecho da transcrição em ' + time : 'Trecho da transcrição ' + (segment + 1)}
      aria-expanded={open}
      aria-describedby={open ? id + '-quote' : undefined}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) control.focus(id)
      }}
      onBlur={() => {
        // A pointer press inside a pinned passage can blur the timestamp.
        if (!control.pinned) control.clear()
      }}
      onKeyDown={(event) => {
        if (!open || !control.pinned || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
        const source = document.getElementById(id + '-quote')
        if (!source || source.scrollHeight <= source.clientHeight) return
        event.preventDefault()
        source.scrollTop += event.key === 'ArrowUp' ? -40 : 40
      }}
      onClick={() => control.toggle(id)}
    >
      {time || 'Trecho'}
    </button>
  )
}

function CopyButton({ value, disabled }: { value: string; disabled: boolean }) {
  const [status, setStatus] = useState<'copied' | 'error' | null>(null)
  useEffect(() => {
    if (!status) return
    const timer = window.setTimeout(() => setStatus(null), 2200)
    return () => window.clearTimeout(timer)
  }, [status])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      setStatus('error')
    }
  }
  const feedback =
    status === 'copied' ? 'Resumo copiado' : status === 'error' ? 'Não foi possível copiar o resumo' : ''
  const Icon = status === 'copied' ? Check : status === 'error' ? CircleAlert : Copy
  return (
    <>
      <Tooltip content={feedback || 'Copiar resumo em Markdown'}>
        <Button
          className="icon-btn"
          aria-label="Copiar resumo em Markdown"
          disabled={disabled}
          onClick={copy}
          data-copy={status}
        >
          <Icon size={15} aria-hidden />
        </Button>
      </Tooltip>
      <span className="sr-only" role="status">
        {feedback}
      </span>
    </>
  )
}

// The status and checklist are controlled by the server. Only the reveal of
// already returned notes is timed. Reopening saved notes never replays a call.
export function MeetingSummary({
  meeting,
  status,
  error,
  onRegenerate,
  onActionItemChange,
  pendingAction,
}: MeetingSummaryProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const notes = meeting.summary
  const info = useMemo(() => metadata(meeting), [meeting])
  const plan = useMemo<Plan>(
    () => (notes ? buildPlan(notes) : { chunks: new Map(), sectionTick: {}, total: 0 }),
    [notes],
  )
  const { outer: bodyOuter, inner: bodyInner } = useAutoSize(reduced)
  const [tick, setTick] = useState<number | null>(null)
  const quote = useQuote(status)
  const [previousStatus, setPreviousStatus] = useState(status)
  if (status !== previousStatus || (reduced && tick !== null)) {
    setPreviousStatus(status)
    setTick(!reduced && previousStatus === 'summarizing' && status === 'ready' && plan.total ? 0 : null)
  }
  const streaming = tick !== null
  useEffect(() => {
    if (!streaming) return
    const timer = window.setInterval(
      () => setTick((current) => (current === null ? null : current >= plan.total + 5 ? null : current + 1)),
      TICK_MS,
    )
    return () => window.clearInterval(timer)
  }, [streaming, plan.total])

  const regenerate = () => {
    quote.clear()
    onRegenerate()
  }

  const visible = (id: string) => tick === null || (plan.chunks.get(id)?.[0]?.tick ?? 0) <= tick
  const finished = (id: string) => {
    const list = plan.chunks.get(id)
    return tick === null || (list?.[list.length - 1]?.tick ?? 0) < tick
  }
  const sectionVisible = (section: Section) => tick === null || (plan.sectionTick[section] ?? Infinity) <= tick

  const view =
    status === 'summarizing'
      ? 'loading'
      : status === 'error'
        ? 'error'
        : !notes || !plan.total
          ? 'empty'
          : 'notes'
  const doneCount = notes?.actionItems.filter((item) => item.done).length ?? 0
  const markdown = useMemo(() => toMarkdown(meeting, info), [meeting, info])
  const shownAttendees = info.attendees.slice(0, 4)
  const extraAttendees = info.attendees.length - shownAttendees.length
  const names = info.attendees.map((person) => person.name).join(', ')
  const swap = {
    initial: reduced ? (false as const) : { opacity: 0 },
    animate: { opacity: 1, transition: reduced ? { duration: 0 } : FADE_IN },
    exit: { opacity: 0, transition: reduced ? { duration: 0 } : FADE_OUT },
  }
  const announcement =
    status === 'summarizing'
      ? 'Gerando resumo da reunião'
      : view === 'notes' && notes && !streaming
        ? 'Resumo pronto. Pontos principais, ' +
          notes.summary.length +
          '. Decisões, ' +
          notes.decisions.length +
          '. Tarefas concluídas, ' +
          doneCount +
          ' de ' +
          notes.actionItems.length +
          '.'
        : ''

  const pointRow = (point: SummaryPoint | SummaryAction, marker?: ReactNode) => {
    const item = 'done' in point ? point : undefined
    const owner = item?.ownerId ? info.people.get(item.ownerId) : undefined
    const rowId = uid + '-' + point.id
    const source = meeting.segments[point.segment]
    const open = !!source && quote.active === rowId
    const complete = finished(point.id)
    const words = <Streamed text={point.text} chunks={plan.chunks.get(point.id)} tick={tick} />
    const time = source && <Timestamp id={rowId} start={source.start} segment={point.segment} control={quote} />
    return (
      <li
        key={point.id}
        className={cx(item ? styles.item : styles.point, streaming && styles.enter)}
        data-quote-row={rowId}
        data-active={open || undefined}
        data-done={item?.done || undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse' && source && !streaming) quote.enter(rowId)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') quote.leave()
        }}
      >
        {item ? (
          <>
            <span className={styles.checkCell}>
              <ActionCheck
                checked={item.done}
                label={item.text}
                reduced={reduced}
                busy={pendingAction === item.id}
                blocked={!!pendingAction || streaming}
                onCheckedChange={(next) => onActionItemChange(item.id, next)}
              />
            </span>
            <div className={styles.itemBody} data-compact={(!owner && !item.due) || undefined}>
              <span className={styles.itemText}>
                <span className={styles.strike}>{words}</span>
              </span>
              <div className={cx(styles.meta, !complete && styles.hidden)}>
                {owner && (
                  <span className={styles.owner} title={owner.name}>
                    <Face person={owner} />
                    <span className={styles.ownerFull}>{owner.name}</span>
                    <span className={styles.ownerShort} aria-hidden="true">
                      {owner.number ? owner.name : owner.name.split(' ')[0]}
                    </span>
                  </span>
                )}
                {item.due && (
                  <span className={styles.due}>
                    <CalendarDays size={14} aria-hidden />
                    <span>
                      <span className="sr-only">Prazo </span>
                      {formatDue(item.due)}
                    </span>
                  </span>
                )}
                {time}
              </div>
            </div>
          </>
        ) : (
          <>
            <span className={styles.marker} aria-hidden="true">
              {marker}
            </span>
            <span className={styles.pointText}>{words}</span>
            {time && <span className={cx(styles.pointAside, !complete && styles.hidden)}>{time}</span>}
          </>
        )}
        <AnimatePresence>
          {open && (
            <QuoteCard
              key="quote"
              id={rowId + '-quote'}
              quote={source}
              speaker={info.people.get(source.speaker)}
              reduced={reduced}
              pinned={quote.pinned}
            />
          )}
        </AnimatePresence>
      </li>
    )
  }

  return (
    <article
      className={styles.root}
      aria-label={'Resumo da reunião — ' + meeting.title}
      aria-busy={status === 'summarizing' || streaming}
      data-reduced={reduced || undefined}
    >
      <header className={styles.header}>
        <span className={styles.platform} aria-hidden>
          <AudioLines size={19} />
        </span>
        <div className={styles.heading}>
          <h2 className={styles.title}>{meeting.title}</h2>
          <p className={styles.when}>
            {info.when && <time dateTime={meeting.createdAt}>{info.when}</time>}
            {info.duration && <span title="Duração aproximada até o fim da última fala">{info.duration}</span>}
          </p>
        </div>
        {!!info.attendees.length && (
          <Tooltip content={names}>
            <span
              className={styles.stack}
              tabIndex={0}
              role="group"
              aria-label={'Falantes da reunião — ' + names}
            >
              <span className={styles.stackFaces} aria-hidden="true">
                {shownAttendees.map((person) => (
                  <Face key={person.id} person={person} />
                ))}
              </span>
              {extraAttendees > 0 && (
                <span className={styles.more} aria-hidden="true">
                  +{extraAttendees}
                </span>
              )}
            </span>
          </Tooltip>
        )}
      </header>

      <div ref={bodyOuter} className={styles.bodyOuter}>
        <div ref={bodyInner} className={styles.body}>
          <AnimatePresence initial={false} mode="popLayout">
            {view === 'loading' && (
              <motion.div key="loading" className={styles.loading} {...swap}>
                <Spinner />
                <TextShimmer>Gerando resumo da reunião</TextShimmer>
              </motion.div>
            )}
            {view === 'error' && (
              <motion.div key="error" className={styles.state} role="alert" {...swap}>
                <span className={cx(styles.stateIcon, styles.stateDanger)} aria-hidden="true">
                  <CircleAlert size={16} />
                </span>
                <div className={styles.stateCopy}>
                  <p className={styles.stateTitle}>Não foi possível gerar o resumo</p>
                  <p className={styles.stateText}>{error || 'Confira a conexão e tente novamente.'}</p>
                  <Button className="btn sm" onClick={regenerate}>
                    <RotateCcw size={14} aria-hidden="true" />
                    Tentar novamente
                  </Button>
                </div>
              </motion.div>
            )}
            {view === 'empty' && (
              <motion.div key="empty" className={styles.state} {...swap}>
                <span className={styles.stateIcon} aria-hidden="true">
                  <MicOff size={16} />
                </span>
                <div className={styles.stateCopy}>
                  <p className={styles.stateTitle}>
                    {meeting.segments.length ? 'Nenhum ponto para exibir' : 'Sem transcrição para resumir'}
                  </p>
                  <p className={styles.stateText}>O resumo precisa de falas que sustentem cada ponto.</p>
                </div>
              </motion.div>
            )}
            {view === 'notes' && notes && (
              <motion.div key="notes" className={styles.notes} {...swap}>
                {!!notes.summary.length && sectionVisible('summary') && (
                  <section
                    className={cx(styles.section, streaming && styles.enter)}
                    aria-labelledby={uid + '-summary'}
                  >
                    <h3 id={uid + '-summary'} className={styles.sectionTitle}>
                      Resumo
                    </h3>
                    <ul className={styles.list}>
                      {notes.summary
                        .filter((point) => visible(point.id))
                        .map((point) => pointRow(point, <span className={styles.bullet} />))}
                    </ul>
                  </section>
                )}
                {!!notes.decisions.length && sectionVisible('decisions') && (
                  <section
                    className={cx(styles.section, streaming && styles.enter)}
                    aria-labelledby={uid + '-decisions'}
                  >
                    <h3 id={uid + '-decisions'} className={styles.sectionTitle}>
                      Decisões
                    </h3>
                    <ul className={styles.list}>
                      {notes.decisions
                        .filter((point) => visible(point.id))
                        .map((point) => pointRow(point, <Check size={14} strokeWidth={2} />))}
                    </ul>
                  </section>
                )}
                {!!notes.actionItems.length && sectionVisible('actions') && (
                  <section
                    className={cx(styles.section, streaming && styles.enter)}
                    aria-labelledby={uid + '-actions'}
                  >
                    <div className={styles.sectionHead}>
                      <h3 id={uid + '-actions'} className={styles.sectionTitle}>
                        Próximos passos
                      </h3>
                      <span className={cx(styles.progress, streaming && styles.hidden)}>
                        <Count value={doneCount} reduced={reduced} /> de {notes.actionItems.length}{' '}
                        {notes.actionItems.length === 1 ? 'concluído' : 'concluídos'}
                      </span>
                    </div>
                    <ul className={styles.list}>
                      {notes.actionItems.filter((item) => visible(item.id)).map((item) => pointRow(item))}
                    </ul>
                  </section>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <footer className={styles.footer}>
        <p className={styles.credit}>
          {notes && view === 'notes' && (
            <span className={styles.modelName}>
              <Sparkles size={13} aria-hidden />
              <span>{notes.model}</span>
            </span>
          )}
          {!!info.words && (
            <span>
              {info.words.toLocaleString('pt-BR')} {info.words === 1 ? 'palavra' : 'palavras'}
            </span>
          )}
        </p>
        <div className={styles.tools}>
          <CopyButton value={markdown} disabled={view !== 'notes' || streaming || !!pendingAction} />
          <Tooltip content="Gerar resumo novamente">
            <Button
              className="icon-btn"
              aria-label="Gerar resumo novamente"
              disabled={view === 'loading' || streaming || !!pendingAction || !meeting.segments.length}
              onClick={regenerate}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>
      </footer>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </article>
  )
}
export default MeetingSummary
