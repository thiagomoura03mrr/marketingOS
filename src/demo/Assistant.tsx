import { useRef, useState } from 'react'
import { ChartPie, ChevronRight, FileText, Images, Mail, Plus, Radio, ShoppingBag } from 'lucide-react'
import { decimal, money, series, target } from '../design-system/preview/Analysis'
import { Composer } from '../design-system/preview/Composer'
import { method, meetings, version, type SourceKey } from './catalog'
import {
  active,
  amount,
  campaignSpend,
  cases,
  conversion,
  dateLabel,
  distribution,
  frequency,
  fronts,
  norm,
  number,
  percent,
  priority,
  segment,
  units,
  winner,
  type CaseId,
  type State,
} from './model'
import { Jump, RefRow, Select, SourceRow, useDemo } from './ui'

type Response = {
  body: string
  why?: string
  doc?: string
  source?: SourceKey
  id?: CaseId
  link?: string
  action?: string
}
type Context = { id?: CaseId; doc?: string }
const keys = { conceitos: Images, vencedor: ChartPie, frequencia: Radio, crm: Mail, cro: ShoppingBag }
const names = { conceitos: 'Criativos', vencedor: 'Mídia', frequencia: 'Frequência', crm: 'CRM', cro: 'Conversão' }
const topics = Object.keys(keys) as CaseId[]
type Scope = 'Trecho' | 'Documento' | 'Frente' | 'Decisão' | 'Operação'
const intents: [CaseId, RegExp][] = [
  ['crm', /\bcrm\b|klaviyo|e-mail|segmento|consentimento/],
  ['frequencia', /frequencia|alcance|m07|repetindo|c12/],
  ['cro', /conversao|dispositivo|celular|pagina|trafego|\bcro\b/],
  ['vencedor', /a12|vencedor|escala|pausa|m04|atribuicao|roas/],
  ['conceitos', /present|natal|promess|conceito|classific|criativ|verba|concentr|anuncio|a17|a23/],
]

export function answer(s: State, question: string, scope: Scope, context: Context): Response {
  const q = norm(question)
  const m = context.doc && method(context.doc)
  if (m && (scope === 'Trecho' || scope === 'Documento')) {
    const citation = { doc: m.key }
    if (m.status !== 'Aprovado')
      return {
        body: version(m) + ' está em revisão. Este texto não sustenta uma regra vigente.',
        why: 'Consulte a aplicação para ver a questão em aberto.',
      }
    if (!m.excerpt)
      return {
        body: 'A M01 de CRM está aprovada e sem conteúdo. Falta documentar entrada, consentimento e exclusões. A M01 de Meta Ads pertence a outra frente.',
        ...citation,
      }
    if (scope === 'Trecho')
      return {
        body: 'O trecho selecionado diz “' + m.excerpt + '”',
        why: 'Para conferir outras condições, amplie a consulta para Documento.',
        ...citation,
      }
    if (m.key === 'm04')
      return {
        body: 'O critério de vencedor combina ROAS acima de 5× com investimento de 10% a 20% do orçamento total da campanha.',
        why: m.info,
        ...citation,
      }
    if (m.key === 'm07')
      return {
        body: 'Em 14 dias, a M07 traz 2 a 5× para prospecção e 4 a 10× para remarketing. Em 30 dias, remarketing tem apenas o teto de 15×.',
        why: m.info,
        ...citation,
      }
    return { body: m.excerpt, why: m.info, ...citation }
  }
  const match = intents.find(([, pattern]) => pattern.test(q))?.[0]
  const front = m ? m.front : context.id && cases[context.id].front
  if (scope === 'Decisão' && context.id && match && match !== context.id && !/ideia|hipotese|medir/.test(q))
    return {
      body: 'Essa pergunta parece tratar de outro caso. Mude o escopo para Operação para consultar os outros assuntos.',
    }
  if (scope === 'Frente' && match && cases[match].front !== front)
    return { body: 'Essa pergunta está fora da frente selecionada. Amplie o escopo para Operação.' }
  if (scope === 'Operação' && /prioridade|fazer hoje|decisoes|atencao|come[çc]ar/.test(q)) {
    const queue = priority(s).filter((k) => active(s.decisions[k].status))
    const first = queue[0]
    return first
      ? {
          body:
            units(queue.length, 'decisão em análise', 'decisões em análise') +
            '. Comece por ' +
            cases[first].short.toLowerCase() +
            '.',
          why: cases[first].title,
          id: first,
        }
      : {
          body: 'A fila de hoje foi revisada. Confira os prazos de medição e os motivos registrados.',
          link: 'decisoes',
          action: 'Ver decisões',
        }
  }
  if (scope === 'Operação' && /bp|previsao|projecao/.test(q))
    return {
      body: 'O BP da Murano não está conectado a esta demonstração. A referência de 4× do relatório é ilustrativa.',
      source: 'dashboard',
      link: 'resultados',
      action: 'Ver realizado de exemplo',
    }
  if (
    scope === 'Operação' &&
    /\bmes\b|dezembro|faturamento|investimento|gasto|pedidos|receita|midia|roas/.test(q) &&
    !/a[0-9]|criativ|natal|anuncio|m0|conta|vencedor|atribuicao|escala|pausa|frequencia|crm|conversao|janela|promessa/.test(
      q,
    )
  ) {
    const summary = series[11]
    return {
      body:
        'De 1 a 18 de dezembro, ' +
        money.format(summary.spend) +
        ' investidos geraram ' +
        number(summary.orders) +
        ' pedidos e ' +
        money.format(summary.revenue) +
        ' de receita atribuída.',
      why:
        'ROAS de ' +
        decimal.format(summary.roas) +
        '×, ' +
        percent(summary.roas / target - 1) +
        ' acima da referência de exemplo. Cada pedido entra em um único canal.',
      source: 'dashboard',
      link: 'resultados',
      action: 'Ver resultados',
    }
  }
  if (scope === 'Operação' && /oferta|marca|tom de voz|murano/.test(q) && !/a12/.test(q))
    return {
      body: s.brand.name + ' · ' + s.brand.focus,
      why: s.brand.offer + ' até ' + dateLabel(s.brand.end) + '. ' + s.brand.tone,
      source: 'calendar',
      link: 'murano',
      action: 'Ver contexto',
    }
  if (scope === 'Operação' && /reuniao|combinado|fala/.test(q))
    return {
      body: meetings[0].description,
      why: 'A fala de 12:42 propõe uma exceção. A regra vigente continua a mesma.',
      link: 'reunioes/midia',
      action: 'Abrir reunião',
    }
  if (scope === 'Operação' && /m01/.test(q) && !/crm|meta/.test(q))
    return {
      body: 'Há duas M01. Especifique CRM para públicos ou Meta Ads para funções das contas.',
      link: 'mapa/lista',
      action: 'Ver documentos',
    }
  if (scope === 'Operação' && /m01.*meta|meta.*m01/.test(q)) return { body: method('m01').excerpt, doc: 'm01' }
  if (scope === 'Operação' && /m08/.test(q))
    return {
      body: 'A M08 v2 está em rascunho. Os 14 dias não são uma janela oficial. A M04 v2 segue com a atribuição em aberto.',
      doc: 'm04',
      id: 'vencedor',
    }
  const id = scope === 'Decisão' ? context.id : (match ?? (scope === 'Frente' && m ? m.related : undefined))
  if (!id)
    return {
      body: 'Nesta demonstração consigo explicar a campanha de Natal, o A12, a frequência, o CRM e a conversão do colar. Escolha um dos temas abaixo.',
    }
  const item = cases[id]
  if (/mud(ar|aria) de ideia|hipotese|o que medir|refutar/.test(q))
    return {
      body: s.decisions[id].task?.why ?? item.why,
      why: 'Medir · ' + (s.decisions[id].task?.metric ?? item.metric) + '. Esta é uma hipótese de trabalho.',
      id,
    }
  switch (id) {
    case 'conceitos': {
      if (!s.complete)
        return {
          body: 'Falta a segunda página de anúncios. Restaure a coleta antes de calcular a participação de cada conceito.',
          source: 'board',
          id,
        }
      const d = distribution(s.labels)
      return {
        body:
          'Presente representa ' +
          percent(d.min) +
          ' da verba rastreada, com ' +
          amount(d.gift) +
          ' de ' +
          amount(campaignSpend) +
          '. ' +
          (d.unknown
            ? 'Restam ' +
              amount(d.unknown) +
              ' em ' +
              units(d.pending.length, 'anúncio pendente', 'anúncios pendentes') +
              '. Revise primeiro ' +
              d.pending[0].id +
              '.'
            : 'Todos os anúncios foram classificados.'),
        why:
          d.classified && d.unknown
            ? 'Considerando só os ' +
              amount(d.classified) +
              ' classificados, essa participação sobe para ' +
              percent(d.gift / d.classified) +
              '. A concentração pode refletir a oferta de Natal.'
            : 'Compare duas promessas com produto, preço e público iguais.',
        source: 'board',
        id,
      }
    }
    case 'vencedor': {
      const w = winner(s)
      return {
        body:
          'O A12 tem ROAS de ' +
          number(w.roas) +
          '× em ' +
          s.attribution +
          '. ' +
          (w.roas > 5 ? 'Passa do critério de 5× da M04. ' : 'Fica abaixo do critério de 5× da M04. ') +
          (w.share === null
            ? 'Falta o orçamento histórico para avaliar os 10% a 20%.'
            : 'No cenário simulado, o anúncio consome ' + percent(w.share) + ' do orçamento.'),
        why: 'A fonte oficial, a janela e a meta de escala ADV continuam em aberto. Os mínimos de pausa das contas 04 e 05 são 4× e 8×.',
        doc: 'm04',
        source: 'meta',
        id,
      }
    }
    case 'frequencia': {
      const f = frequency(s)
      return {
        body:
          s.audience +
          ' em ' +
          s.days +
          ' dias · referência de ' +
          f.range +
          '. ' +
          (f.value
            ? 'A frequência é ' + number(f.value) + '×. ' + f.diagnosis + '.'
            : 'Falta o alcance único na janela completa da campanha.'),
        why: f.value
          ? 'Confira público e custo por pedido antes de trocar a peça.'
          : 'Somar os alcances diários pode contar a mesma pessoa várias vezes.',
        doc: 'm07',
        source: 'meta',
        id,
      }
    }
    case 'crm':
      return {
        body:
          'No cenário de ' +
          s.exclusion +
          ' dias, ' +
          number(segment(s).eligible) +
          ' contatos ficariam elegíveis após excluir perfis sem consentimento e compras recentes.',
        why: 'A M01 de CRM ainda está vazia. Valide a regra antes de usar o segmento.',
        doc: 'crm01',
        source: 'klaviyo',
        id,
      }
    case 'cro':
      return {
        body:
          'A conversão geral passou de ' +
          percent(conversion('before')) +
          ' para ' +
          percent(conversion('after')) +
          '. Celular e computador mantiveram 2% e 5%.',
        why: 'O peso do celular dobrou de 40% para 80%. Confira as origens antes de propor uma mudança na página.',
        source: 'shopify',
        id,
      }
  }
}

export function Chat({ id, doc, question = '', inline = false }: Context & { question?: string; inline?: boolean }) {
  const { state } = useDemo()
  const m = doc && method(doc)
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [panel, setPanel] = useState<'alerts' | 'sources'>()
  const [dictated, dictate] = useState(false)
  const [caseId, setId] = useState(id)
  const [scope, setScope] = useState<Scope>(doc ? 'Trecho' : id ? 'Decisão' : 'Operação')
  const [result, setResult] = useState(() =>
    question ? { question, ...answer(state, question, scope, { id, doc }), scope } : undefined,
  )
  const queue = priority(state).filter((k) => active(state.decisions[k].status))
  const hint = caseId ? cases[caseId].question : 'Como está a verba de Natal?'
  const attach = (k?: CaseId) => {
    setId(k)
    setScope(k ? 'Decisão' : 'Operação')
    setPanel(undefined)
    dictate(false)
    if (k) setText(cases[k].question)
    field.current?.focus()
  }
  const ask = (q: string, forced?: Scope, k = caseId) => {
    if (!q.trim()) return
    const current = forced ?? scope
    setResult({ question: q, ...answer(state, q, current, { id: k, doc }), scope: current })
    setPanel(undefined)
    setText('')
    dictate(false)
  }
  const topicsFor =
    caseId && scope === 'Decisão'
      ? [caseId]
      : scope === 'Frente' && m
        ? topics.filter((k) => cases[k].front === m.front)
        : topics
  return (
    <article className={inline ? 'mo-chat' : 'dsx-home mo-chat'}>
      {!inline && queue.length > 0 && (
        <button
          className="ds-pill"
          aria-expanded={panel === 'alerts'}
          onClick={() => setPanel(panel === 'alerts' ? undefined : 'alerts')}
        >
          {units(queue.length, 'decisão pendente', 'decisões pendentes')} <ChevronRight />
        </button>
      )}
      {panel === 'alerts' && (
        <div className="dsx-choices">
          {queue.map((k) => (
            <button key={k} onClick={() => attach(k)}>
              {cases[k].title}
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
      <div className="dsx-center">
        {!result && !inline && (
          <h1>
            <span>Oi, Thiago</span>O que vamos analisar hoje?
          </h1>
        )}
        {result && (
          <section className="dsx-answer" aria-live="polite">
            {inline ? <h3>{result.question}</h3> : <h1>{result.question}</h1>}
            <span className="ds-badge">Resposta simulada · {result.scope}</span>
            <p>{result.body}</p>
            {result.why && <p className="mo-text">{result.why}</p>}
            <div className="mo-citations">
              {result.doc && <RefRow doc={result.doc} />}
              {result.source && <SourceRow source={result.source} />}
            </div>
            <div className="mo-tools">
              {result.id && <Jump path={'decisoes/' + result.id}>Abrir decisão</Jump>}
              {result.link && <Jump path={result.link}>{result.action}</Jump>}
              <button
                className="ds-button is-ghost"
                onClick={() => {
                  setResult(undefined)
                  setText('')
                  field.current?.focus()
                }}
              >
                <Plus />
                Nova pergunta
              </button>
            </div>
          </section>
        )}
        {(inline || caseId) && (
          <div className="mo-line mo-scope">
            <span className="mo-note">
              {scope === 'Operação'
                ? 'Marketing'
                : m && scope !== 'Decisão'
                  ? fronts[m.front] + ' · ' + version(m)
                  : caseId && cases[caseId].short}
            </span>
            <Select<Scope>
              label="Escopo da pergunta"
              value={scope}
              onSelect={setScope}
              options={[
                ...(m ? (['Trecho', 'Documento', 'Frente'] as const) : []),
                ...(caseId ? (['Decisão'] as const) : []),
                'Operação',
              ]}
            />
          </div>
        )}
        <Composer
          field={field}
          label="Pergunta ao assistente"
          text={text}
          placeholder={m && scope === 'Trecho' ? 'O que diz este trecho?' : hint}
          update={(q) => {
            setText(q)
            dictate(false)
          }}
          dictated={dictated}
          dictate={() => {
            setText(hint)
            dictate(true)
            field.current?.focus()
          }}
          send={() => ask(text)}
          expanded={panel === 'sources'}
          toggle={() => setPanel(panel === 'sources' ? undefined : 'sources')}
          attachment={
            scope === 'Decisão' && caseId ? cases[caseId].object : m && scope !== 'Operação' ? version(m) : undefined
          }
          remove={() => attach()}
        />
        {panel === 'sources' && (
          <div className="dsx-choices">
            {topics.map((k) => (
              <button key={k} onClick={() => attach(k)}>
                {cases[k].object}
                <Plus />
              </button>
            ))}
          </div>
        )}
        <div className="dsx-suggestions">
          {m && (scope === 'Trecho' || scope === 'Documento') ? (
            <button className="ds-chip" onClick={() => ask('O que diz a ' + version(m) + '?')}>
              <FileText />
              Ver critério
            </button>
          ) : (
            topicsFor.map((k) => {
              const Icon = keys[k]
              return (
                <button className="ds-chip" key={k} onClick={() => ask(cases[k].question, scope, k)}>
                  <Icon />
                  {scope === 'Decisão' ? cases[k].question : names[k]}
                </button>
              )
            })
          )}
          {scope === 'Operação' && (
            <button className="ds-chip" onClick={() => ask('Como está o ROAS de dezembro?')}>
              Resultados
            </button>
          )}
          {scope === 'Decisão' && (
            <button className="ds-chip" onClick={() => ask('O que faria você mudar de ideia?')}>
              O que faria você mudar de ideia?
            </button>
          )}
        </div>
        <p className="mo-note mo-simulation">Respostas simuladas com os dados desta sessão.</p>
      </div>
    </article>
  )
}
