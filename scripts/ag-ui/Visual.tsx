import { useId, useState } from 'react'
import { ChartBar, ChevronDown, CircleDot, CircleHelp, FileText, Table2, TriangleAlert } from 'lucide-react'
import './visual.css'

type Row = { id: string; label: string; cells: string[] }
type Table = { columns: string[]; rows: Row[] }
type Source = {
  id: string
  title: string
  version: number
  heading: string
  quote: string
  warnings: string[]
  table?: Table
}

export type VisualAnswer = {
  kind: 'comparison' | 'guide' | 'text'
  title: string
  summary: string
  sources: Source[]
  rowIds: string[]
  items: Array<{ label: string; sourceIds: string[]; context?: boolean }>
}

// Preserve the source spelling. Parse only unambiguous, single values for bar lengths.
function amounts(cells: string[]) {
  const values: number[] = []
  let unit: string | undefined
  for (const cell of cells) {
    const match = cell.trim().match(/^(R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?\s*(%|x)?$/i)
    if (!match || (match[1] && match[4])) return
    const next = match[1] ? 'BRL' : (match[4] ?? '')
    if (unit !== undefined && next !== unit) return
    unit = next
    const value = Number(match[2].replace(/\./g, '') + (match[3] ?? '').replace(',', '.'))
    if (!Number.isFinite(value)) return
    values.push(value)
  }
  return values
}

function display(cell: string) {
  return /^[?❓]+$/u.test(cell.trim()) ? <span className="mv-pending">A definir</span> : cell || '—'
}

function sourceTable({ table, quote }: Source) {
  if (!table || table.columns.length !== table.rows[0]?.cells.length) return table
  // The first header (e.g. "Métrica") is not a series. Restore it from the original quote.
  const grid = [...table.columns, ...table.rows.flatMap((row) => [row.label, ...row.cells])].join(' ')
  const header = quote.endsWith(grid) ? quote.slice(0, -grid.length).trim() : ''
  return { ...table, columns: [header, ...table.columns] }
}

function Matrix({ table, selected, inspect }: {
  table: Table
  selected?: string
  inspect?: (row: Row) => void
}) {
  return (
    <table className="mv-matrix">
      <thead>
        <tr>{table.columns.map((name, i) => <th scope="col" key={i}>{name}</th>)}</tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.id} data-highlight={selected === row.id || undefined}>
            <th scope="row">
              {inspect ? (
                <button type="button" onClick={() => inspect(row)} aria-label={'Ver origem de ' + row.label}>
                  {row.label}
                </button>
              ) : row.label}
            </th>
            {row.cells.map((cell, i) => <td key={i}>{inspect ? display(cell) : cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Comparison({ table, rowIds, selected, select, inspect }: {
  table: Table
  rowIds: string[]
  selected: string
  select: (id: string) => void
  inspect: (row: Row) => void
}) {
  const [matrix, setMatrix] = useState(false)
  const rows = rowIds.flatMap((id) => table.rows.find((row) => row.id === id) ?? [])
  const row = rows.find((r) => r.id === selected) ?? rows[0]
  if (!row) return null
  const chartable = rows.some((r) => amounts(r.cells))
  const values = amounts(row.cells)
  const max = values ? Math.max(...values) : 0
  const headers = table.columns.slice(1)
  return (
    <section className="mv-chart" aria-label="Comparação">
      {chartable && (
        <div className="mv-tools">
          {matrix ? (
            <strong>{rows.length} {rows.length === 1 ? 'métrica' : 'métricas'}</strong>
          ) : rows.length === 1 ? <strong>{row.label}</strong> : (
            <label className="mv-picker">
              <select aria-label="Métrica" value={row.id} onChange={(e) => select(e.target.value)}>
                {rows.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </label>
          )}
          <div className="mv-modes" role="group" aria-label="Visualização">
            <button type="button" aria-pressed={!matrix} onClick={() => setMatrix(false)}>
              <ChartBar size={15} aria-hidden="true" /> Barras
            </button>
            <button type="button" aria-pressed={matrix} onClick={() => setMatrix(true)}>
              <Table2 size={15} aria-hidden="true" /> Tabela
            </button>
          </div>
        </div>
      )}
      {matrix || !chartable ? (
        <Matrix table={{ ...table, rows }} inspect={inspect} />
      ) : (
        <div className="mv-series" aria-live="polite">
          {row.cells.map((cell, i) => (
            <button className="mv-series-item" type="button" key={i} onClick={() => inspect(row)}
              title={'Ver origem de ' + row.label}>
              <span>{headers[i]}</span>
              <strong>{display(cell)}</strong>
              {values && (
                <span className="mv-track" aria-hidden="true">
                  <span style={{ width: (max ? values[i] / max * 100 : 0) + '%' }} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function Visual({ answer }: { answer: VisualAnswer }) {
  const { sources, kind, rowIds, items } = answer
  const [selected, select] = useState(rowIds[0])
  const [expanded, expand] = useState('')
  const id = useId()
  const table = kind === 'comparison' && sources[0] ? sourceTable(sources[0]) : undefined
  const warnings = [...new Set(sources.flatMap((s) => s.warnings))]
  function reveal(source: Source) {
    expand(source.id)
    requestAnimationFrame(() => {
      const block = document.getElementById(id + '-' + source.id)
      const focus = block?.querySelector('[data-highlight]') ?? block
      focus?.scrollIntoView({ block: 'nearest' })
    })
  }
  return (
    <article className="mv-visual" aria-labelledby={id + '-title'}>
      <h3 id={id + '-title'}>{answer.title}</h3>
      {kind === 'guide' ? (
        <details className="mv-summary">
          <summary>Ver síntese da IA</summary>
          <p>{answer.summary}</p>
        </details>
      ) : <p>{answer.summary}</p>}
      {table && (
        <Comparison table={table} rowIds={rowIds} selected={selected} select={select}
          inspect={(row) => { select(row.id); reveal(sources[0]) }} />
      )}
      {kind === 'guide' && (
        <ul className="mv-guide">
          {items.map((item, i) => (
            <li key={i} data-context={item.context}>
              {/❓|‼|pendên|a definir|a confirmar|em aberto|^definir\b/i.test(item.label)
                ? <CircleHelp size={16} aria-hidden="true" />
                : <CircleDot size={16} aria-hidden="true" />}
              <div>
                {item.context && !items[i - 1]?.context && <strong className="mv-extra">Contexto recuperado pela busca local</strong>}
                {item.label}{' '}
                {item.sourceIds.map((sourceId) => {
                  const n = sources.findIndex((s) => s.id === sourceId)
                  if (n < 0) return null
                  return (
                    <button key={sourceId} type="button" onClick={() => reveal(sources[n])}
                      aria-label={'Ver fonte ' + (n + 1) + ' de ' + item.label}
                      aria-controls={id + '-' + sourceId} aria-expanded={expanded === sourceId}>
                      {sources[n].title.match(/^M\d+\b/i)?.[0]} [{n + 1}]
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
      {warnings.map((warning) => (
        <div className="mv-warning" key={warning}>
          <TriangleAlert size={14} aria-hidden="true" /> {warning}
        </div>
      ))}
      {sources.map((source, i) => {
        const open = expanded === source.id
        const anchor = id + '-' + source.id
        const original = open && sourceTable(source)
        return (
          <section className="mv-source" key={source.id}>
            <button type="button" aria-expanded={open} aria-controls={anchor}
              onClick={() => open ? expand('') : reveal(source)}>
              <FileText size={16} aria-hidden="true" />
              <span>
                <strong>{sources.length > 1 ? '[' + (i + 1) + '] ' : ''}{source.title} · v{source.version}</strong>
                <small>{source.heading}</small>
              </span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            <div id={anchor} hidden={!open} className="mv-origin">
              {original ? (
                <Matrix table={original} selected={i === 0 && table ? selected : undefined} />
              ) : open && (
                <blockquote>{source.quote}</blockquote>
              )}
            </div>
          </section>
        )
      })}
    </article>
  )
}
