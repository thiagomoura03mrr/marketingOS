import type { EvidenceRow } from './answers'

// The spelling comes from Notion. Only convert exact, comparable values for the axis.
export function chartValues(row: EvidenceRow, columns: string[]) {
  if (row.cells.length !== columns.length || columns.length < 2) return
  let unit: string | undefined
  const data = []
  for (const [index, display] of row.cells.entries()) {
    const match = display.trim().match(/^(R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?\s*(%|x)?$/i)
    if (!match || (match[1] && match[4])) return
    const next = match[1] ? 'BRL' : (match[4] ?? '').toLowerCase()
    if (unit !== undefined && unit !== next) return
    unit = next
    const value = Number(match[2].replaceAll('.', '') + (match[3] ?? '').replace(',', '.'))
    if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return
    data.push({ key: columns[index], label: columns[index], display, value })
  }
  return data
}

export const pendingCell = (text: string) => /^[?❓]+$/u.test(text.trim())
export const tableValue = (text: string) => (pendingCell(text) ? 'A definir' : text)
