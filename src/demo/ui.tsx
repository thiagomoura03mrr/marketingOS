import { createContext, useContext, type ReactNode } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, FileText, Search, Sparkles, X, type LucideIcon } from 'lucide-react'
import { Modal } from '../design-system/preview/Frame'
import { link, method, sources, version, type SourceKey, type Line } from './catalog'
import { cases, fronts, type Ad, type AdId, type CaseId, type State, type Event } from './model'

export type Pane =
  | { kind: 'search' | 'menu' | 'demo' | 'reset' | 'brand' | 'note' }
  | { kind: 'ad'; id: AdId }
  | { kind: 'doc'; key: string; section?: string }
  | { kind: 'source'; key: SourceKey }
  | { kind: 'metric'; key: string; month: number }
  | { kind: 'ask'; id?: CaseId; doc?: string; question?: string }
  | { kind: 'task' | 'approve' | 'result' | 'skip' | 'postpone'; id: CaseId }
  | { kind: 'revision'; line: Line }

export type Work = {
  state: State
  change: (patch: Partial<State>, event?: Event) => void
  commit: (state: State, feedback: string) => void
  open: (pane: Pane) => void
  close: () => void
  clear: () => void
  reset: () => void
  go: (page: string) => void
  toast: (feedback: string) => void
}
export const Context = createContext<Work | null>(null)
export const useDemo = () => useContext(Context)!

export function Sheet({
  title,
  children,
  compact = false,
}: {
  title: string
  children: ReactNode
  compact?: boolean
}) {
  const { close } = useDemo()
  return (
    <Modal label={title} close={close} className={compact ? 'mo-dialog' : 'mo-drawer'}>
      <div className="mo-sheet">
        <header>
          <h2>{title}</h2>
          <button className="ds-button is-icon" aria-label="Fechar painel" onClick={close}>
            <X />
          </button>
        </header>
        <div className="mo-sheet-body">{children}</div>
      </div>
    </Modal>
  )
}

export function Photo({ ad, variant = '', decorative = false }: { ad: Ad; variant?: string; decorative?: boolean }) {
  return (
    <span
      className={'mo-photo ' + variant}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ad.product}
    >
      <span style={{ backgroundPosition: (ad.tile % 3) * 50 + '% ' + Math.floor(ad.tile / 3) * 100 + '%' }} />
    </span>
  )
}
export function Head({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mo-head">
      <div>
        <h1>{title}</h1>
        {lead && <p className="ds-lead">{lead}</p>}
      </div>
      {children}
    </div>
  )
}
export function Row({
  icon: Icon,
  thumb,
  title,
  sub,
  end,
  href,
  onClick,
  current,
  label,
}: {
  icon?: LucideIcon
  thumb?: ReactNode
  title: ReactNode
  sub?: ReactNode
  end?: ReactNode
  href?: string
  onClick?: () => void
  current?: boolean
  label?: string
}) {
  const body = (
    <>
      {thumb}
      {Icon && <Icon />}
      <span className="mo-row-label">
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {end}
      {(href || onClick) && <ChevronRight />}
    </>
  )
  const props = { className: 'dsx-row mo-row', 'data-current': current, 'aria-label': label }
  if (href)
    return (
      <a {...props} href={href} onClick={onClick}>
        {body}
      </a>
    )
  return onClick ? (
    <button type="button" {...props} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div {...props}>{body}</div>
  )
}

export function Select<T extends string>({
  label,
  value,
  options,
  onSelect,
}: {
  label: string
  value: T
  options: readonly (T | readonly [T, string])[]
  onSelect: (value: T) => void
}) {
  return (
    <label className="ds-select">
      <select className="ds-button" aria-label={label} value={value} onChange={(e) => onSelect(e.target.value as T)}>
        {options.map((item) => {
          const [id, title] = typeof item === 'string' ? [item, item] : item
          return (
            <option key={id} value={id}>
              {title}
            </option>
          )
        })}
      </select>
      <ChevronDown />
    </label>
  )
}

export function Filter({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="ds-filter">
      <Search />
      <input
        aria-label={label}
        type="search"
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
export function Facts({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="mo-facts">
      {items.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function RefRow({ doc }: { doc: string }) {
  const m = method(doc)
  const { open } = useDemo()
  return (
    <Row
      title={m.title}
      sub={fronts[m.front] + ' · ' + version(m) + ' · ' + m.status}
      icon={FileText}
      onClick={() => open({ kind: 'doc', key: doc })}
    />
  )
}
export function SourceRow({ source }: { source: SourceKey }) {
  const { state, open } = useDemo()
  const item = sources(state)[source]
  return (
    <Row
      title={item.title}
      sub={item.status + ' · ' + item.time}
      onClick={() => open({ kind: 'source', key: source })}
    />
  )
}
export function Ask({ id, doc, label = 'Perguntar ao assistente' }: { id?: CaseId; doc?: string; label?: string }) {
  const { open } = useDemo()
  return (
    <button className="ds-button" onClick={() => open({ kind: 'ask', id, doc })}>
      <Sparkles />
      {label}
    </button>
  )
}
export function Jump({ path, children }: { path: string; children: ReactNode }) {
  const { clear } = useDemo()
  return (
    <a className="ds-button is-ghost" href={link(path)} onClick={clear}>
      {children} <ArrowRight />
    </a>
  )
}
export function History({ id, limit }: { id?: CaseId; limit?: number }) {
  const { state } = useDemo()
  const entries = state.events.filter((e) => !id || e.id === id).slice(0, limit)
  if (!entries.length) return null
  return (
    <section className="ds-section">
      <h2>{id ? 'Histórico da decisão' : 'Atividade da sessão'}</h2>
      <div className="mo-history">
        {entries.map((entry, i) => (
          <details key={state.events.length - i}>
            <summary>
              <ChevronRight />
              <span>
                {entry.title}
                {!id && entry.id && <small> · {cases[entry.id].short}</small>}
              </span>
            </summary>
            <p>{entry.detail}</p>
            {!id && (entry.id || entry.link) && (
              <Jump path={entry.id ? 'decisoes/' + entry.id : entry.link!}>Retomar</Jump>
            )}
          </details>
        ))}
      </div>
    </section>
  )
}
