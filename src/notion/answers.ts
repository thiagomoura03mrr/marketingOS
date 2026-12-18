export type EvidenceRow = { id: string; label: string; cells: string[] }
export type EvidenceTable = { columns: string[]; rows: EvidenceRow[] }

/** An exact, visible passage from one version of an imported Notion page. */
export type Evidence = {
  id: string
  docId: string
  title: string
  version: number
  heading: string
  quote: string
  warnings: string[]
  hits: number
  total: number
  table?: EvidenceTable
}

/** Reader-facing explanation tied to excerpts from exactly one document. */
export type DocumentInsight = {
  sourceIds: string[]
  summary: string
  relevance: string
}

type CitedText = { text: string; sourceIds: string[] }

/** Views refer exclusively to the evidence of their own turn. */
export type KnowledgeVisual =
  | { kind: 'comparison'; sourceId: string; rowIds: string[]; mode: 'chart' | 'table' }
  | { kind: 'guide'; title: string; sourceIds: string[]; contextIds: string[]; localSummary?: boolean }

export type MaterialAnswer = {
  evidence: Evidence[]
  claims: CitedText[]
  insights?: DocumentInsight[]
  synthesis?: CitedText
  model: string | null
  notice?: string
  visual?: KnowledgeVisual
}
