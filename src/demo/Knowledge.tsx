import { useControl } from './navigation'
import { ArrowLeft, ArrowUpRight, ChevronRight, CircleDot, FileText, List, Network } from 'lucide-react'
import {
  investmentClause,
  link,
  method,
  methods,
  methodSections,
  roasCriteria,
  version,
  type Method,
} from './catalog'
import {
  active,
  audiences,
  caseIds,
  cases,
  frequency,
  frequencyRange,
  frequencyWindows,
  fronts,
  norm,
  units,
  type Front,
} from './model'
import { CaseRow } from './Today'
import { Ask, Facts, Filter, Head, Jump, RefRow, Row, Select, Sheet, useDemo } from './ui'

const groups = Object.keys(fronts) as Front[]
const goal = {
  meta: 'Acompanhar o investimento em anúncios e revisar critérios de mídia.',
  crm: 'Definir os públicos e os critérios de comunicação da loja.',
  cro: 'Entender o desempenho das páginas antes de propor testes.',
}

function MethodNode({ m, list }: { m: Method; list: boolean }) {
  const { state, open } = useDemo()
  const pending = !!m.related && active(state.decisions[m.related].status)
  return (
    <button className={list ? 'mo-method' : 'mo-node'} onClick={() => open({ kind: 'doc', key: m.key })}>
      {list && <FileText />}
      <span>
        <small>
          {list && fronts[m.front] + ' · '}
          {version(m)}
          {pending && <i className="mo-dot" title="Decisão em análise" aria-label="Decisão em análise" />}
        </small>
        <span>{m.title}</span>
      </span>
      <small className="mo-editorial">
        {m.status}
        {!m.excerpt && ' · Sem conteúdo'}
      </small>
      {list && <ChevronRight />}
    </button>
  )
}

export function Knowledge({ part, resume }: { part?: string; resume: boolean }) {
  const returnToMap = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (resume && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault()
      window.history.back()
    }
  }
  const list = part === 'lista'
  const front = groups.find((key) => key === part)
  const [filter, setFilter] = useControl<Front | 'all'>('front', 'all')
  const [query, setQuery] = useControl<string>('search', '')
  const [status, setStatus] = useControl<string>('status', 'Todos os estados')
  const docs = methods.filter(
    (m) =>
      (front ? m.front === front : filter === 'all' || filter === m.front) &&
      norm([m.code, fronts[m.front], m.title, m.excerpt].join(' ')).includes(norm(query)) &&
      (status === 'Todos os estados' || m.status === status),
  )
  const [tab, setTab] = useControl<string>('tab', 'Conhecimento')
  const ids = caseIds.filter((id) => cases[id].front === front)
  return (
    <>
      {front && (
        <a className="ds-button is-ghost mo-up-link" href={link('mapa')} onClick={returnToMap}>
          <ArrowLeft />
          Marketing
        </a>
      )}
      <Head
        title={front ? fronts[front] : 'Conhecimento'}
        lead={front ? goal[front] : 'Marketing · 3 frentes · ' + methods.length + ' documentos'}
      >
        <div className="mo-tools">
          <a className="ds-chip" aria-current={!list ? 'page' : undefined} href={link('mapa')} onClick={returnToMap}>
            <Network />
            Mapa
          </a>
          <a className="ds-chip" aria-current={list ? 'page' : undefined} href={link('mapa/lista')}>
            <List />
            Lista
          </a>
        </div>
      </Head>
      {front && (
        <div className="mo-tools">
          {['Conhecimento', 'Operação'].map((k) => (
            <button key={k} className="ds-chip" aria-pressed={tab === k} onClick={() => setTab(k)}>
              {k}
            </button>
          ))}
        </div>
      )}
      {front && tab === 'Operação' ? (
        <section className="ds-section">
          <div className="ds-heading">
            <h2>Decisões da frente</h2>
            {front === 'meta' && <Jump path="resultados">Resultados</Jump>}
          </div>
          {ids.map((id) => (
            <CaseRow id={id} key={id} />
          ))}
          {front === 'meta' && (
            <Row href={link('criativos')} title="Natal em prata" sub="Conta 04 · 6 anúncios rastreados" />
          )}
          <HistoryLink />
        </section>
      ) : (
        <>
          {(list || front) && (
            <div className="mo-tools mo-filters">
              <Filter label="Buscar documento" value={query} onChange={setQuery} />
              {list && (
                <Select<Front | 'all'>
                  label="Filtrar frente"
                  value={filter}
                  onSelect={setFilter}
                  options={[['all', 'Todas as frentes'], ...groups.map((k) => [k, fronts[k]] as const)]}
                />
              )}
              <Select
                label="Estado editorial"
                value={status}
                onSelect={setStatus}
                options={['Todos os estados', 'Aprovado', 'Precisa de alteração', 'Rascunho', 'A construir']}
              />
            </div>
          )}
          {docs.length ? (
            <>
              <div className="mo-index">
                <span>{units(docs.length, 'documento', 'documentos')}</span>
                <span>
                  <i className="mo-dot" />
                  Decisão em análise
                </span>
              </div>
              <div className={list ? 'mo-methods' : 'mo-nodes'}>
                {docs.map((m) => (
                  <MethodNode m={m} list={list} key={m.key} />
                ))}
              </div>
            </>
          ) : (
            <div className="mo-empty">
              {front === 'cro' ? (
                <>
                  <p>Esta frente está sem metodologia no recorte.</p>
                  <button className="ds-button" onClick={() => setTab('Operação')}>
                    Abrir operação
                  </button>
                </>
              ) : (
                <>
                  <p>Nenhum documento encontrado.</p>
                  <button
                    className="ds-button"
                    onClick={() => {
                      setFilter('all')
                      setQuery('')
                      setStatus('Todos os estados')
                    }}
                  >
                    Limpar filtros
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}

function HistoryLink() {
  return (
    <div className="mo-back">
      <Jump path="decisoes">Todas as decisões</Jump>
    </div>
  )
}

function FrequencyTable({ section }: { section?: string }) {
  const { state } = useDemo()
  return (
    <table className="mo-table">
      <caption>Regras e critérios · M07 v1</caption>
      <thead>
        <tr>
          <th>Público</th>
          {frequencyWindows.map((n) => (
            <th key={n}>{n} dias</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {audiences.map((audience) => (
          <tr key={audience} data-section={section === audience}>
            <th scope="row">{section === audience ? <mark>{audience}</mark> : audience}</th>
            {frequencyWindows.map((days) => (
              <td key={days} data-mark={!section && state.audience === audience && state.days === days}>
                {frequencyRange(audience, days)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
export function DocumentDetail({ doc, section }: { doc: string; section?: string }) {
  const { state, clear } = useDemo()
  const m = method(doc)
  const [tab, setTab] = useControl<string>('doc-' + doc + (section ?? ''), 'Trecho')
  const highlight = !section || methodSections(m)[0]?.heading === section
  const item = m.related
  return (
    <Sheet title={version(m)}>
      <div>
        <p className="mo-note">
          Marketing / {fronts[m.front]} / {m.status}
        </p>
        <h2>{m.title}</h2>
      </div>
      <div className="mo-tools">
        {['Trecho', 'Aplicação'].map((t) => (
          <button className="ds-chip" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Trecho' ? (
        <>
          {m.status !== 'Aprovado' && (
            <p className="mo-note">Em revisão editorial. Fora das regras vigentes do assistente.</p>
          )}
          <section className="mo-stack">
            <p className="mo-note">
              {doc === 'm04' ? 'Dicionário' : doc === 'm08' ? 'Critérios em revisão' : 'Trecho do documento'} · Notion
              · {version(m)}
            </p>
            {doc === 'm04' && (
              <p>{section === 'Investimento relevante' ? <mark>{investmentClause}</mark> : investmentClause}</p>
            )}
            {m.excerpt ? (
              <blockquote>{highlight ? <mark>{m.excerpt}</mark> : m.excerpt}</blockquote>
            ) : (
              <p>Documento aprovado sem conteúdo.</p>
            )}
            {doc === 'm04' && (
              <div data-section={section === 'Pausa e escala'}>
                <Facts items={roasCriteria} />
              </div>
            )}
            {doc === 'm07' && <FrequencyTable section={highlight ? undefined : section} />}
            <p className="mo-text">{m.info}</p>
          </section>
          {doc === 'm08' && <RefRow doc="m04" />}
        </>
      ) : (
        <>
          <p className="mo-text">
            {!m.excerpt
              ? 'Defina o público antes de adotar um segmento. A M01 da frente de Meta Ads trata de outra pergunta.'
              : m.status !== 'Aprovado'
                ? 'Use o texto para revisão editorial. Uma proposta precisa de publicação antes de orientar uma regra.'
                : doc === 'm07'
                  ? 'Use uma única janela da campanha e o público correspondente.'
                  : m.info}
          </p>
          {item && (
            <Facts
              items={[
                ['Objeto', cases[item].object],
                ['Critério', version(m)],
                ['Fonte', 'Notion · 18 dez 2026'],
              ]}
            />
          )}
          {item === 'frequencia' && (
            <p className="mo-note">
              {state.audience} · {state.days} dias · {frequency(state).diagnosis}
            </p>
          )}
          {!item && <Jump path={'mapa/' + m.front}>Explorar frente</Jump>}
        </>
      )}
      {item && (
        <div className="dsx-card mo-list">
          <Row
            icon={CircleDot}
            title={cases[item].title}
            sub={
              (m.status === 'Aprovado' && m.excerpt ? 'Decisão relacionada' : 'Questão em aberto') +
              ' · ' +
              cases[item].object
            }
            href={link('decisoes/' + item)}
            onClick={clear}
          />
        </div>
      )}
      <div className="mo-tools">
        <Ask doc={doc} id={item} />
        <a className="ds-button is-ghost" href={link('mapa/' + m.front)} onClick={clear}>
          Abrir frente <ArrowUpRight />
        </a>
      </div>
    </Sheet>
  )
}
