import { useState } from 'react'
import { useControl } from './navigation'
import {
  ArrowRight,
  ChartNoAxesCombined,
  ChevronRight,
  Clock3,
  FileText,
  GalleryHorizontalEnd,
  Mail,
  MessageCircle,
  NotebookPen,
  Radio,
  Sparkles,
} from 'lucide-react'
import Analysis, { decimal, metrics, money, months, series, target } from '../design-system/preview/Analysis'
import { decisionLink, link } from './catalog'
import {
  active,
  ads,
  amount,
  campaignSpend,
  cases,
  diagnosis,
  distribution,
  fronts,
  norm,
  number,
  percent,
  priority,
  statuses,
  units,
  type CaseId,
  type Status,
} from './model'
import { Facts, Filter, Head, History, Jump, Photo, Row, Select, Sheet, SourceRow, useDemo } from './ui'

const symbols = {
  conceitos: GalleryHorizontalEnd,
  vencedor: ChartNoAxesCombined,
  frequencia: Radio,
  crm: Mail,
  cro: ChartNoAxesCombined,
}
export function CaseRow({ id, brief = false }: { id: CaseId; brief?: boolean }) {
  const { state } = useDemo()
  const item = cases[id]
  const entry = state.decisions[id]
  const Icon = symbols[id]
  const sub =
    entry.status === 'later'
      ? 'Retomar em ' + entry.resume?.split('-').reverse().join('/')
      : entry.status === 'skipped'
        ? entry.reason
        : (entry.resolution?.conclusion ??
          (entry.task ? entry.task.owner + ' · ' + entry.task.title : diagnosis(state, id)))
  return (
    <a className="mo-case-row" href={decisionLink(id)}>
      {brief && <Icon />}
      <span>
        {!brief && (
          <small>
            {fronts[item.front]} · {item.object}
          </small>
        )}
        {item.title}
        <span className="mo-note">{sub}</span>
      </span>
      {(!brief || entry.status === 'draft') && <span className="ds-badge">{statuses[entry.status]}</span>}
      <ChevronRight />
    </a>
  )
}

export function Today() {
  const { state, open } = useDemo()
  const [question, setQuestion] = useState('')
  const order = priority(state)
  const queue = order.filter((id) => active(state.decisions[id].status))
  const d = distribution(state.labels)
  const pendingTasks = order.filter((id) => ['approved', 'later'].includes(state.decisions[id].status))
  const change = series[11].roas / target - 1
  return (
    <>
      <div className="mo-date">Sexta-feira, 18 de dezembro de 2026</div>
      <Head
        title="Oi, Thiago"
        lead={
          <>
            O ROAS de dezembro está{' '}
            <a className="mo-up" href={link('resultados')}>
              {percent(change)} acima da meta
            </a>
            .{' '}
            {queue.length
              ? units(queue.length, 'decisão precisa', 'decisões precisam') + ' da sua atenção.'
              : 'Você revisou todas as decisões de hoje.'}
          </>
        }
      />
      <div className="ds-editorial mo-today">
        <section>
          <div className="ds-heading">
            <h2>Para decidir</h2>
            <Jump path="decisoes">Ver todas</Jump>
          </div>
          {queue.slice(0, 4).map((id) => (
            <CaseRow key={id} id={id} brief />
          ))}
          {!queue.length && (
            <div className="mo-empty">
              <NotebookPen />
              <p>Fila revisada. Confira os retornos e o histórico.</p>
              <Jump path="decisoes">Retomar decisões</Jump>
            </div>
          )}
        </section>
        <a href={link('criativos')} className="ds-feature mo-feature">
          <Photo ad={ads[0]} variant="is-cover" />
          <div>
            <h2>Natal em prata</h2>
            <p>
              {!state.complete
                ? 'A coleta de anúncios ficou incompleta.'
                : 'Presente responde por ' +
                  percent(d.min) +
                  ' dos ' +
                  amount(campaignSpend) +
                  ' investidos. ' +
                  (d.unknown
                    ? 'Falta classificar ' + percent(d.unknown / campaignSpend) + ' da verba.'
                    : 'Todas as peças foram revisadas.')}
            </p>
            <span>
              Explorar criativos <ArrowRight />
            </span>
          </div>
        </a>
      </div>
      {pendingTasks.length > 0 && (
        <section className="ds-section">
          <h2>Próximos retornos</h2>
          {pendingTasks.map((id) => (
            <CaseRow id={id} key={id} />
          ))}
        </section>
      )}
      <section className="ds-section mo-question">
        <div className="ds-heading">
          <h2>Pergunte sobre a operação</h2>
          <Jump path="assistente">Assistente</Jump>
        </div>
        <form
          className="ds-filter"
          onSubmit={(e) => {
            e.preventDefault()
            open({ kind: 'ask', question: question.trim() })
            setQuestion('')
          }}
        >
          <Sparkles />
          <input
            aria-label="Pergunte sobre a operação"
            placeholder="O que falta para escalar o A12?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button className="ds-button is-icon" aria-label="Fazer pergunta">
            <ArrowRight />
          </button>
        </form>
        <div className="mo-tools">
          {['Como está a verba de Natal?', 'O A12 é vencedor?', 'Quem entra no CRM?'].map((q) => (
            <button className="ds-chip" key={q} onClick={() => open({ kind: 'ask', question: q })}>
              {q}
            </button>
          ))}
        </div>
      </section>
      <History limit={3} />
      <section className="ds-section">
        <h2>De onde vêm as decisões</h2>
        <div className="dsx-card mo-list">
          <Row
            icon={MessageCircle}
            title="Revisão de mídia e oferta"
            sub="Reunião · 18 dez · 3 trechos"
            href={link('reunioes/midia')}
          />
          <Row
            icon={FileText}
            title="Metas, KPIs e fonte da verdade"
            sub="Meta Ads · M04 v2 · Aprovado"
            onClick={() => open({ kind: 'doc', key: 'm04' })}
          />
          <Row
            icon={Clock3}
            title="Cobertura das fontes"
            sub="Consultar atualização, recortes e dados que faltam"
            href={link('fontes')}
          />
        </div>
      </section>
    </>
  )
}

const groups: Record<string, Status[]> = {
  'Para decidir': ['open', 'draft'],
  'A medir': ['approved'],
  Adiadas: ['later'],
  Histórico: ['closed', 'skipped'],
}
export function Decisions() {
  const { state } = useDemo()
  const [query, setQuery] = useControl<string>('search', '')
  const [filter, setFilter] = useControl<string>('stage', 'Todas')
  const all = priority(state)
  const ids = all.filter(
    (id) =>
      (filter === 'Todas' || groups[filter].includes(state.decisions[id].status)) &&
      norm(
        [
          cases[id].title,
          cases[id].object,
          fronts[cases[id].front],
          cases[id].short,
          state.decisions[id].task?.title,
          state.decisions[id].task?.owner,
        ].join(' '),
      ).includes(norm(query)),
  )
  return (
    <>
      <Head title="Decisões" lead="Da primeira dúvida até a revisão do resultado." />
      <div className="mo-tools">
        <Filter label="Buscar decisão" value={query} onChange={setQuery} />
        <Select
          label="Etapa da decisão"
          options={['Todas', ...Object.keys(groups)]}
          value={filter}
          onSelect={setFilter}
        />
      </div>
      {Object.entries(groups).map(([label, states]) => {
        const items = ids.filter((id) => states.includes(state.decisions[id].status))
        if (!items.length) return null
        return (
          <section className="ds-section" key={label}>
            <h2>
              {label} <small>{items.length}</small>
            </h2>
            {items.map((id) => (
              <CaseRow id={id} key={id} />
            ))}
          </section>
        )
      })}
      {!ids.length && (
        <div className="mo-empty">
          <p>Nenhuma decisão nesta seleção.</p>
          <button
            className="ds-button"
            onClick={() => {
              setFilter('Todas')
              setQuery('')
            }}
          >
            Mostrar todas
          </button>
        </div>
      )}
      {filter === 'Todas' && !query && <History />}
    </>
  )
}

export function Results({
  month,
  setMonth,
  masked,
}: {
  month: number
  setMonth: (n: number) => void
  masked: boolean
}) {
  const { open } = useDemo()
  return (
    <>
      <Analysis
        month={month}
        setMonth={setMonth}
        masked={masked}
        onMetric={masked ? undefined : (key) => open({ kind: 'metric', key, month })}
      />
      <section className="ds-section">
        <h2>Como ler os números</h2>
        <p className="mo-text">
          Atribuição exclusiva por pedido. A meta de {target}× é ilustrativa. O BP da Murano ainda está fora deste
          recorte.
        </p>
        <SourceRow source="dashboard" />
        {month === 11 && (
          <Row
            title="Explorar a campanha de Natal"
            sub="Outro recorte · só Conta 04 · 4 a 17 dez · atribuição Meta"
            thumb={<Photo ad={ads[0]} decorative variant="is-small" />}
            href={link('criativos')}
          />
        )}
      </section>
    </>
  )
}
const definitions: Record<string, string> = {
  revenue: 'Soma da receita atribuída aos pedidos elegíveis. Cada pedido pertence a um único canal neste relatório.',
  spend: 'Soma do investimento de Meta Ads, Google Ads e TikTok Ads no período selecionado.',
  orders:
    'Pedidos atribuídos uma única vez ao canal de origem. O total da loja pode incluir pedidos fora deste recorte.',
  roas: 'Receita atribuída dividida pelo investimento de mídia no mesmo período. A meta mensal ilustrativa é de 4×.',
}
export function Metric({ metric, month }: { metric: string; month: number }) {
  const [key, label, format] = metrics.find((m) => m[0] === metric)!
  const values = series[month]
  return (
    <Sheet title={label}>
      <p className="mo-note">{month === 11 ? '1 a 18 de dezembro' : months[month]} de 2026 · Atribuição exclusiva</p>
      <h2>{format(values[key])}</h2>
      <p>{definitions[key]}</p>
      <Facts
        items={[
          ['Receita atribuída', money.format(values.revenue)],
          ['Investimento', money.format(values.spend)],
          ['Pedidos', number(values.orders)],
          ['ROAS', decimal.format(values.roas) + '×'],
        ]}
      />
      <p className="mo-note">
        A campanha de Natal usa um recorte de anúncios do Meta. Somar os dois modelos pode duplicar pedidos.
      </p>
      <SourceRow source="dashboard" />
    </Sheet>
  )
}
