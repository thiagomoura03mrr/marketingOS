import type { KnowledgeCatalog, KnowledgeFields, KnowledgeLink } from '../knowledge.ts'

export const databaseId = 'a90ac3305237820987eb01030a6ef739'
export const allowedLayers = ['Metodologia', 'Governança', 'Rotina'] as const
export function allowedLayer(value: unknown) {
  if (typeof value !== 'string') return
  const name = value.trim().normalize('NFC').toLowerCase()
  return allowedLayers.find((layer) => layer.toLowerCase() === name)
}
export const baseUrl =
  'https://app.notion.com/p/murano-joias/' + databaseId + '?v=31eac33052378201a219081b1ad4dfa0'

export type Snippet = { heading: string; text: string }
export const notionColors = [
  'default', 'gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red',
] as const
export type NotionColor = (typeof notionColors)[number]
export type Source = {
  id: string
  fields?: KnowledgeFields
  snippets?: Snippet[]
  title: string
  url: string
  area: string[]
  fronts: string[]
  status: string
  statusColor?: NotionColor
  layer: string
  tags: string[]
  owners: string[]
  verification: string
  lastEdited: string
  warnings: string[]
  version: number
  active: boolean
  importedAt: string
}
export type NotionDocument = Source & {
  markdown: string
  versions: { version: number; importedAt: string }[]
  images: Record<string, string>
}
export type MethodOverview = {
  id: string
  code: string
  name: string
  summary: string
  related: string[]
}
export type MethodMap = {
  methods: MethodOverview[]
  excerpts: Record<string, NonNullable<Source['snippets']>>
  catalog?: KnowledgeCatalog
  links?: KnowledgeLink[]
  sources?: Source[]
}
export type Report = { at: string; added: number; updated: number; unchanged: number; removed: number }
export type SyncState = {
  layers?: string[]
  credential: 'env' | 'missing'
  progress: { stage: 'pages' | 'images'; completed: number; total: number } | null
  error: string | null
  report: Report | null
}
export function historical(s: Pick<Source, 'active' | 'status'>) {
  return !s.active || /arquiv|migrado/i.test(s.status)
}
