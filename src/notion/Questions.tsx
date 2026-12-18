import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChartColumn, ListChecks, MessageSquarePlus, Sparkles, Table2 } from 'lucide-react'
import { AnswerSources, type PassageSource } from '../AnswerSources'
import { Button } from '../arc/button'
import { TextShimmer } from '../arc/text-shimmer'
import { ChatComposer, ChatThread } from '../arc/chat-thread'
import { Switch } from '../arc/switch'
import { useApp } from '../store'
import { IconButton } from '../ui'
import type { MaterialAnswer } from './answers'
import { askAgent } from './agent-client'
import { KnowledgeVisual } from './KnowledgeVisual'
import { visualRequest } from './visual-request'

const api = '/api/notion/ask'
const headers = { 'X-MarketingOS': '1' }

export type MaterialTurn = {
  question: string
  documentOnly: boolean
  answer: MaterialAnswer
  documentId?: string
  threadId?: string
  runId?: string
}

const examples = [
  {
    icon: ChartColumn,
    label: 'Comparar as contas 04 e 05',
    format: 'Gráfico',
    question:
      'Compare as contas 04 e 05 em um gráfico de CPA alvo, ROAS de referência, ROAS mínimo de pausa e ROAS para escalar.',
  },
  {
    icon: Table2,
    label: 'Ver a frequência por público',
    format: 'Tabela',
    question: 'Compare em tabela a frequência de Prospecting e Remarketing em 7, 14 e 30 dias.',
  },
  {
    icon: ListChecks,
    label: 'Avaliar um criativo vencedor',
    format: 'Guia',
    question: 'Monte um guia para decidir se um criativo é vencedor. Onde M04 e M08 divergem sobre o ROAS?',
  },
]

function useModel() {
  const [config, setConfig] = useState<{ model: string | null | undefined; agent: boolean }>({
    model: undefined,
    agent: false,
  })
  useEffect(() => {
    const controller = new AbortController()
    fetch(api, {
      headers,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      cache: 'no-store',
    })
      .then(async (res) => (res.ok ? await res.json() : null))
      .then((value) => {
        if (!controller.signal.aborted)
          setConfig({
            model: typeof value?.model === 'string' ? value.model : null,
            agent: value?.agent === true,
          })
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfig({ model: null, agent: false })
      })
    return () => controller.abort()
  }, [])
  return config
}

export function ModelStatus() {
  const { model } = useModel()
  return (
    <span>{model === undefined ? 'Consultando…' : model ? 'Configurado · ' + model : 'Não configurado'}</span>
  )
}

function Result({ turn }: { turn: MaterialTurn }) {
  const { go, location } = useApp()
  const {
    question,
    answer: { evidence, claims, model, notice, insights, synthesis, visual },
  } = turn
  const sources: PassageSource[] = evidence.map((item) => ({
    ...item,
    version: 'v' + item.version,
    metric: turn.runId
      ? undefined
      : item.hits + ' de ' + item.total + (item.total === 1 ? ' termo' : ' termos'),
  }))
  // A local answer shows verbatim excerpts. Never present these as a model conclusion.
  const lines = claims.length
    ? claims
    : evidence.slice(0, 3).map((s) => ({ text: '“' + s.quote + '”', sourceIds: [s.id] }))
  const cited = new Set(lines.flatMap((line) => line.sourceIds))
  const warnings = [
    ...new Set(evidence.filter((item) => cited.has(item.id)).flatMap((item) => item.warnings)),
  ]
  function open(s: PassageSource, quote?: string) {
    const item = evidence.find((e) => e.id === s.id)!
    go({
      ...location,
      document: item.docId,
      notion: { ...location.notion, version: item.version, quote: quote ?? item.quote, section: undefined },
    })
  }
  return (
    <div className={visual ? 'material-result has-visual' : 'material-result'}>
      {!!lines.length && (
        <small className={model ? 'answer-model' : undefined}>
          {model ? (
            <>
              <Sparkles size={13} aria-hidden="true" />
              {visual?.kind === 'guide' && visual.localSummary ? 'Pesquisa da IA' : 'Resposta da IA'} ·{' '}
              {visual ? (model === 'openai/gpt-5-mini' ? 'GPT-5 mini' : model) : 'OpenRouter · ' + model}
            </>
          ) : (
            'Trechos do Notion · Busca local'
          )}
        </small>
      )}
      {notice && <p className={evidence.length ? 'amber' : 'muted'}>{notice}</p>}
      {visual ? (
        <KnowledgeVisual
          answer={turn.answer}
          open={(id, quote) => open(sources.find((s) => s.id === id)!, quote)}
        />
      ) : (
        lines.map((claim, i) => (
          <div key={i}>
            <p>{claim.text}</p>
            {claim.sourceIds.map((sourceId) => {
              const idx = sources.findIndex((s) => s.id === sourceId)
              const source = sources[idx]
              return (
                <button className="ref" key={sourceId} onClick={() => open(source)}>
                  [{idx + 1}] {source.title} · {source.version}
                  <ArrowUpRight size={14} />
                </button>
              )
            })}
          </div>
        ))
      )}
      {warnings
        .filter(
          (warning) => visual?.kind !== 'comparison' || !warning.includes('O trecho contém uma pendência'),
        )
        .map((warning) => (
          <p className="amber" key={warning}>
            {warning}
          </p>
        ))}
      <AnswerSources
        question={question}
        sources={sources}
        model={model}
        claims={lines}
        contextIds={visual?.kind === 'guide' ? [...visual.contextIds, ...visual.sourceIds] : undefined}
        localSummary={visual?.kind === 'guide' && visual.localSummary}
        insights={insights}
        synthesis={synthesis}
        onOpen={open}
      />
    </div>
  )
}

export function MaterialQuestions({
  turns,
  update,
  preferAI,
  setAI,
}: {
  turns: MaterialTurn[]
  update: (next: MaterialTurn[]) => void
  preferAI: boolean
  setAI: (on: boolean) => void
}) {
  const { location } = useApp()
  const [text, setText] = useState('')
  const [pending, setPending] = useState('')
  const [onlyDoc, setOnlyDoc] = useState(false)
  const { model, agent } = useModel()
  const [step, setStep] = useState('')
  const loading = model === undefined
  const useAI = !!model && preferAI
  const input = useRef<HTMLTextAreaElement>(null)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  function cancel() {
    current.current?.abort()
    current.current = null
    setText(text || pending)
    setPending('')
    setStep('')
    input.current?.focus()
  }
  function reset() {
    current.current?.abort()
    current.current = null
    setPending('')
    setStep('')
    setText('')
    setAI(true)
    update([])
    input.current?.focus()
  }
  async function send(value: string) {
    const question = value.trim()
    if (!question || current.current || loading) return
    const controller = new AbortController()
    current.current = controller
    setPending(question)
    setText('')
    input.current?.focus()
    const documentId = onlyDoc ? location.document : undefined
    const last = turns.at(-1)
    const previous = last?.answer.visual && last.documentId === documentId ? last : undefined
    const route = useAI && agent ? visualRequest(question, !!previous?.runId) : 'standard'
    const threadId = last?.threadId ?? crypto.randomUUID()
    let runId: string | undefined
    let answer: MaterialAnswer
    try {
      if (route !== 'standard') {
        setStep('Iniciando a consulta')
        const result = await askAgent({
          question,
          threadId,
          documentId,
          previousRunId: route === 'continue' ? previous?.runId : undefined,
          signal: controller.signal,
          onStep: (name) => {
            if (!controller.signal.aborted) setStep(name)
          },
        })
        answer = result.answer
        runId = result.runId
      } else {
        const res = await fetch(api, {
          method: 'POST',
          signal: controller.signal,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, documentId, useAI }),
        })
        if (!res.ok) throw Error()
        answer = await res.json()
        if (!Array.isArray(answer.evidence) || !Array.isArray(answer.claims)) throw Error()
      }
    } catch (error) {
      answer = {
        model: null,
        claims: [],
        evidence: [],
        notice:
          route !== 'standard' && error instanceof Error
            ? error.message
            : 'Não consegui consultar a base local. Tente de novo.',
      }
    }
    if (controller.signal.aborted) return
    current.current = null
    setPending('')
    setStep('')
    update([...turns, { question, documentOnly: !!documentId, documentId, answer, threadId, runId }])
  }
  const messages = turns.flatMap((turn, i) => [
    {
      id: 'q' + i,
      mine: true,
      content: (
        <>
          {turn.documentOnly && <small>Um documento · </small>}
          {turn.question}
        </>
      ),
    },
    { id: 'a' + i, mine: false, showFromStart: !!turn.answer.visual, content: <Result turn={turn} /> },
  ])
  if (pending)
    messages.push(
      { id: 'q' + turns.length, mine: true, content: <>{pending}</> },
      {
        id: 'a' + turns.length,
        mine: false,
        content: (
          <span className="visual-progress">
            <span role="status">
              {step ? (
                <TextShimmer>{step}</TextShimmer>
              ) : useAI ? (
                'Consultando os materiais com ' + model + '…'
              ) : (
                'Buscando trechos…'
              )}
            </span>
            <Button className="btn sm" onClick={cancel}>
              Cancelar
            </Button>
          </span>
        ),
      },
    )
  return (
    <div className="questions">
      <div className="chat-top">
        <span>Notion · Versões aprovadas atuais</span>
        <IconButton label="Nova conversa" icon={MessageSquarePlus} onClick={reset} />
      </div>
      {messages.length ? (
        <ChatThread messages={messages} label="Perguntas sobre o Notion" />
      ) : (
        <div className="thread">
          <div className="prompts">
            <Sparkles size={22} color="var(--source-accent)" />
            <h2 className="panel-title">Pergunte aos seus materiais</h2>
            <p className="muted">
              {agent && useAI
                ? 'Peça um gráfico, uma tabela ou um guia e confira os trechos usados na resposta.'
                : 'Confira a origem de cada resposta e abra a versão consultada.'}
            </p>
            {agent && useAI && !(onlyDoc && location.document) && !text && (
              <div className="visual-examples">
                {examples.map(({ icon: Icon, label, format, question }) => (
                  <Button
                    className="visual-example"
                    key={format}
                    onClick={() => {
                      setText(question)
                      input.current?.focus()
                    }}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                    <small>{format}</small>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="material-options">
        {location.document && (
          <Switch
            label="Só este documento"
            checked={onlyDoc}
            disabled={!!pending}
            onCheckedChange={setOnlyDoc}
          />
        )}
        {!!model && <Switch label="Usar IA" checked={useAI} disabled={!!pending} onCheckedChange={setAI} />}
      </div>
      <ChatComposer
        inputRef={input}
        text={text}
        onChange={setText}
        onSend={send}
        maxLength={1600}
        busy={loading || !!pending}
      />
      <div className="chat-disclaimer">
        {loading
          ? 'Verificando a configuração da IA…'
          : !model
            ? 'IA indisponível. Busca local sem envio à IA.'
            : useAI
              ? 'A pergunta e os trechos selecionados serão enviados ao OpenRouter · ' + model + ' · Uso pago'
              : 'Busca local sem envio à IA.'}
      </div>
    </div>
  )
}
