import { notionColors, type NotionColor, type Source } from './types'

export type Status = 'done' | 'review' | 'todo'

// Approved cards use the original neutral surfaces. Other colors fall back by name on older snapshots.
const STATUS = new Map<string, { base: Status; color?: NotionColor }>([
  ['Aprovado', { base: 'done' }],
  ['Rascunho', { base: 'review', color: 'yellow' }],
  ['Precisa de alteração', { base: 'review', color: 'pink' }],
  ['Proposta', { base: 'review', color: 'orange' }],
  ['A construir', { base: 'todo', color: 'gray' }],
])

export function statusBase(name: string): Status {
  return STATUS.get(name)?.base ?? 'todo'
}

export function statusTone({ status, statusColor }: Pick<Source, 'status' | 'statusColor'>) {
  if (status === 'Aprovado') return 'approved'
  if (statusColor && notionColors.includes(statusColor)) return statusColor
  return STATUS.get(status)?.color ?? 'default'
}
