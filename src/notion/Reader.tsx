import { DocumentStatus } from './DocumentStatus'
import { memo, useLayoutEffect, useMemo, useRef, useState, type MouseEventHandler } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, CodeXml, Copy, History } from 'lucide-react'
import { Alert } from '../arc/alert'
import SegmentedControl from '../arc/segmented-control'
import { Select } from '../arc/select'
import { useApp, type Location } from '../store'
import { IconButton } from '../ui'
import { NotionMarkdown } from './Markdown'
import { sourcePassage } from './passage'
import { historical, type NotionDocument } from './types'
import './reader.css'

type ReaderProps = {
  doc: NotionDocument
  location: Location
  onLink: MouseEventHandler
  onVersion: (version: number) => void
}

// Keep the expanded Notion sections intact when viewing the raw source.
const FormattedMarkdown = memo(NotionMarkdown)

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
})

function date(value: string) {
  return Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : '—'
}

function originalLink(value: string) {
  if (!URL.canParse(value)) return
  const url = new URL(value)
  if (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    /(^|\.)notion\.(so|com|site)$/.test(url.hostname)
  )
    return url.href
}

function Properties({ doc }: { doc: NotionDocument }) {
  const rows = [
    ['Área', doc.area.join(', ')],
    ['Frente', doc.fronts.join(', ')],
    ['Camada', doc.layer],
    ['Status no Notion', doc.status],
    ['Tags', doc.tags.join(', ')],
    ['Responsável', doc.owners.join(', ')],
    ['Verificação', doc.verification],
    ['Edição no Notion', date(doc.lastEdited)],
    ['Importação', date(doc.importedAt)],
  ]
  return (
    <dl className="notion-reader__properties" id="notion-document-properties">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function NotionReader({ doc, location, onLink, onVersion }: ReaderProps) {
  const { notify, scrollMemory } = useApp()
  const { section, quote } = location.notion ?? {}
  const [raw, setRaw] = useState(false)
  const [properties, setProperties] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const source = useRef<HTMLPreElement>(null)
  const positions = useRef<{ reading?: number; raw?: number }>({})
  const match = useMemo(() => raw && section && sourcePassage(doc.markdown, section), [raw, doc.markdown, section])
  const href = originalLink(doc.url)
  const versions = [...doc.versions].sort((a, b) => b.version - a.version)
  const latest = versions[0]?.version ?? doc.version
  const archived = historical(doc)
  const previous = latest !== doc.version
  const hasText = !!doc.markdown.trim()
  const warnings = [...new Set(doc.warnings.filter(Boolean))]
  const path = [doc.fronts.join(', '), doc.layer].filter(Boolean).join(' · ')

  useLayoutEffect(() => {
    positions.current = { reading: scrollMemory.current.get(location) }
  }, [location, doc.version, scrollMemory])
  useLayoutEffect(() => {
    const container = scroll.current
    if (!container) return
    const saved = positions.current[raw ? 'raw' : 'reading']
    container.scrollTop = saved ?? 0
    if (saved !== undefined) return
    const view = raw ? source.current : container
    const target = view?.querySelector<HTMLElement>('[data-citation], [data-passage]')
    if (target) {
      const tall = target.getBoundingClientRect().height > container.clientHeight
      target.scrollIntoView({ block: tall ? 'start' : 'center' })
    }
    if (!target?.hasAttribute('data-passage') || !view) return
    // Also clear the static highlight when reduced motion disables animations.
    view.dataset.highlightPassage = ''
    const clear = () => view.removeAttribute('data-highlight-passage')
    const timer = window.setTimeout(clear, 1800)
    return () => {
      clearTimeout(timer)
      clear()
    }
  }, [location, quote, section, doc.id, doc.version, raw])

  function switchView(showRaw: boolean) {
    if (showRaw === raw) return
    positions.current[raw ? 'raw' : 'reading'] = scroll.current?.scrollTop ?? 0
    setRaw(showRaw)
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(doc.markdown)
      notify('Markdown copiado')
    } catch {
      switchView(true)
      requestAnimationFrame(() => {
        if (source.current) window.getSelection()?.selectAllChildren(source.current)
      })
      notify('A cópia automática foi bloqueada. Copie o texto selecionado.')
    }
  }

  return (
    <section className="notion-reader" aria-label="Leitor de documentos do Notion" onClick={onLink}>
      <div className="notion-reader__tools">
        <SegmentedControl
          label="Visualização do documento"
          options={[
            {
              value: 'reading',
              ariaLabel: 'Leitura',
              label: (
                <>
                  <BookOpen />
                  <span className="notion-reader__mode">Leitura</span>
                </>
              ),
            },
            {
              value: 'raw',
              ariaLabel: 'Markdown',
              label: (
                <>
                  <CodeXml />
                  <span className="notion-reader__mode">Markdown</span>
                </>
              ),
            },
          ]}
          value={raw ? 'raw' : 'reading'}
          onValueChange={(value) => switchView(value === 'raw')}
        />
        <IconButton label="Copiar Markdown" icon={Copy} onClick={copyMarkdown} disabled={!hasText} />
        {href && (
          <a
            className="btn subtle notion-reader__action"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir no Notion"
            title="Abrir no Notion"
          >
            <span>Abrir no Notion</span>
            <ArrowUpRight size={16} />
          </a>
        )}
      </div>
      <div
        className="notion-reader__scroll"
        ref={scroll}
        tabIndex={0}
        role="region"
        aria-label="Documento"
        onScroll={(event) => {
          if (!raw) scrollMemory.current.set(location, event.currentTarget.scrollTop)
        }}
      >
        <article key={doc.id + '-' + doc.version} className="notion-reader__page">
          {path && <p className="notion-reader__path">{path}</p>}
          <h1>{doc.title || 'Sem título'}</h1>
          <div className="notion-reader__meta">
            <DocumentStatus source={doc} previous={archived || previous} />
            {versions.length > 1 ? (
              <Select
                inline
                animateOnMount
                className="notion-reader__version"
                label="Versão do documento"
                leading={<History size={14} aria-hidden />}
                value={String(doc.version)}
                onValueChange={(value) => onVersion(Number(value))}
                options={versions.map((v) => ({
                  value: String(v.version),
                  shortLabel: 'Versão ' + v.version,
                  label:
                    'Versão ' +
                    v.version +
                    ' · ' +
                    date(v.importedAt) +
                    (v.version === latest ? ' · Mais recente' : ''),
                }))}
              />
            ) : (
              <span className="notion-reader__version">
                <History size={14} aria-hidden />
                Versão {doc.version}
              </span>
            )}
            <button
              aria-expanded={properties}
              aria-controls={properties ? 'notion-document-properties' : undefined}
              onClick={() => setProperties(!properties)}
            >
              Propriedades <ChevronDown size={13} />
            </button>
          </div>
          {properties && <Properties doc={doc} />}
          {(archived || previous) && (
            <p className="notion-reader__history">
              {archived ? 'Histórico privado' : 'Versão anterior'} · {date(doc.importedAt)}
              {previous && <button onClick={() => onVersion(latest)}>Ver versão mais recente</button>}
            </p>
          )}
          {warnings.length > 0 && (
            <ul className="notion-reader__warnings" aria-label="Avisos da importação">
              {warnings.map((message) => (
                <li key={message}>
                  <Alert tone="warning">{message}</Alert>
                </li>
              ))}
            </ul>
          )}
          <div className="notion-reader__body">
            {!hasText ? (
              <p className="muted">Esta versão não tem conteúdo em Markdown.</p>
            ) : (
              <>
                <div hidden={raw}>
                  <FormattedMarkdown markdown={doc.markdown} images={doc.images} quote={quote} section={section} />
                </div>
                {raw && (
                  <pre className="notion-reader__raw" ref={source} aria-label="Markdown original">
                    {match ? (
                      <>
                        {doc.markdown.slice(0, match.start)}
                        <mark data-passage="">{doc.markdown.slice(match.start, match.end)}</mark>
                        {doc.markdown.slice(match.end)}
                      </>
                    ) : doc.markdown}
                    {/* Preserve a final newline when Chromium copies a DOM selection. */}
                    {doc.markdown.endsWith('\n') && <br />}
                  </pre>
                )}
              </>
            )}
          </div>
        </article>
      </div>
    </section>
  )
}
