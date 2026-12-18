import { useState } from 'react'
import { ArrowRight, ChevronRight, Database, ListFilter, SquareArrowOutUpRight } from 'lucide-react'
import {
  ads,
  amount,
  campaignSpend,
  concepts,
  dateLabel,
  distribution,
  number,
  percent,
  period,
  reason,
  units,
  type Ad,
  type Concept,
} from './model'
import { decisionLink, link } from './catalog'
import { Ask, Facts, Filter, Head, Jump, Photo, Row, Select, Sheet, useDemo } from './ui'
import { norm } from './model'
import { useControl } from './navigation'

export function SpendMix({ onPick }: { onPick?: (value: Concept) => void }) {
  const { state, open } = useDemo()
  const d = distribution(state.labels)
  const [basis, setBasis] = useControl<string>('basis', 'Total rastreado')
  const all = basis === 'Total rastreado'
  const base = all ? campaignSpend : d.classified
  if (!state.complete)
    return (
      <div className="ds-callout">
        <div>
          Falta a segunda página de anúncios<small>Participações indisponíveis até completar a coleta.</small>
        </div>
        <button className="ds-button" onClick={() => open({ kind: 'source', key: 'board' })}>
          Conferir coleta
        </button>
      </div>
    )
  const values = [d.gift, d.self, d.unknown]
  return (
    <div className="mo-mix">
      <div className="mo-line">
        <Select
          label="Base de cálculo"
          value={basis}
          options={['Total rastreado', 'Só classificados']}
          onSelect={setBasis}
        />
        <span>{amount(base)}</span>
      </div>
      {base > 0 && (
        <div className="dsa-distribution" aria-hidden>
          {values.map((n, i) => (
            <i key={i} hidden={!n || (!all && i === 2)} style={{ flex: n }} />
          ))}
        </div>
      )}
      <div className="mo-legend" aria-live="polite">
        {concepts.map((concept, i) => {
          if (!all && i === 2) return null
          const body = (
            <>
              <i />
              <span>{i === 2 ? 'Por classificar' : concept}</span>
              <span>{amount(values[i])}</span>
              <span>{base ? percent(values[i] / base) : '—'}</span>
              {onPick && <ChevronRight />}
            </>
          )
          return onPick ? (
            <button key={concept} onClick={() => onPick(concept)}>
              {body}
            </button>
          ) : (
            <div key={concept}>{body}</div>
          )
        })}
      </div>
      <p className="mo-note">
        {!base
          ? 'Nenhum anúncio classificado. Selecione o total rastreado para ver o gasto.'
          : !all
            ? amount(d.unknown) +
              ' fora desta conta. Sobre o total rastreado, Presente representa ' +
              percent(d.min) +
              '.'
            : d.unknown
              ? 'Conforme a classificação das peças restantes, Presente pode ficar entre ' +
                percent(d.min) +
                ' e ' +
                percent(d.max) +
                '.'
              : 'Todos os anúncios têm um conceito confirmado.'}
      </p>
    </div>
  )
}

export function AdRow({ ad }: { ad: Ad }) {
  const { state, open } = useDemo()
  return (
    <Row
      thumb={<Photo ad={ad} variant="is-small" decorative />}
      title={ad.name}
      sub={ad.id + ' · ' + (state.labels[ad.id] === 'Pendente' ? reason(ad.id) : state.labels[ad.id])}
      end={<span className="mo-value">{amount(ad.spend)}</span>}
      onClick={() => open({ kind: 'ad', id: ad.id })}
    />
  )
}

export function Creatives({ filter }: { filter?: string }) {
  const { state, open } = useDemo()
  const d = distribution(state.labels)
  const [selected, setSelected] = useControl<Concept | 'Todos'>(
    'concept',
    filter === 'pendentes' ? 'Pendente' : 'Todos',
  )
  const [query, setQuery] = useControl<string>('search', '')
  const [sort, setSort] = useControl<string>('order', 'Campanha')
  const complete = state.complete
  const all = complete ? [...ads] : ads.slice(0, 3)
  const filtered = all.filter(
    (a) =>
      (selected === 'Todos' || selected === state.labels[a.id]) &&
      norm([a.name, a.product, a.piece, a.id].join(' ')).includes(norm(query)),
  )
  if (sort === 'Maior gasto') filtered.sort((a, b) => b.spend - a.spend)
  if (sort === 'Maior ROAS') filtered.sort((a, b) => b.revenue / b.spend - a.revenue / a.spend)
  return (
    <>
      <Head title="Natal em prata" lead={'Meta Ads · Conta 04 · ' + period}>
        <button className="ds-button" onClick={() => open({ kind: 'source', key: 'board' })}>
          <Database />
          Origem dos dados
        </button>
      </Head>
      <div className="ds-editorial mo-campaign">
        <section>
          <h2>Investimento por conceito</h2>
          <SpendMix
            onPick={(label) => {
              setSelected(label)
              setQuery('')
            }}
          />
        </section>
        <aside className="mo-box">
          <span className="mo-note">Oferta até {dateLabel(state.brand.end)}</span>
          <h2>{state.brand.offer}</h2>
          <p>
            {!complete
              ? 'Um recorte parcial pode esconder anúncios sem conceito.'
              : d.pending.length
                ? units(d.pending.length, 'anúncio aguarda', 'anúncios aguardam') +
                  ' classificação. Comece por ' +
                  d.pending[0].id +
                  ', com ' +
                  amount(d.pending[0].spend) +
                  ' de gasto.'
                : 'Todos os conceitos foram revisados. Compare promessas para a mesma peça.'}
          </p>
          <a className="ds-button" href={decisionLink('conceitos')}>
            Abrir decisão <ArrowRight />
          </a>
        </aside>
      </div>
      <section className="ds-section">
        <div className="ds-heading">
          <h2>
            Anúncios{' '}
            <small>
              {filtered.length} de {all.length}
            </small>
          </h2>
          <button className="ds-button is-ghost" onClick={() => open({ kind: 'ask', id: 'conceitos' })}>
            Perguntar <SquareArrowOutUpRight />
          </button>
        </div>
        <div className="mo-tools">
          <Filter label="Buscar peça ou anúncio" value={query} onChange={setQuery} />
          <Select<Concept | 'Todos'>
            label="Filtrar por conceito"
            value={selected}
            onSelect={setSelected}
            options={['Todos', 'Presente', 'Uso pessoal', ['Pendente', 'Por classificar']]}
          />
          <Select
            label="Ordenar anúncios"
            value={sort}
            options={['Campanha', 'Maior gasto', 'Maior ROAS']}
            onSelect={setSort}
          />
        </div>
        <div className="mo-gallery">
          {filtered.map((ad) => (
            <button key={ad.id} className="mo-ad" onClick={() => open({ kind: 'ad', id: ad.id })}>
              <Photo ad={ad} decorative />
              <span className="mo-line">
                <span>{ad.name}</span>
                <small>{ad.id}</small>
              </span>
              <span className="mo-note">
                {amount(ad.spend)} · ROAS {number(ad.revenue / ad.spend)}×
              </span>
              <span className="mo-note">
                {state.labels[ad.id] === 'Pendente' && <i className="mo-dot" />}
                {state.labels[ad.id] === 'Pendente' ? reason(ad.id) : state.labels[ad.id]}
              </span>
            </button>
          ))}
        </div>
        {!filtered.length && (
          <div className="mo-empty">
            <ListFilter />
            <p>Nenhum anúncio neste filtro.</p>
            <button
              className="ds-button"
              onClick={() => {
                setSelected('Todos')
                setQuery('')
              }}
            >
              Ver todos
            </button>
          </div>
        )}
      </section>
    </>
  )
}

export function AdDetail({ ad }: { ad: Ad }) {
  const { state, change, close, clear } = useDemo()
  const before = state.labels[ad.id]
  const [selected, select] = useState(before)
  const [checked, check] = useState(false)
  const needsLink = before === 'Pendente' && (ad.id === 'A17' || ad.id === 'A23')
  const labels = { ...state.labels, [ad.id]: selected }
  const d = distribution(labels)
  const save = () => {
    if (before === selected || (needsLink && !checked)) return
    change(
      { labels },
      {
        title: ad.id + ' · ' + selected,
        id: 'conceitos',
        detail: ad.name + ' · ' + ad.piece + ' · ' + before + ' → ' + selected + ' · ' + amount(ad.spend),
      },
    )
    close()
  }
  return (
    <Sheet title={ad.id + ' · ' + ad.name}>
      <p className="mo-note">Natal em prata · Conta 04 · {period}</p>
      <Photo ad={ad} variant="is-detail" />
      <div>
        <h3>{ad.product}</h3>
        <p className="mo-text">“{ad.copy}”</p>
      </div>
      <Facts
        items={[
          ['Investimento', amount(ad.spend)],
          ['Receita atribuída pelo Meta', amount(ad.revenue)],
          ['ROAS Meta', number(ad.revenue / ad.spend) + '×'],
        ]}
      />
      <section className="mo-stack">
        <h2>Conceito da peça</h2>
        <p className="mo-note">
          {before === 'Pendente' ? reason(ad.id) : 'Vínculo confirmado'} · {ad.piece} · Imagem
        </p>
        {needsLink && (
          <label className="mo-check">
            <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />
            Confirmo que a peça {ad.piece} corresponde ao anúncio {ad.id}.
          </label>
        )}
        <div className="mo-tools" role="group" aria-label="Conceito principal">
          {concepts.map((c) => (
            <button className="ds-chip" key={c} aria-pressed={selected === c} onClick={() => select(c)}>
              {c}
            </button>
          ))}
        </div>
        {before !== selected && (
          <p className="mo-note" aria-live="polite">
            {state.complete
              ? 'Após salvar, Presente representa ' +
                percent(d.min) +
                ' do total e restam ' +
                amount(d.unknown) +
                ' por classificar.'
              : 'A coleta está incompleta.'}
          </p>
        )}
      </section>
      <div className="mo-tools">
        <Jump path={'decisoes/' + (ad.id === 'A12' ? 'vencedor' : 'conceitos')}>
          {ad.id === 'A12' ? 'Analisar escala' : 'Ver decisão'}
        </Jump>
        <a className="ds-button is-ghost" href={link('criativos')} onClick={clear}>
          Ver campanha
        </a>
        <Ask id={ad.id === 'A12' ? 'vencedor' : 'conceitos'} label="Perguntar" />
      </div>
      <div className="mo-tools mo-sticky-actions">
        <button
          className="ds-button is-primary"
          disabled={selected === before || (needsLink && !checked)}
          onClick={save}
        >
          Salvar classificação
        </button>
        <button className="ds-button is-ghost" onClick={close}>
          Cancelar
        </button>
      </div>
    </Sheet>
  )
}
