import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BarChart3, BookOpen, ChartNoAxesColumn, Check, CircleStop, ListChecks, Table2 } from 'lucide-react'
import { ChatComposer, ChatThread } from '../../src/arc/chat-thread'
import { Visual, type VisualAnswer } from './Visual'
import { examples, readRun, requestFor } from './client.mjs'
import '../../src/design-system/tokens.css'
import '../../src/design-system/base.css'
import '../../src/design-system/components.css'
import './lab.css'

type Run = {
  question: string
  text: string
  answer?: VisualAnswer
  result: { durationMs: number; costUsd: number | null; calls: number }
}
const records: Run[] = JSON.parse(document.querySelector('#records')!.textContent!)
const live = records.length === 0 && location.protocol === 'http:'
const labels = ['Metas por conta', 'Criativo vencedor', 'Frequência']
const icons = [BarChart3, ListChecks, Table2]
const number = (value: number, digits: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits })

function Lab() {
  const [selected, select] = useState(0)
  const [turn, setTurn] = useState<Run | undefined>(records[0])
  const [question, setQuestion] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const controller = useRef<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    // Start each independent case at the question, including tall guides on mobile.
    let frame = 0, active = true
    void document.fonts.ready.then(() => {
      if (!active) return
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => document.querySelector('[data-chat-scroller]')?.scrollTo(0, 0))
      })
    })
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [turn])
  async function ask(value: string) {
    if (!live || controller.current || !value.trim()) return
    const abort = new AbortController()
    controller.current = abort
    setText('')
    setError('')
    setQuestion(value)
    setTurn(undefined)
    setStatus('Consultando o agente…')
    try {
      const request = requestFor(value)
      const response = await fetch('/agent', {
        method: 'POST', signal: abort.signal,
        headers: { 'X-MarketingOS': '1', 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(request),
      })
      const responseData = await readRun(response, request, (event: { type: string; stepName: string }) => {
        if (event.type === 'STEP_STARTED') setStatus(event.stepName + '…')
      })
      if (!abort.signal.aborted) setTurn(responseData)
    } catch (err) {
      setError(abort.signal.aborted ? 'Consulta cancelada.' : err instanceof Error ? err.message : 'Falha de conexão.')
      setText(value)
    } finally {
      controller.current = null
      setStatus('')
    }
  }
  const messages = [
    { id: 'q', mine: true, content: <>{turn?.question || question}</> },
    { id: 'a', mine: false, content: turn?.answer ? <Visual key={turn.question} answer={turn.answer} /> :
      <span role="status">{turn?.text ?? (error || status)}</span> },
  ]
  return (
    <div className="lab">
      <header>
        <div><ChartNoAxesColumn size={20} /><b>MarketingOS</b><span> / </span>Agente de leitura</div>
        <small>{live ? 'Teste local' : 'Teste de 17 dez. 2026'} · AG-UI 1.0</small>
      </header>
      <main>
        <aside>
          <h1>{live ? 'Experimentar' : 'Conversas do teste'}</h1>
          <p>{live ? 'Escolha um exemplo ou escreva uma pergunta sobre os documentos.' :
            'Explore as respostas do agente e confira os trechos que ele usou.'}</p>
          <nav aria-label="Perguntas">
            {examples.map((value: string, i: number) => {
              const Icon = icons[i]
              return <button key={i} disabled={!!status}
                aria-pressed={live ? text === value : i === selected}
                onClick={() => {
                  if (live) { setText(value); input.current?.focus() }
                  else { select(i); setTurn(records[i]) }
                }}>
                <Icon size={17} />{labels[i]}
              </button>
            })}
          </nav>
          <div className="lab-meta">
            <div><BookOpen size={15}/> Notion · Só leitura</div>
            <div><Check size={15}/> GPT-5 mini · OpenRouter</div>
            {turn && <p>{turn.result.calls} {turn.result.calls === 1 ? 'chamada' : 'chamadas'} · {number(turn.result.durationMs / 1000, 1)} s
              {turn.result.costUsd !== null && ' · US$ ' + number(turn.result.costUsd, 8)}</p>}
          </div>
        </aside>
        <section className="lab-chat" aria-label="Conversa">
          {turn || question ? <ChatThread key={turn?.question || question} messages={messages} label="Pergunta e resposta"/> :
            <div className="lab-empty"><BookOpen size={28}/><h2>O que você quer comparar?</h2>
              <p>O agente busca trechos aprovados e escolhe como apresentar a resposta. Cada pergunta inicia uma consulta independente.</p>
            </div>}
          {live && <>
            <ChatComposer inputRef={input} text={text} onChange={setText} onSend={ask} maxLength={1600} busy={!!status}/>
            {status && <button className="lab-stop" onClick={() => controller.current?.abort()}><CircleStop size={15}/> Cancelar consulta</button>}
          </>}
          <footer>{live ? 'Ao enviar, sua pergunta e até seis trechos seguem para o OpenRouter. Uso pago.' :
            'Respostas gravadas no teste real. Explorar esta página não gera novas cobranças.'}</footer>
        </section>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Lab/>)
