import { useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CornerDownRight, Info } from 'lucide-react'
import './analysis.css'

export const target = 4
export const months = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const channels = [
  ['Meta Ads', 'Prospecção', 'Remarketing'],
  ['Google Ads', 'Pesquisa', 'Shopping'],
  ['TikTok Ads', 'Descoberta', 'Conversão'],
]

// Um cenário fictício de 2026. Cada campanha traz investimento, receita atribuída e pedidos.
// Os pedidos têm atribuição exclusiva. Dezembro inclui somente os primeiros 18 dias.
const campaigns = [
  [[21400, 59008, 198], [8200, 47052, 158], [12600, 68142, 242], [7900, 22200, 79], [4900, 10028, 38], [1400, 5200, 16]],
  [[18000, 48867, 165], [7100, 39750, 128], [9800, 47732, 175], [6200, 16042, 60], [3900, 7124, 25], [1200, 3800, 14]],
  [[23800, 73820, 260], [8300, 49342, 170], [11900, 61325, 211], [8300, 24600, 92], [5600, 13022, 46], [1500, 5500, 19]],
  [[21500, 87020, 308], [8700, 56550, 196], [10600, 66780, 230], [8100, 30114, 106], [5100, 12853, 46], [1300, 5100, 17]],
  [[28900, 129410, 465], [10700, 85600, 296], [14300, 92950, 325], [9100, 32760, 121], [6800, 16210, 59], [2000, 8700, 32]],
  [[31400, 108630, 378], [10500, 67200, 236], [12400, 70500, 245], [9300, 34640, 119], [6900, 16850, 62], [2200, 8100, 29]],
  [[23400, 61000, 221], [8200, 39770, 138], [10800, 47890, 164], [8300, 23220, 88], [5100, 10210, 38], [1500, 5300, 18]],
  [[23800, 67280, 241], [8900, 48750, 171], [11000, 52010, 174], [8400, 24200, 89], [5700, 12020, 42], [1600, 5640, 19]],
  [[27200, 89216, 314], [9300, 59420, 206], [12200, 70614, 243], [9100, 32280, 111], [6100, 14090, 50], [2100, 7290, 26]],
  [[28500, 87040, 307], [9800, 53148, 184], [12700, 60960, 217], [9900, 31950, 112], [7400, 14511, 52], [2200, 7410, 26]],
  [[46500, 210425, 784], [17200, 136850, 509], [20100, 151480, 552], [15200, 73260, 285], [10800, 32412, 124], [3400, 13850, 50]],
  [[22600, 72320, 251], [8800, 51940, 187], [9100, 58240, 204], [6300, 22815, 83], [4600, 11270, 41], [1800, 6583, 24]],
]
function totals(rows: number[][]) {
  const sum = (i: number) => rows.reduce((n, row) => n + row[i], 0)
  const spend = sum(0)
  const revenue = sum(1)
  return { spend, revenue, orders: sum(2), roas: revenue / spend }
}

export const series = campaigns.map(totals)
const maxGap = Math.max(...series.map(({ roas }) => Math.abs(roas / target - 1)))
export const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
export const metrics = [
  ['revenue', 'Receita atribuída', money.format],
  ['spend', 'Investimento', money.format],
  ['orders', 'Pedidos', new Intl.NumberFormat('pt-BR').format],
  ['roas', 'ROAS', (n: number) => decimal.format(n) + '×'],
] as const

export function Sparkline({ data, index }: { data: number[]; index: number }) {
  const min = Math.min(...data)
  const interval = Math.max(...data) - min || 1
  const points = data.map((value, i) => [3 + (134 * i) / (data.length - 1), 38 - (value - min) * 34 / interval])
  return (
    <svg aria-hidden="true" viewBox="0 0 140 42" preserveAspectRatio="none">
      <polygon points={`3,42 ${points.join(' ')} 137,42`} fill="currentColor" opacity=".1" />
      <path d={`M 3 ${points[index][1]} H 137`} stroke="currentColor" strokeDasharray="3 3" opacity=".55" />
      <polyline points={points.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx={points[index][0]} cy={points[index][1]} r="2.6" fill="currentColor" />
    </svg>
  )
}

export default function Analysis({ masked, month, setMonth, onMetric }: {
  masked: boolean; month: number; setMonth: (month: number) => void; onMetric?: (key: string) => void
}) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const summary = series[month]
  const groups = channels.map(([name, ...names], i) => {
    const rows = campaigns[month].slice(i * 2, i * 2 + 2)
    const children = rows.map((row, j) => ({ name: names[j], ...totals([row]) }))
    return { name, children, ...totals(rows) }
  })
  const best = groups.reduce((a, b) => a.roas > b.roas ? a : b)
  const lowest = groups.reduce((a, b) => a.roas < b.roas ? a : b)
  const worst = lowest.children.reduce((a, b) => a.roas < b.roas ? a : b)
  const current = month === months.length - 1
  const gap = summary.roas / target - 1
  const amount = (value: number) => masked ? 'R$ ••••••' : money.format(value)
  const ratio = (n: number) => masked ? '••••' : decimal.format(n) + '×'
  const cells = (item: typeof summary) => {
    const share = masked ? '•••' : percent.format(item.spend / summary.spend)
    return (
      <>
        <td>{share}</td>
        <td>{amount(item.spend)}<small>{amount(item.revenue)}</small></td>
        <td>{amount(item.revenue)}</td>
        <td>{ratio(item.roas)}<small>{share}</small></td>
      </>
    )
  }

  return (
    <article className="dsa-report" data-masked={masked}>
      <div className="dsa-period">
        <button className="ds-button is-ghost is-icon" aria-label="Mês anterior" disabled={month === 0}
          onClick={() => setMonth(month - 1)}><ChevronLeft /></button>
        <span aria-live="polite">{months[month]} de 2026</span>
        <button className="ds-button is-ghost is-icon" aria-label="Próximo mês" disabled={current}
          onClick={() => setMonth(month + 1)}><ChevronRight /></button>
      </div>
      <div className="dsa-plot" role="group" aria-label={`ROAS em relação à meta mensal de ${target}×`}>
        {series.map(({ roas }, i) => {
          const delta = roas / target - 1
          const label = months[i] + (masked ? '' : ` · ROAS ${ratio(roas)} · ${percent.format(delta)} em relação à meta`)
          return (
            <button key={months[i]} aria-label={label} title={label} aria-pressed={i === month} onClick={() => setMonth(i)}>
              <span className="dsa-axis">
                {!masked && <i data-positive={delta >= 0} style={{ height: Math.abs(delta) / maxGap * 50 + '%' }} />}
              </span>
              <span>{months[i][0]}<span className="dsa-label">{months[i].slice(1, 3)}</span></span>
            </button>
          )
        })}
      </div>
      <h1>Análise de mídia</h1>
      <div className="dsa-caption">
        {current ? '1 a 18 de dezembro de 2026' : months[month] + ' de 2026'}
        <span className="ds-badge">{current ? 'Em andamento' : 'Encerrado'}</span>
      </div>
      <ul className="dsa-insights">
        <li>O ROAS ficou {masked ? '•••' : percent.format(Math.abs(gap))} {gap > 0 ? 'acima' : 'abaixo'} da meta de {target}×.</li>
        <li>{best.name} teve o maior retorno, com {amount(best.roas)} por real investido.</li>
      </ul>
      <dl className="dsa-kpis">
        {metrics.map(([key, label, format]) => (
          <div key={key}>
            <dt>{onMetric ? <button className="dsa-explain" onClick={() => onMetric(key)}>{label}<Info /></button> : label}</dt>
            <dd>
              {masked ? '••••••' : format(summary[key])}
              {!masked && <Sparkline data={series.map(item => item[key])} index={month} />}
            </dd>
          </div>
        ))}
      </dl>
      <div className="dsa-notice">
        <div>
          <p>{lowest.name} ficou abaixo da meta</p>
          <span>A campanha de {worst.name.toLowerCase()} teve ROAS de {ratio(worst.roas)}.</span>
        </div>
        <button className="ds-button is-primary" onClick={() => {
          const index = groups.indexOf(lowest)
          setExpanded(index)
          buttons.current[index]?.focus({ preventScroll: true })
          buttons.current[index]?.scrollIntoView({ block: 'center' })
        }}>Ver campanha</button>
      </div>
      <h2>Investimento por canal</h2>
      <div className="dsa-breakdown">
        <span>{months[month]} de 2026</span>
        {amount(summary.spend)}
      </div>
      {!masked && (
        <div className="dsa-distribution" aria-hidden="true">
          {groups.map(group => <i key={group.name} style={{ flex: group.spend }} />)}
        </div>
      )}
      <div className="dsa-table">
        <table aria-label="Resultados por canal e campanha">
          <thead><tr>
            <th scope="col">Canal</th><th scope="col">% do total</th>
            <th scope="col">Investimento<small>Receita</small></th>
            <th scope="col">Receita</th><th scope="col">ROAS<small>% do total</small></th>
          </tr></thead>
          {groups.map((group, i) => (
            <tbody key={group.name}>
              <tr data-expanded={expanded === i}>
                <th scope="row">
                  <button ref={node => { buttons.current[i] = node }} aria-expanded={expanded === i}
                    onClick={() => setExpanded(expanded === i ? null : i)}>
                    <i />{group.name}{expanded === i ? <ChevronDown /> : <ChevronRight />}
                  </button>
                </th>
                {cells(group)}
              </tr>
              {expanded === i && group.children.map(child => (
                <tr key={child.name} className="dsa-child">
                  <th scope="row"><span><CornerDownRight />{child.name}</span></th>
                  {cells(child)}
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot><tr><th scope="row">Total</th>{cells(summary)}</tr></tfoot>
        </table>
      </div>
    </article>
  )
}
