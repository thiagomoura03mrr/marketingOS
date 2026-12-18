import { useState } from 'react'
import { ArrowUpRight, ChartColumn, FileText, Table2 } from 'lucide-react'
import { Accordion } from '../arc/accordion'
import { Alert } from '../arc/alert'
import { BarChart } from '../arc/bar-chart'
import { Button } from '../arc/button'
import { Badge } from '../arc/feedback'
import SegmentedControl from '../arc/segmented-control'
import { Select } from '../arc/select'
import { SortableDataTable } from '../arc/sortable-data-table'
import type { Evidence, EvidenceRow, KnowledgeVisual as View, MaterialAnswer } from './answers'
import { chartValues, pendingCell, tableValue } from './visual-values'
import './knowledge-visual.css'

type Open = (id: string, quote?: string) => void

function Comparison({
  source,
  visual,
  open,
}: {
  source: Evidence
  visual: Extract<View, { kind: 'comparison' }>
  open: Open
}) {
  const table = source.table!
  const rows = visual.rowIds.map((id) => table.rows.find((r) => r.id === id)!)
  const first = rows.find((row) => chartValues(row, table.columns))
  const [mode, setMode] = useState<string>(first ? visual.mode : 'table')
  const [metric, select] = useState(first?.id ?? rows[0].id)
  const row = rows.find((r) => r.id === metric)!
  const data = chartValues(row, table.columns)
  const title = /^(Regras e critérios|Início do documento)$/i.test(source.heading)
    ? source.title.replace(/^M\d+\s+/, '')
    : source.heading
  const pending = rows.filter((r) => r.cells.some(pendingCell))
  const openRow = (r: EvidenceRow) => open(source.id, [r.label, ...r.cells].join(' '))
  const gridRows = mode === 'table' ? rows : [row]
  const unitLabel = table.columns.length === 2 ? 'Comparação' : 'Tabela'
  return (
    <>
      <div className="visual-heading">
        <h3>{title}</h3>
        {first && (
          <SegmentedControl
            label="Formato da visualização"
            value={mode}
            onValueChange={setMode}
            options={[
              {
                value: 'chart',
                label: (
                  <>
                    <ChartColumn />
                    Gráfico
                  </>
                ),
              },
              {
                value: 'table',
                label: (
                  <>
                    <Table2 />
                    Tabela
                  </>
                ),
              },
            ]}
          />
        )}
      </div>
      {mode === 'chart' &&
        (rows.length > 1 ? (
          <Select
            label="Métrica"
            className="visual-metric"
            options={rows.map((r) => ({ label: r.label, value: r.id }))}
            value={metric}
            onValueChange={select}
          />
        ) : (
          <div className="visual-row-title">{row.label}</div>
        ))}
      {mode === 'chart' && data ? (
        <BarChart label={row.label} data={data} onSelect={() => openRow(row)} />
      ) : (
        <SortableDataTable
          caption={unitLabel + ' · ' + title}
          columns={table.columns}
          rowHeader={source.quote.split(table.columns.join(' '))[0].trim() || 'Grupo'}
          rows={gridRows.map((r) => ({ ...r, cells: r.cells.map(tableValue) }))}
          onRow={(id) => openRow(rows.find((r) => r.id === id)!)}
        />
      )}
      {pending.length > 0 && (
        <Alert tone="warning">A definir · {pending.map((r) => r.label).join(' · ')}</Alert>
      )}
      <Button
        className="visual-source"
        aria-label={mode === 'chart' ? 'Abrir linha de ' + row.label : 'Abrir tabela de ' + source.title}
        onClick={() => (mode === 'chart' ? openRow(row) : open(source.id))}
      >
        <FileText size={14} />
        <span>
          {source.title} · v{source.version}
        </span>
        <ArrowUpRight size={14} />
      </Button>
    </>
  )
}

function Guide({
  visual,
  answer,
  open,
}: {
  visual: Extract<View, { kind: 'guide' }>
  answer: MaterialAnswer
  open: Open
}) {
  const sections = new Map<string, Evidence[]>()
  const linked = [...visual.sourceIds, ...visual.contextIds].map(
    (id) => answer.evidence.find((s) => s.id === id)!,
  )
  for (const source of linked) {
    const key = source.docId + '-' + source.heading
    const entries = sections.get(key) ?? []
    entries.push(source)
    sections.set(key, entries)
  }
  const items = Array.from(sections.values(), (entries) => {
    const head = entries[0]
    const code = head.title.match(/^[A-Z]+-?\d+\b/)?.[0]
    return {
      title: (
        <span className="visual-section">
          {code && <Badge>{code}</Badge>}
          {head.heading}
        </span>
      ),
      content: entries.map((source) => (
        <div key={source.id} className="visual-passage">
          {visual.contextIds.includes(source.id) && <small>Contexto da mesma seção</small>}
          <blockquote>{source.quote}</blockquote>
          <Button className="visual-source" onClick={() => open(source.id)}>
            <FileText size={13} />
            <span>
              {source.title} · v{source.version}
            </span>
            <ArrowUpRight size={14} />
          </Button>
        </div>
      )),
    }
  })
  return (
    <>
      <div className="visual-heading">
        <h3>{visual.title}</h3>
      </div>
      {answer.claims.map((c, index) => (
        <div key={index} className="visual-conclusion">
          <p className="visual-summary">{c.text}</p>
          {visual.localSummary && (
            <div className="visual-links">
              <small>Comparação local</small>
              {c.sourceIds.map((id) => {
                const source = linked.find((item) => item.id === id)!
                return (
                  <Button
                    key={id}
                    className="source-link"
                    aria-label={'Conferir limite ou pendência em ' + source.title}
                    onClick={() => open(id)}
                  >
                    {source.title.split(' ')[0]} · v{source.version} <ArrowUpRight size={12} />
                  </Button>
                )
              })}
            </div>
          )}
        </div>
      ))}
      <Accordion items={items} defaultOpen={items.length > 2 ? -1 : 0} />
    </>
  )
}

export function KnowledgeVisual({ answer, open }: { answer: MaterialAnswer; open: Open }) {
  const visual = answer.visual
  if (!visual) return null
  return (
    <section
      className="knowledge-visual"
      aria-label={visual.kind === 'guide' ? 'Guia dos materiais' : 'Comparação dos materiais'}
    >
      {visual.kind === 'comparison' ? (
        <Comparison
          source={answer.evidence.find((s) => s.id === visual.sourceId)!}
          visual={visual}
          open={open}
        />
      ) : (
        <Guide answer={answer} visual={visual} open={open} />
      )}
    </section>
  )
}
