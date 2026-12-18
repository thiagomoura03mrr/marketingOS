import { DocumentStatus } from './DocumentStatus'
import { useId } from 'react'
import { ChevronDown, ChevronRight, CircleAlert, FileText } from 'lucide-react'
import { kindIcons, Tip } from '../ui'
import type { documentGroups } from './documentGroups'
import type { Source } from './types'

const labels = { Metodologia: 'Metodologias', Governança: 'Governança', Rotina: 'Rotinas' }
const date = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

function DocumentRow({ page, onOpen }: { page: Source; onOpen: (id: string) => void }) {
  const edited = Date.parse(page.lastEdited)
  const code = page.title.match(/^((?:M|GOV|G|ROT|R)[. -]?\d+)[\s.:·|–—-]+(.+)$/i)
  return (
    <button className="data-row ns-row" onClick={() => onOpen(page.id)}>
      <span className="ns-identity">
        {code ? <span className="ns-code">{code[1]}</span> : <FileText size={15} aria-hidden />}
        <span>{code?.[2] || page.title}</span>
        {!!page.warnings.length && (
          <Tip label={page.warnings.join(' ')}>
            <CircleAlert className="amber" size={15} aria-label="Com aviso" />
          </Tip>
        )}
      </span>
      <span className="ns-edited">
        {Number.isFinite(edited) ? (
          <time dateTime={page.lastEdited}>{date.format(edited).replaceAll(' de ', ' ')}</time>
        ) : '—'}
      </span>
      {page.active ? <DocumentStatus source={page} /> : (
        <span className="status ns-status"><i />Fora da base</span>
      )}
      <ChevronRight size={15} aria-hidden />
    </button>
  )
}

type Props = {
  group: ReturnType<typeof documentGroups>[number]
  expanded: boolean
  toggle: () => void
  onOpen: (id: string) => void
}
export function DocumentGroup({ group, expanded, toggle, onOpen }: Props) {
  const contentId = useId()
  return (
    <section className="ns-group">
      <h2>
        <button
          className="ns-group-toggle"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={toggle}
        >
          <ChevronDown size={17} aria-hidden />
          <span>{group.name}</span>
          <span className="ns-group-count">{group.count}</span>
        </button>
      </h2>
      <div id={contentId} hidden={!expanded}>
        {group.sections.map(({ layer, documents }, index) => {
          const known = Object.hasOwn(kindIcons,layer) ? layer as keyof typeof kindIcons : undefined
          const Icon = known ? kindIcons[known] : FileText
          return (
            <div key={layer} className="ns-section" data-kind={layer}>
              <div className="ns-columns">
                <h3>
                  <Icon size={16} aria-hidden />
                  {known ? labels[known] : layer}
                  <span>{documents.length}</span>
                </h3>
                {!index && (
                  <>
                    <span className="ns-edited">Última edição</span>
                    <span className="ns-status">Status</span>
                  </>
                )}
              </div>
              {documents.map((page) => <DocumentRow key={page.id} page={page} onOpen={onOpen} />)}
            </div>
          )
        })}
      </div>
    </section>
  )
}
