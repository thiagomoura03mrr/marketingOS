import { useState, type ReactNode } from 'react'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, AudioLines, Bookmark, ChartPie,
  ChevronDown, ChevronRight, FileText, Images, Mail, Plus, Search,
} from 'lucide-react'
import { link, normalize, type Copy } from './catalog'
import { metrics, months, series, Sparkline } from './Analysis'
import './components.css'

export const componentGroups = ['Botões', 'Campos e seleção', 'Estados e variações', 'Sugestões', 'Alertas', 'Cartões e listas', 'Gráficos e tabelas']
const topics = [
  ['Criativos', Images], ['Mídia', ChartPie], ['CRM', Mail], ['Reuniões', AudioLines],
] as const

function Row({ index, children, copy, vars }: { index: number; children: ReactNode; copy?: Copy; vars: string[] }) {
  return (
    <section className="ds-sample">
      <div>{componentGroups[index]}</div>
      <div className="ds-sample-control">{children}</div>
      {copy && <div className="ds-refs">{vars.map(name =>
        <button key={name} title={'Copiar --' + name} onClick={() => copy('var(--' + name + ')')}>--{name}</button>
      )}</div>}
    </section>
  )
}

export function ComponentSamples({ copy }: { copy?: Copy }) {
  const [saved, setSaved] = useState(false)
  const [filter, setFilter] = useState('')
  const [topic, setTopic] = useState('')
  const [period, setPeriod] = useState('Últimos 7 dias')
  const [open, setOpen] = useState(false)
  const bookmark = saved ? 'Remover dos favoritos' : 'Adicionar aos favoritos'
  const matches = topics.filter(([label]) => normalize(label).includes(normalize(filter.trim())))
  const [gain, loss] = period === 'Hoje' ? ['0,9', '0,8'] : period === 'Últimos 7 dias' ? ['12,4', '3,2'] : ['6,7', '1,2']
  return (
    <div className="ds-samples">
      <Row index={0} copy={copy} vars={['action-primary', 'border-strong', 'action-ghost-text', 'radius-md', 'height-control']}>
        <a className="ds-button is-primary" href={link('assistente')}>Responder</a>
        <a className="ds-button" href={link('fontes')}><Plus />Adicionar</a>
        <a className="ds-button is-ghost" href={link('analise')}>Ver análise <ArrowRight /></a>
        <button className="ds-button is-icon" aria-pressed={saved} aria-label={bookmark} title={bookmark}
          onClick={() => setSaved(!saved)}><Bookmark fill={saved ? 'currentColor' : 'none'} /></button>
      </Row>
      <Row index={1} copy={copy} vars={['text-placeholder', 'border-strong', 'border-focus', 'radius-md']}>
        <label className="ds-filter"><Search />
          <input value={filter} type="search" aria-label="Buscar sugestões" placeholder="Buscar sugestões"
            onChange={e => setFilter(e.target.value)} />
        </label>
        <label className="ds-select">
          <select className="ds-button" aria-label="Período das variações" value={period} onChange={e => setPeriod(e.target.value)}>
            <option>Hoje</option><option>Últimos 7 dias</option><option>Últimos 30 dias</option>
          </select>
          <ChevronDown />
        </label>
      </Row>
      <Row index={2} copy={copy} vars={['border-default', 'radius-full', 'status-success-text', 'status-error-text']}>
        <span className="ds-badge">Em andamento</span>
        <a className="ds-pill" href={link('assistente')}>2 pontos de atenção<ChevronRight /></a>
        <span className="ds-up" aria-label={'Aumento de ' + gain + '%'}><ArrowUpRight />{gain}%</span>
        <span className="ds-down" aria-label={'Queda de ' + loss + '%'}><ArrowDownRight />{loss}%</span>
      </Row>
      <Row index={3} copy={copy} vars={['action-chip', 'action-chip-hover', 'radius-full']}>
        {matches.length ? matches.map(([name, Icon]) => (
          <button className="ds-chip" key={name} aria-pressed={topic === name}
            onClick={() => setTopic(topic === name ? '' : name)}><Icon />{name}</button>
        )) : <span>Nenhuma sugestão encontrada.</span>}
      </Row>
      {copy && <>
        <Row index={4} copy={copy} vars={['surface-elevated', 'radius-lg', 'height-callout']}>
          <div className="ds-callout">
            <div>Dois criativos aguardam revisão<small>Campanha de presentes</small></div>
            <button className="ds-button is-primary" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Ocultar' : 'Revisar'}
            </button>
          </div>
          {open && <p>Revise a abertura do vídeo de unboxing e a chamada final do carrossel.</p>}
        </Row>
        <Row index={5} copy={copy} vars={['surface-sunken', 'radius-xl', 'space-4']}>
          <a href={link('fontes')} className="ds-item"><FileText />Briefing de criativos<ChevronRight /></a>
        </Row>
        <Row index={6} copy={copy} vars={['surface-raised', 'border-chart-axis', 'data-sparkline', 'accent-info']}>
          <a href={link('analise')} className="ds-button">Explorar dados por canal <ArrowRight /></a>
        </Row>
      </>}
    </div>
  )
}

// A wide editorial layout pairs a compact data list with a related feature.
function Editorial({ masked, month }: { masked: boolean; month: number }) {
  return (
    <section className="ds-editorial ds-section">
      <div>
        <div className="ds-heading">
          <h3>Indicadores de {months[month].toLowerCase()}</h3>
          <a href={link('analise')} className="ds-button is-ghost">Ver todos <ArrowRight /></a>
        </div>
        {metrics.map(([key, label, format]) => (
          <a key={key} className="ds-figure" href={link('analise')}>
            {label}
            {!masked && <Sparkline data={series.map(item => item[key])} index={month} />}
            <span>{masked ? '••••••' : format(series[month][key])}</span>
          </a>
        ))}
      </div>
      <a className="ds-feature" href={link('fontes')}>
        <svg viewBox="0 0 360 148" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) =>
            <path key={i} d={`M-10 ${i * 4} C128 ${-145 + 9 * i} 205 ${220 - 7 * i} 380 ${26 + 2 * i}`}
              stroke="currentColor" fill="none" opacity={.26 + .01 * i} />)}
        </svg>
        <div>
          <h2>Campanha de presentes</h2>
          <p>Consulte o briefing dos criativos, o plano de mídia e o calendário de CRM.</p>
          <span>Ver materiais <ArrowRight /></span>
        </div>
      </a>
    </section>
  )
}

export function Components({ copy, masked, month }: { copy: Copy; masked: boolean; month: number }) {
  return (
    <>
      <h1>Componentes</h1>
      <p className="ds-lead">Teste os controles e clique em um token para copiar sua variável CSS.</p>
      <div className="ds-section"><ComponentSamples copy={copy} /></div>
      <Editorial masked={masked} month={month} />
    </>
  )
}
