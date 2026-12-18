import { useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronRight, Copy as CopyIcon, Search } from 'lucide-react'
import { examples, foundations, groups, link, normalize, pages, tokens, type Copy, type Token } from './catalog'
import { ComponentSamples } from './Components'
import './foundations.css'

type Foundation = typeof foundations[number]
const swatches = ['border-strong', 'text-muted', 'data-sparkline', 'text-secondary', 'text-emphasis', 'text-primary']

function Cover({ id }: { id: Foundation }) {
  return (
    <svg className="ds-cover" viewBox="0 0 240 130" aria-hidden="true">
      {id === 'cores' && swatches.map((swatch, i) =>
        <circle key={swatch} cx={68 + 21 * i} cy="65" r="33" fill={`var(--${swatch})`} />)}
      {id === 'tipografia' && <>
        <path d="M35 38H205M35 81H205M35 95H205" stroke="var(--border-strong)" strokeDasharray="3 3" />
        <path d="M35 66H205" stroke="var(--border-default)" strokeDasharray="3 3" />
        <text className="ds-display" fill="currentColor" textAnchor="middle" x="118" y="82" fontSize="68">Ag</text>
      </>}
      {id === 'layout' && <g fill="none">
        {Array.from({length: 7}, (_, i) =>
          <rect key={i} x={52 + i * 8} y={22 + i * 5} width={136 - i * 16} height={86 - i * 10}
            rx={10 - i} stroke="var(--text-emphasis)" opacity={.18 + .135 * i} />)}
        <path stroke="var(--text-subtle)" d="M36 22h168M36 108h168M52 12v106M188 12v106" strokeDasharray="2 4" />
        {[52,188].flatMap(x => [22,108].map(y =>
          <path key={x + '-' + y} transform={`translate(${x} ${y})`} d="M-4 0h8M0 -4v8" stroke="var(--text-secondary)" />))}
      </g>}
    </svg>
  )
}

export function Overview() {
  return (
    <>
      <div className="ds-title"><h1>Design System</h1><span className="ds-badge">v0.1</span></div>
      <div className="ds-heading">
        <p className="ds-lead">Biblioteca de interface do MarketingOS</p>
        <a href="#mvp" className="ds-button">Abrir MVP <ArrowUpRight /></a>
      </div>
      <section className="ds-section">
        <h2>Fundamentos</h2>
        <div className="ds-covers">
          {foundations.map(id => (
            <a key={id} href={link(id)}>
              <Cover id={id} />
              <div><span>{pages[id]}</span><small>{tokens.filter(t => t.page === id).length} tokens</small><ChevronRight /></div>
            </a>
          ))}
        </div>
      </section>
      <section className="ds-section">
        <div className="ds-heading"><h2>Componentes</h2>
          <a className="ds-button is-ghost" href={link('componentes')}>Ver todos <ArrowRight /></a>
        </div>
        <ComponentSamples />
      </section>
      <section className="ds-section">
        <h2>Telas de exemplo</h2>
        <div className="ds-pages">
          {examples.map((id, i) => <a key={id} href={link(id)}>
            {pages[id]}<small>{['Perguntas e sugestões', 'Indicadores e campanhas', 'Documentos e conexões'][i]}</small><ArrowUpRight />
          </a>)}
        </div>
      </section>
    </>
  )
}

const specimen = [
  ['4xl', 'Análise de mídia'], ['3xl', 'Oi, Thiago'], ['2xl', 'Investimento por canal'],
  ['xl', 'R$ 21,53'], ['lg', 'Dezembro de 2026'], ['md', 'Como avaliar um criativo?'],
  ['base', 'Fontes de informação'], ['sm', 'Em andamento'], ['xs', 'Atualizado em 18/12/26'],
]
const cssValue = (name: string) => 'var(--' + name + ')'

function TypeScale({ copy }: { copy: Copy }) {
  const [sample, setSample] = useState('')
  return (
    <>
      <input className="ds-field" aria-label="Testar tipografia" placeholder="Digite para testar a escala" maxLength={70}
        value={sample} onChange={e => setSample(e.target.value)} />
      {specimen.map(([size, title], i) => {
        const name = 'text-' + size
        const leading = 'leading-' + size
        return (
          <div key={name} className="ds-type-row">
            <span className={i < 3 ? 'ds-display' : ''} style={{ fontSize: cssValue(name), lineHeight: cssValue(leading) }}>
              {sample || title}
            </span>
            <button title={'Copiar --' + name} onClick={() => copy(cssValue(name))}>{name}</button>
            <button title={'Copiar --' + leading} onClick={() => copy(cssValue(leading))}>
              {[name, leading].map(key => tokens.find(t => t.name === key)?.value).join(' / ')}
            </button>
          </div>
        )
      })}
    </>
  )
}

function Sample({ token }: { token: Token }) {
  const val = cssValue(token.name)
  if (token.page === 'cores') return <i className="ds-swatch" style={{ background: val }} />
  switch (token.group) {
    case 'Espaçamento': case 'Alturas': return <i className="ds-measure" style={{ width: val }} />
    case 'Espessuras': return <i className="ds-weight" style={{ height: val }} />
    case 'Raios': return <i className="ds-radius" style={{ borderRadius: val }} />
    case 'Pesos': return <span style={{ fontWeight: val }}>MarketingOS</span>
    case 'Entreletras': return <span style={{ letterSpacing: val }}>MURANO</span>
    case 'Sombras': return <i className="ds-shadow" style={{ boxShadow: val }} />
    case 'Larguras': return <i className="ds-measure" style={{width: `calc(${val} / 8)`}} />
    case 'Famílias': return <span style={{ fontFamily: val, fontSize: 'var(--text-2xl)' }}>
      {token.name === 'font-display' ? 'Newsreader' : 'Inter'}
    </span>
  }
}

function TokenLine({ token, copy }: { token: Token; copy: Copy }) {
  return (
    <div className="ds-token">
      <button onClick={() => copy(cssValue(token.name))} title={'Copiar ' + cssValue(token.name)}>
        <Sample token={token} />
        <span>{token.name}</span>
        {token.note && <small>{token.note}</small>}
      </button>
      <button onClick={() => copy(token.value)} title={'Copiar valor de ' + token.name}>{token.value}<CopyIcon /></button>
    </div>
  )
}

export function Foundations({ page, copy }: { page: Foundation; copy: Copy }) {
  const [filter, setFilter] = useState('')
  const list = tokens.filter(t => t.page === page && normalize(t.name + ' ' + t.group + ' ' + t.value)
    .includes(normalize(filter.trim()).replace(/^--/, '')))
  const introduction = {
    cores: 'Neutros quentes definem a profundidade. A cor destaca dados e estados.',
    tipografia: 'Newsreader nos títulos editoriais. Inter nos controles, textos e números tabulares.',
    layout: 'A escala parte de 4 px. Cada largura indica o limite do conteúdo em telas grandes.',
  }
  return (
    <>
      <h1>{pages[page]}</h1>
      <p className="ds-lead">{introduction[page]}</p>
      <div className="ds-token-tools">
        <span>Clique no nome para copiar a variável ou no valor para copiá-lo.</span>
        {page === 'cores' && <label className="ds-filter"><Search />
          <input type="search" placeholder="Filtrar cores" aria-label="Filtrar cores" value={filter} onChange={e => setFilter(e.target.value)} />
        </label>}
      </div>
      {!list.length && <p>Nenhuma cor encontrada.</p>}
      {groups.filter(([, , owner]) => owner === page).map(([group]) => {
        const subset = list.filter(t => t.group === group)
        if (!subset.length) return null
        return (
          <section className="ds-section" key={group}>
            <h2>{group}</h2>
            {group === 'Escala' ? <TypeScale copy={copy} /> :
              subset.map(t => <TokenLine key={t.name} token={t} copy={copy} />)}
          </section>
        )
      })}
    </>
  )
}
