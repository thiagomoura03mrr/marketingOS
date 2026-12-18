import { useLayoutEffect, useRef, type ReactNode, type MouseEvent } from 'react'
import { ChevronRight, Eye, EyeOff, PanelLeftClose, Search, X } from 'lucide-react'

const labels = ['0%', '50%', '100%', '150%']
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type MediaSummary = {
  label: string
  period: string
  revenue: number
  spend: number
  orders: number
  roas: number
  target: number
}

// This component never loads data or chooses a reporting period. Only a caller
// with a report may supply numbers and links to drill into.
export function SidebarMetrics({ masked, report, href }: {
  masked: boolean
  report?: MediaSummary
  href?: string
}) {
  const media = [
    [report && money.format(report.spend), 'Investimento'],
    [report && report.orders.toLocaleString('pt-BR'), 'Pedidos'],
    [report && decimal.format(report.roas) + '×', 'ROAS'],
    [report && report.orders > 0 ? money.format(report.spend / report.orders) : undefined, 'Custo por pedido'],
  ] as const
  const progress = report && report.target > 0 ? (report.roas / report.target) * 100 : undefined
  const Block = href ? 'a' : 'div'
  return (
    <section className="ds-snapshot" aria-label={report?.label ?? 'Indicadores de mídia'}
      data-below={progress === undefined || masked ? undefined : progress < 100}>
      <Block href={href}>
        <span className="ds-caption">
          Receita atribuída {href && <ChevronRight />}
          <small>{report?.period ?? 'Mídia não conectada'}</small>
        </span>
        <strong className="ds-revenue">{masked ? 'R$ ••••••' : report ? money.format(report.revenue) : '—'}</strong>
      </Block>
      <Block href={href}>
        <span className="ds-caption">Desempenho de mídia {href && <ChevronRight />}</span>
        <dl>
          {media.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{masked ? '••••' : value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </Block>
      <Block href={href}>
        <span className="ds-caption">Meta de ROAS {href && <ChevronRight />}</span>
        <span className="ds-progress">
          {masked ? '•••' : progress === undefined ? '—' : progress.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'}
          {report && <small>da meta de {decimal.format(report.target)}×</small>}
        </span>
        <span className="ds-track">
          {!masked && progress !== undefined && <span style={{ width: Math.min(progress / 1.5, 100) + '%' }} />}
        </span>
        <span className="ds-scale">
          {labels.map((label) => <small key={label}>{label}</small>)}
        </span>
      </Block>
    </section>
  )
}

export function Modal({
  label,
  close,
  children,
  drawer = false,
  className = '',
}: {
  label: string
  close: () => void
  children: ReactNode
  drawer?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    node
      .querySelector<HTMLInputElement>('input[type="search"], input[role="searchbox"]')
      ?.focus({ preventScroll: true })
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={['ds-modal', drawer && 'ds-drawer', className].filter(Boolean).join(' ')}
      aria-label={label}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {children}
    </dialog>
  )
}

export function Brand({
  href,
  searchLabel,
  onHome,
  close,
  search,
  masked,
  setMasked,
  collapse,
  mobile,
}: {
  href: string
  searchLabel: string
  onHome?: (event: MouseEvent<HTMLAnchorElement>) => void
  close: () => void
  search?: () => void
  masked: boolean
  setMasked: (value: boolean) => void
  collapse: () => void
  mobile: boolean
}) {
  const eyeLabel = masked ? 'Mostrar valores' : 'Ocultar valores'
  return (
    <div className="ds-brand">
      <a href={href} onClick={onHome ?? close}>
        <img src="/murano.svg" alt="" />
        Murano
      </a>
      <button className="ds-button is-icon" aria-label={searchLabel} title={search ? 'Buscar (⌘K)' : 'Busca indisponível'} disabled={!search} onClick={search}>
        <Search />
      </button>
      <button className="ds-button is-icon" aria-label={eyeLabel} title={eyeLabel} onClick={() => setMasked(!masked)}>
        {masked ? <EyeOff /> : <Eye />}
      </button>
      <button
        className="ds-button is-icon"
        aria-label="Recolher menu"
        title="Recolher menu"
        onClick={() => (mobile ? close() : collapse())}
      >
        {mobile ? <X /> : <PanelLeftClose />}
      </button>
    </div>
  )
}
