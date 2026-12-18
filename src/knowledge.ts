import type { NotionColor, MethodOverview } from './notion/types.ts'

// Keep source identities independent of labels, grouping choices and canvas coordinates.
export type FieldValue = { id: string; name: string; color?: NotionColor }
export type KnowledgeFields = Record<string, FieldValue[]>
export type KnowledgeProperty = {
  id: string
  dataSourceId?: string
  name: string
  type: string
  options?: FieldValue[]
  role?: 'area' | 'fronts' | 'layer' | 'status' | 'owners' | 'tags' | 'title' | 'verification'
}
export type KnowledgeView = {
  id: string
  name: string
  levels: string[]
  groupOrder?: Record<string, 'ascending' | 'descending'>
  /** Ordered, scope-filtered page IDs when Notion filters or sorts the view. */
  pageIds?: string[]
  warning?: string
}
export type KnowledgeCatalog = {
  properties: KnowledgeProperty[]
  views: KnowledgeView[]
  warning?: string
}
export type KnowledgeLink = {
  from: string
  to: string
  type: string
  origin: 'relation' | 'reference' | 'code'
  propertyId?: string
}
export type KnowledgeCard = MethodOverview & { kind: 'card'; reference?: boolean }
export type KnowledgeGroup = {
  kind: 'group'
  key: string
  name: string
  label: string
  role?: 'area' | 'front' | 'root'
  sourceId?: string
  children: (KnowledgeGroup | KnowledgeCard)[]
  preserveOrder?: boolean
  methodology?: boolean
  layerColors?: Record<string, NotionColor>
}
