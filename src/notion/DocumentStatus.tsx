import { statusTone } from './status'
import type { Source } from './types'

export function DocumentStatus({ source, previous = false }: { source: Source; previous?: boolean }) {
  const name = source.status.trim()
  const color = previous ? undefined : 'var(--notion-status-' + statusTone(source) + ')'
  return (
    <span className="status ns-status" style={{ color }} data-status={previous ? undefined : name}
      title="Status da propriedade no Notion">
      <i />
      {name || 'Sem status'}
    </span>
  )
}
