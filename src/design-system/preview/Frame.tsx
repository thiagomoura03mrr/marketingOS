import { SidebarMetrics } from '../Frame'
import { link } from './catalog'
import { months, series, target } from './Analysis'

export { Brand, Modal } from '../Frame'

// Only the catalog and the demo use the sample media series.
export function MediaSnapshot({ masked, month, href = link('analise') }: {
  masked: boolean
  month: number
  href?: string
}) {
  return (
    <SidebarMetrics
      masked={masked}
      href={href}
      report={{
        ...series[month],
        target,
        label: 'Resultados de exemplo de ' + months[month],
        period: months[month].slice(0, 3) + ' 2026 · Exemplo',
      }}
    />
  )
}
