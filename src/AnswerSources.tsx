import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, FileText, GitFork, GitMerge } from 'lucide-react'
import { Dialog, DialogContent, DialogTrigger } from './arc/dialog'
import { Button } from './arc/button'
import { ReasoningTree, type ReasoningThought } from './arc/reasoning-tree'
import type { Evidence, MaterialAnswer } from './notion/answers'
import { compareDocuments, readDocument } from './source-reading'
import './answer-sources.css'

export type PassageSource = Omit<Evidence, 'version' | 'hits' | 'total'> & {
  version: string
  metric?: string
}
type Props = {
  question: string
  sources: PassageSource[]
  claims: MaterialAnswer['claims']
  contextIds?: string[]
  localSummary?: boolean
  insights?: MaterialAnswer['insights']
  synthesis?: MaterialAnswer['synthesis']
  model?: string | null
  onOpen: (source: PassageSource) => void
}

function groupSources(
  question: string,
  sources: PassageSource[],
  cited: Set<string>,
  insights: Props['insights'],
) {
  const numbers = new Map(sources.map((s, index) => [s.id, '[' + (index + 1) + ']']))
  return [...new Set(sources.map((s) => s.docId))].map((docId) => {
    const excerpts = sources.filter((s) => s.docId === docId)
    const insight = insights?.find((item) => excerpts.some((s) => s.id === item.sourceIds[0]))
    const { summary, relevance, sourceIds } = insight ?? readDocument(question, excerpts, cited)
    const children = excerpts.map((s) => ({
      id: s.id,
      label: numbers.get(s.id) + ' ' + s.heading,
      text: s.quote,
      metric: [s.version, s.metric].filter(Boolean).join(' · '),
      used: cited.has(s.id),
    }))
    const node: ReasoningThought = {
      id: 'doc-' + docId,
      label: excerpts[0].title,
      text: summary,
      reading: {
        summary,
        relevance,
        generated: !!insight,
        references: sourceIds.map((id) => numbers.get(id)).join(' '),
      },
      used: children.some((s) => s.used),
      children,
    }
    return { node, sourceIds }
  })
}

export function AnswerSources(props: Props) {
  const [open, setOpen] = useState(false)
  if (!props.sources.length) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="source-trigger">
          <GitFork size={15} />
          Origem da resposta
          <ChevronRight size={14} />
        </Button>
      </DialogTrigger>
      <DialogContent className="source-dialog" title="Origem da resposta">
        <SourceView
          {...props}
          onOpen={(source) => {
            setOpen(false)
            props.onOpen(source)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function SourceView({
  question,
  sources,
  claims,
  contextIds,
  localSummary,
  model,
  insights,
  synthesis,
  onOpen,
}: Props) {
  const [selected, select] = useState('')
  const detail = useRef<HTMLElement>(null)
  const { cited, groups, thoughts, comparison } = useMemo(() => {
    const cited = new Set([...claims.flatMap((c) => c.sourceIds), ...(contextIds ?? [])])
    const groups = groupSources(question, sources, cited, insights)
    return {
      cited,
      groups,
      thoughts: groups.map((group) => group.node),
      comparison: synthesis ?? (groups.length > 1 ? compareDocuments(question, sources, cited) : undefined),
    }
  }, [question, sources, claims, contextIds, insights, synthesis])
  const doc = groups.find((group) => group.node.id === selected)
  const source =
    sources.find((s) => s.id === (doc?.sourceIds[0] ?? selected)) ??
    sources.find((s) => cited.has(s.id)) ??
    sources[0]
  const matched = claims.filter((c) => c.sourceIds.includes(source.id))
  const reading = groups.find((group) => group.node.id === 'doc-' + source.docId)

  function inspect(id: string) {
    select(id)
    requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'nearest' }))
  }

  function links(ids: string[]) {
    return ids.map((id) => {
      const index = sources.findIndex((s) => s.id === id)
      if (index < 0) return null
      const s = sources[index]
      const code = s.title.match(/^[A-Z]+-?\d+\b/)?.[0]
      return (
        <Button
          key={id}
          className="source-link"
          onClick={() => inspect(id)}
          aria-label={`Ver trecho ${index + 1} de ${s.title} · ${s.heading}`}
          aria-pressed={source.id === id && selected !== 'root'}
        >
          [{index + 1}] {code ?? s.heading}
        </Button>
      )
    })
  }

  return (
    <>
      <ReasoningTree
        question={question}
        thoughts={thoughts}
        title={model ? 'Notion' : 'Busca local no Notion'}
        model={model ? { name: model } : null}
        selectedId={selected || source.id}
        onSelect={inspect}
        synthesis={
          comparison && (
            <section className="source-synthesis" aria-label="Síntese entre documentos">
              <div className="source-heading">
                <GitMerge size={15} aria-hidden="true" />
                <h3>{synthesis ? 'Síntese da IA' : 'Comparação local'}</h3>
                <div className="source-links">{links(comparison.sourceIds)}</div>
              </div>
              <p>{comparison.text}</p>
            </section>
          )
        }
      />
      <section className="source-detail" ref={detail} aria-live="polite" aria-label="Detalhe da fonte">
        {selected === 'root' ? (
          <>
            <h3>Pergunta</h3>
            <p>{question}</p>
            <small>
              {groups.length} {groups.length === 1 ? 'material' : 'materiais'} · {sources.length}{' '}
              {sources.length === 1 ? 'trecho encontrado' : 'trechos encontrados'}
            </small>
          </>
        ) : (
          <>
            <div className="source-heading">
              <FileText size={16} />
              <h3>
                {source.title} · {source.version}
              </h3>
              <Button className="btn sm" onClick={() => onOpen(source)}>
                Abrir versão <ArrowUpRight size={14} />
              </Button>
            </div>
            {reading && reading.sourceIds.length > 1 && (
              <div className="source-heading">
                <small>Trechos do resumo</small>
                {links(reading.sourceIds)}
              </div>
            )}
            <small>
              [{sources.indexOf(source) + 1}] {source.heading}
            </small>
            <blockquote>{source.quote}</blockquote>
            {source.warnings.map((w) => (
              <p key={w} className="amber">
                {w}
              </p>
            ))}
            {source.metric && <small>{source.metric} da pergunta no título, na seção ou no trecho.</small>}
            {matched.length ? (
              <div className="source-claims">
                <small>
                  {localSummary
                    ? 'Comparação local entre os trechos'
                    : model
                      ? 'Afirmações da IA que citam este trecho'
                      : 'Trecho exibido na busca'}
                </small>
                {model && matched.map((claim, i) => <p key={i}>{claim.text}</p>)}
              </div>
            ) : contextIds?.includes(source.id) ? (
              <small>Trecho incluído no guia.</small>
            ) : (
              <small>Encontrado na busca e não citado na resposta.</small>
            )}
          </>
        )}
      </section>
    </>
  )
}
