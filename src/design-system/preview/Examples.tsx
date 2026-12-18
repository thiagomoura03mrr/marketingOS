import { useRef, useState } from 'react'
import {
  AudioLines, BookOpen, ChartPie, ChevronRight, FileText, Images, Link2,
  Mail, NotebookText, Plus, Workflow, X,
} from 'lucide-react'
import { link, normalize } from './catalog'
import { Composer } from './Composer'
import './examples.css'

const topics = [
  { label: 'Criativos', icon: Images, match: /criativo|video|roteiro/, source: 'Briefing de criativos',
    question: 'Quais criativos precisam de revisão?',
    answer: 'Faltam revisar a abertura do vídeo de unboxing e a chamada final do carrossel de presentes.' },
  { label: 'Mídia', icon: ChartPie, match: /midia|campanha|anuncio/, source: 'Plano de mídia',
    question: 'O que falta para publicar a campanha de presentes?',
    answer: 'A equipe de mídia precisa validar os links da campanha e conferir a segmentação antes de publicar.' },
  { label: 'CRM', icon: Mail, match: /crm|e-?mail/, source: 'Calendário de CRM',
    question: 'Qual é o próximo envio de CRM?',
    answer: 'O próximo e-mail apresenta o guia de presentes para quem visitou a coleção e ainda não comprou.' },
  { label: 'Reuniões', icon: AudioLines, match: /reuniao|reunioes|pauta/, source: 'Reunião de crescimento',
    question: 'O que ficou combinado na última reunião?',
    answer: 'O time de criação vai testar duas aberturas para o vídeo de unboxing. A equipe de CRM ficou com o guia de presentes.' },
  { label: 'Processos', icon: Workflow, match: /processo|briefing|fluxo/, source: 'Fluxo de aprovação',
    question: 'Como aprovar um briefing?',
    answer: 'Confira o objetivo, o público e os formatos. Depois, registre a aprovação na página do briefing e avise a equipe de criação.' },
]
type Topic = typeof topics[number]

export function Assistant() {
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [panel, setPanel] = useState<'alerts' | 'sources'>()
  const [source, setSource] = useState<Topic>()
  const [result, setResult] = useState<{ question: string; topic?: Topic }>()
  const [dictated, setDictated] = useState(false)
  function suggest(topic: Topic, dictate = false) {
    setText(topic.question)
    setSource(undefined)
    setPanel(undefined)
    setDictated(dictate)
    field.current?.focus()
  }
  function send() {
    const question = text.trim()
    if (!question) return
    const topic = source ?? topics.find(item => item.question === question) ?? topics.find(item => item.match.test(normalize(question)))
    setResult({ question, topic })
    setPanel(undefined)
    setSource(undefined)
    setDictated(false)
    setText('')
    field.current?.focus()
  }
  return (
    <article className="dsx-home" onKeyDown={e => { if (e.key === 'Escape') setPanel(undefined) }}>
      <button className="ds-pill" aria-expanded={panel === 'alerts'}
        onClick={() => setPanel(panel === 'alerts' ? undefined : 'alerts')}>
        2 pontos de atenção <ChevronRight />
      </button>
      {panel === 'alerts' && <div className="dsx-choices">
        {topics.slice(0, 2).map(topic => <button key={topic.label} onClick={() => suggest(topic)}>
          {topic.question}<ChevronRight />
        </button>)}
      </div>}
      <div className="dsx-center">
        {result ? (
          <section className="dsx-answer" aria-live="polite">
            <h1>{result.question}</h1>
            <span className="ds-badge">Resposta de exemplo</span>
            <p>{result.topic?.answer ?? 'Escolha um tema abaixo para experimentar uma das perguntas desta demonstração.'}</p>
            {result.topic && <a href={link('fontes')}><FileText />{result.topic.source}<ChevronRight /></a>}
            <button className="ds-button is-ghost" onClick={() => setResult(undefined)}><Plus />Nova conversa</button>
          </section>
        ) : <h1><span>Oi, Thiago</span>Como podemos te ajudar hoje?</h1>}
        <Composer field={field} label="Pergunta de exemplo" placeholder={topics[3].question} text={text}
          update={value => { setText(value); setDictated(false) }} send={send} dictated={dictated}
          attachment={source?.source} remove={() => setSource(undefined)} dictate={() => suggest(topics[3], true)}
          expanded={panel === 'sources'} toggle={() => setPanel(panel === 'sources' ? undefined : 'sources')} />
        {panel === 'sources' && <div className="dsx-choices">
          {topics.map(topic => <button key={topic.source} onClick={() => {
            setSource(topic)
            setPanel(undefined)
            setDictated(false)
            if (!text.trim() || topics.some(item => item.question === text)) setText(topic.question)
            field.current?.focus()
          }}>{topic.source}<Plus /></button>)}
        </div>}
        <div className="dsx-suggestions">
          {topics.map(topic => <button className="ds-chip" key={topic.label} onClick={() => suggest(topic)}>
            <topic.icon />{topic.label}
          </button>)}
        </div>
      </div>
    </article>
  )
}

const formats = [{ name: 'Documento', icon: FileText }, { name: 'Link', icon: Link2 }, { name: 'Transcrição', icon: AudioLines }]
type Format = typeof formats[number]

export function Sources() {
  const [format, setFormat] = useState<Format>()
  const [name, setName] = useState('')
  const [added, setAdded] = useState<{ id: number; name: string; format: Format }[]>([])
  const nextId = useRef(0)
  function add() {
    if (!format || !name.trim()) return
    setAdded([...added, { id: nextId.current++, name: name.trim(), format }])
    setName('')
    setFormat(undefined)
  }
  return (
    <article className="dsx-sources">
      <h1>Fontes de informação</h1>
      <h3>Conectadas</h3>
      <div className="dsx-card">
        <div className="dsx-row dsx-connected">
          <NotebookText /><div>Notion · Murano<small>Atualizado em 18/12/26</small></div>
        </div>
        {topics.map(topic => <details key={topic.source}>
          <summary className="dsx-row">
            <topic.icon /><div>{topic.source}<small>{topic.label}</small></div><ChevronRight />
          </summary>
          <p>{topic.answer}</p>
        </details>)}
      </div>
      <h3>Adicionadas manualmente</h3>
      <div className="dsx-card">
        {added.map(item => <div key={item.id} className="dsx-row">
          <item.format.icon /><div>{item.name}<small>{item.format.name}</small></div>
          <button className="ds-button is-icon" aria-label={'Remover ' + item.name}
            onClick={() => setAdded(added.filter(row => row.id !== item.id))}><X /></button>
        </div>)}
        <div className="dsx-manual">
          {!added.length && <><h3>Adicione uma fonte de informação</h3><p>Inclua materiais que ainda não estão no Notion.</p></>}
          <div className="dsx-suggestions">
            {formats.map(item => <button className="dsx-format" key={item.name} aria-pressed={format === item}
              onClick={() => setFormat(item)}><item.icon />{item.name}</button>)}
          </div>
          {format ? (
            <form onSubmit={e => { e.preventDefault(); add() }} onKeyDown={e => { if (e.key === 'Escape') setFormat(undefined) }}>
              <input autoFocus placeholder="Nome da fonte" maxLength={80} aria-label="Nome da fonte"
                value={name} onChange={e => setName(e.target.value)} />
              <small>A fonte de exemplo fica disponível até você sair desta tela.</small>
              <button className="ds-button is-ghost" type="button" onClick={() => setFormat(undefined)}>Cancelar</button>
              <button className="ds-button is-primary" disabled={!name.trim()} type="submit">Adicionar</button>
            </form>
          ) : <button className="ds-button" onClick={() => setFormat(formats[0])}><Plus />Adicionar fonte</button>}
        </div>
      </div>
      <a className="ds-button is-ghost" href={link('assistente')}><BookOpen />Abrir assistente</a>
    </article>
  )
}
