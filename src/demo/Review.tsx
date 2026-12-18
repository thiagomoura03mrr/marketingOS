import { useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  Database,
  FilePenLine,
  FileText,
  MessageCircle,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store,
} from 'lucide-react'
import { decisionLink, link, meetings, method, sources, version, type Line, type SourceKey } from './catalog'
import { cases, dateLabel, fronts, today, type Revision } from './model'
import { Facts, Head, Row, Select, Sheet, useDemo } from './ui'

export function Meetings({ slug }: { slug?: string }) {
  const { state, open, change } = useDemo()
  const meeting = meetings.find((m) => m.id === slug)
  const [index, setIndex] = useState(slug === 'midia' ? 1 : 0)
  if (!meeting)
    return (
      <>
        <Head title="Reuniões" lead="Selecione uma fala para guardar o contexto de uma decisão." />
        <div className="dsx-card mo-list">
          {meetings.map((m) => (
            <Row
              icon={MessageCircle}
              key={m.id}
              title={m.title}
              sub={m.date + ' · ' + m.duration + ' · ' + m.team}
              href={link('reunioes/' + m.id)}
            />
          ))}
        </div>
        <section className="ds-section">
          <h2>Revisões de metodologia</h2>
          {Object.keys(state.revisions).length ? (
            meetings.flatMap((m) =>
              m.lines.map(
                (line) =>
                  state.revisions[line.time] && (
                    <Row
                      key={line.time}
                      icon={FilePenLine}
                      title={method(line.doc).title}
                      sub={line.time + ' · ' + state.revisions[line.time].stage}
                      onClick={() => open({ kind: 'revision', line })}
                    />
                  ),
              ),
            )
          ) : (
            <p className="mo-text">
              Nenhuma proposta nesta sessão. Abra a revisão de mídia e compare a fala das 12:42 com a M04.
            </p>
          )}
        </section>
      </>
    )
  const line = meeting.lines[index]
  const rev = state.revisions[line.time]
  const linked = state.events.some((e) => e.id === line.id && e.title === 'Fala vinculada · ' + line.time)
  return (
    <>
      <Head title={meeting.title} lead={meeting.date + ' · ' + meeting.duration + ' · ' + meeting.team} />
      <div className="ds-editorial mo-meeting">
        <section className="mo-stack">
          <h2>Resumo</h2>
          <p className="mo-text">{meeting.description}</p>
          <h2>Trechos da transcrição</h2>
          {meeting.lines.map((l, i) => (
            <button className="mo-line-item" key={l.time} aria-pressed={index === i} onClick={() => setIndex(i)}>
              <span>
                <span>{l.time}</span> · {l.name}
              </span>
              <span>{l.text}</span>
            </button>
          ))}
        </section>
        <aside className="mo-context">
          <div className="mo-box mo-stack">
            <small>
              {line.time} · {line.name}
            </small>
            <h2>{cases[line.id].short}</h2>
            <button className="ds-button" onClick={() => open({ kind: 'doc', key: line.doc })}>
              <FileText />
              Consultar {version(method(line.doc))}
            </button>
            <button className="ds-button is-primary" onClick={() => open({ kind: 'revision', line })}>
              <FilePenLine />
              {rev ? 'Ver proposta' : 'Propor revisão'}
            </button>
            {rev && (
              <p className="mo-note">
                {rev.mode} · {rev.stage}
              </p>
            )}
          </div>
          <section>
            <h2>Decisão relacionada</h2>
            <Row title={cases[line.id].title} sub={cases[line.id].object} href={decisionLink(line.id)} />
            {!linked ? (
              <button
                className="ds-button"
                onClick={() =>
                  change(
                    {},
                    {
                      id: line.id,
                      title: 'Fala vinculada · ' + line.time,
                      detail: meeting.title + ' · ' + meeting.date + ' · ' + line.name + ' · ' + line.text,
                    },
                  )
                }
              >
                <Plus />
                Vincular fala à decisão
              </button>
            ) : (
              <p className="mo-note">Fala registrada no histórico da decisão.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  )
}
export function Review({ line }: { line: Line }) {
  const { state, change, close } = useDemo()
  const m = method(line.doc)
  const old = state.revisions[line.time]
  const [text, setText] = useState(old?.text ?? line.proposal)
  const [mode, setMode] = useState(old?.mode ?? (line.time === '12:42' ? 'Exceção temporária' : 'Hipótese'))
  const [date, setDate] = useState(old?.date ?? '2026-12-24')
  const save = (stage: Revision['stage']) => {
    change(
      { revisions: { ...state.revisions, [line.time]: { text, mode, date, stage } } },
      {
        id: line.id,
        title: version(m) + ' · ' + stage,
        detail:
          line.time +
          ' · ' +
          line.name +
          ' · ' +
          mode +
          (mode === 'Exceção temporária' ? ' até ' + dateLabel(date) : '') +
          ' · ' +
          text,
      },
    )
    close()
  }
  const same = old && text === old.text && mode === old.mode && date === old.date
  return (
    <Sheet title="Revisão de metodologia">
      <p className="mo-note">
        {fronts[m.front]} · {version(m)} · {m.title}
      </p>
      <div>
        <span className="mo-note">
          {line.time} · {line.name}
        </span>
        <p>“{line.text}”</p>
      </div>
      <div>
        <span className="mo-note">Texto atual · {m.status}</span>
        <blockquote>
          <mark>{m.excerpt || 'Sem conteúdo'}</mark>
        </blockquote>
      </div>
      <form
        className="mo-form"
        onSubmit={(e) => {
          e.preventDefault()
          save('Proposta')
        }}
      >
        <label>
          Texto proposto
          <textarea
            className="ds-field"
            rows={5}
            required
            maxLength={900}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <Select
          label="Tratamento da proposta"
          options={['Exceção temporária', 'Hipótese', 'Alteração permanente']}
          value={mode}
          onSelect={setMode}
        />
        {mode === 'Exceção temporária' && (
          <label>
            Válida até
            <input
              className="ds-field"
              type="date"
              min={today}
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        )}
        <p className="mo-note">
          {old ? 'Estado atual · ' + old.stage + '. ' : ''}Esta proposta fica separada do original. A publicação
          exigiria edição e nova sincronização no Notion.
        </p>
        {same && old.stage === 'Proposta' ? (
          <div className="mo-tools">
            <button type="button" className="ds-button is-primary" onClick={() => save('Para o Notion')}>
              Marcar para o Notion
            </button>
            <button type="button" className="ds-button" onClick={() => save('Arquivada')}>
              Arquivar
            </button>
          </div>
        ) : (
          <button className="ds-button is-primary" disabled={!text.trim() || !!same}>
            Salvar proposta
          </button>
        )}
      </form>
    </Sheet>
  )
}

export function BrandContext() {
  const {
    state: { brand: b },
    open,
  } = useDemo()
  return (
    <>
      <Head title="Sobre a Murano" lead="Contexto usado nas análises desta sessão.">
        <button className="ds-button" onClick={() => open({ kind: 'brand' })}>
          <Pencil />
          Editar contexto
        </button>
      </Head>
      <div className="ds-editorial mo-meeting">
        <section className="mo-stack">
          <h2>{b.name}</h2>
          <p className="mo-text">{b.focus}</p>
          <h2>Tom de voz</h2>
          <p className="mo-text">{b.tone}</p>
          <h2>Responsabilidades</h2>
          <Facts
            items={[
              ['Aprovação interna', b.owner],
              ['Mídia e criação', 'Alan'],
              ['Públicos', 'Equipe de CRM'],
            ]}
          />
        </section>
        <aside className="mo-box mo-stack">
          <span className="mo-note">Calendário comercial</span>
          <h2>Natal em prata</h2>
          <p>{b.offer}</p>
          <p className="mo-note">Até {dateLabel(b.end)} · Confirmar estoque e prazo por CEP.</p>
          <a className="ds-button" href={link('criativos')}>
            Ver campanha <ArrowRight />
          </a>
        </aside>
      </div>
      <section className="ds-section">
        <h2>Frentes de marketing</h2>
        <div className="dsx-card mo-list">
          {Object.entries(fronts).map(([key, label]) => (
            <Row key={key} title={label} href={link('mapa/' + key)} />
          ))}
        </div>
      </section>
    </>
  )
}
export function EditBrand() {
  const { state, change, close } = useDemo()
  const [b, set] = useState(state.brand)
  const field = (key: keyof typeof b, label: string, lines = false) => {
    const props = {
      value: b[key],
      className: 'ds-field',
      required: true,
      maxLength: lines ? 400 : 96,
      onChange: (e: { target: { value: string } }) => set({ ...b, [key]: e.target.value }),
    }
    return (
      <label>
        {label}
        {lines ? (
          <textarea rows={3} {...props} />
        ) : (
          <input {...props} type={key === 'end' ? 'date' : 'text'} min={key === 'end' ? today : undefined} />
        )}
      </label>
    )
  }
  return (
    <Sheet title="Editar contexto">
      <form
        className="mo-form"
        onSubmit={(e) => {
          e.preventDefault()
          change(
            { brand: b },
            {
              title: 'Contexto da marca atualizado',
              detail: b.name + ' · ' + b.offer + ' até ' + dateLabel(b.end),
              link: 'murano',
            },
          )
          close()
        }}
      >
        {field('name', 'Marca')}
        {field('focus', 'Posicionamento', true)}
        {field('tone', 'Tom de voz', true)}
        {field('offer', 'Oferta de Natal')}
        {field('end', 'Final da oferta')}
        {field('owner', 'Responsável pela aprovação')}
        <p className="mo-note">A oferta aparece na campanha, nas fontes e na decisão de verba.</p>
        <button className="ds-button is-primary" disabled={Object.values(b).some((x) => !x.trim())}>
          Salvar contexto
        </button>
      </form>
    </Sheet>
  )
}

const icons = {
  dashboard: Database,
  meta: BadgeCheck,
  board: NotebookPen,
  shopify: ShoppingBag,
  klaviyo: Store,
  notion: FileText,
  calendar: CalendarDays,
}
export function Sources() {
  const { state, open } = useDemo()
  const data = sources(state)
  const keys = Object.keys(data) as SourceKey[]
  return (
    <div className="dsx-sources">
      <Head title="Fontes de informação" lead="Confira o alcance de cada fonte antes de decidir." />
      <h3>Dados da operação</h3>
      <div className="dsx-card mo-list">
        {keys.map((key) => (
          <Row
            key={key}
            icon={icons[key]}
            title={data[key].title}
            sub={data[key].subtitle}
            end={<span className="ds-badge">{data[key].status}</span>}
            onClick={() => open({ kind: 'source', key })}
          />
        ))}
      </div>
      <h3>Referências da equipe</h3>
      <div className="dsx-card mo-list">
        {state.notes.map((n, i) => (
          <details key={i}>
            <summary className="dsx-row">
              <FileText />
              <span>
                {n.title}
                <small>Em revisão · somente nesta aba</small>
              </span>
              <ChevronRight />
            </summary>
            <p>{n.text}</p>
          </details>
        ))}
        <div className="dsx-manual">
          <h2>Adicionar uma referência</h2>
          <p>As notas ficam em revisão e fora das regras do assistente.</p>
          <button className="ds-button" onClick={() => open({ kind: 'note' })}>
            <Plus />
            Adicionar nota
          </button>
        </div>
      </div>
    </div>
  )
}
export function SourceDetail({ source }: { source: SourceKey }) {
  const { state, change, go } = useDemo()
  const item = sources(state)[source]
  return (
    <Sheet title={item.title}>
      <p>{item.subtitle}</p>
      <Facts
        items={[
          ['Cobertura', item.status],
          ['Atualização simulada', item.time],
          ['Acesso', 'Demonstração local'],
        ]}
      />
      <p className="mo-text">{item.body}</p>
      {source === 'board' && (
        <div className="mo-box mo-stack">
          <h3>Testar uma falha de coleta</h3>
          <p className="mo-note">Com apenas a primeira página disponível, a campanha deixa de mostrar percentuais.</p>
          <button
            className="ds-button"
            onClick={() =>
              change(
                { complete: !state.complete },
                {
                  id: 'conceitos',
                  title: state.complete ? 'Coleta incompleta' : 'Coleta restaurada',
                  detail: 'Board de criativos · ' + (state.complete ? '1 de 2 páginas' : '2 de 2 páginas'),
                },
              )
            }
          >
            <RefreshCw />
            {state.complete ? 'Simular página ausente' : 'Restaurar coleta'}
          </button>
        </div>
      )}
      <button className="ds-button is-primary" onClick={() => go(item.link)}>
        {item.action}
        <ArrowRight />
      </button>
    </Sheet>
  )
}
export function NewNote() {
  const { state, change, close } = useDemo()
  const [title, setTitle] = useState(''),
    [text, setText] = useState('')
  return (
    <Sheet title="Adicionar referência" compact>
      <form
        className="mo-form"
        onSubmit={(e) => {
          e.preventDefault()
          change(
            { notes: [{ title, text }, ...state.notes] },
            { title: 'Referência em revisão', detail: title, link: 'fontes' },
          )
          close()
        }}
      >
        <label>
          Título
          <input
            className="ds-field"
            maxLength={90}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>
        <label>
          Nota de exemplo
          <textarea
            className="ds-field"
            rows={5}
            value={text}
            maxLength={1600}
            onChange={(e) => setText(e.target.value)}
            required
          />
        </label>
        <p className="mo-note">Use um exemplo sem dados pessoais. Esta nota fica na sessão da demonstração.</p>
        <button className="ds-button is-primary" disabled={!title.trim() || !text.trim()}>
          <Check />
          Salvar para revisão
        </button>
      </form>
    </Sheet>
  )
}
