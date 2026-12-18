import { ads, type AdId, type Brief, type State, type Task, briefFor, cases, distribution, amount } from './model'
import { Photo, Select } from './ui'

export function proposal(state: State, id: keyof typeof cases, previous?: Task): Task {
  const item = cases[id]
  const base = { title: item.task, owner: item.owner, due: '2026-12-21', why: item.why, metric: item.metric }
  if (previous)
    return previous.brief ? { ...previous, brief: { ...previous.brief, offer: state.brand.offer } } : previous
  if (id !== 'conceitos') return base
  if (!state.complete)
    return {
      ...base,
      title: 'Completar a coleta da campanha de Natal',
      why: 'A segunda página pode alterar a distribuição por conceito. Validar os identificadores e o total antes do teste.',
      metric: 'Páginas coletadas e anúncios únicos',
    }
  return { ...base, brief: briefFor(ads[0], state.brand.offer) }
}

export function BriefPreview({ brief }: { brief: Brief }) {
  const ad = ads.find((item) => item.id === brief.ad)!
  return (
    <div className="mo-brief">
      <div className="mo-line">
        <Photo ad={ad} variant="is-small" decorative />
        <span>
          {ad.product}
          <small>
            {ad.id} · {brief.offer}
          </small>
        </span>
      </div>
      <div>
        <small>A · Presente</small>
        <p>{brief.gift}</p>
      </div>
      <div>
        <small>B · Uso pessoal</small>
        <p>{brief.self}</p>
      </div>
    </div>
  )
}
export function BriefForm({ state, brief, set }: { state: State; brief: Brief; set: (b: Brief) => void }) {
  const ad = ads.find((item) => item.id === brief.ad)!
  const mix = distribution(state.labels)
  return (
    <fieldset className="mo-brief-form">
      <legend>Briefing de teste</legend>
      <p className="mo-note">Varie a promessa. Mantenha a peça, a página, a oferta e o público.</p>
      <div className="mo-tools">
        <Photo ad={ad} variant="is-small" decorative />
        <Select<AdId>
          label="Peça de referência"
          options={ads
            .filter((a) => a.product.startsWith('Colar '))
            .map((a) => [a.id, a.id + ' · ' + a.product] as const)}
          value={ad.id}
          onSelect={(id) => set({ ...brief, ad: id })}
        />
      </div>
      <p className="mo-note">
        {brief.offer}
        {mix.unknown ? ' · ' + amount(mix.unknown) + ' da campanha ainda por classificar' : ''}
      </p>
      <label>
        A · Presente
        <input
          className="ds-field"
          value={brief.gift}
          maxLength={130}
          required
          onChange={(e) => set({ ...brief, gift: e.target.value })}
        />
      </label>
      <label>
        B · Uso pessoal
        <input
          className="ds-field"
          value={brief.self}
          maxLength={130}
          required
          onChange={(e) => set({ ...brief, self: e.target.value })}
        />
      </label>
      {brief.gift.trim() === brief.self.trim() && (
        <p className="mo-note">Escolha duas mensagens diferentes para o teste.</p>
      )}
    </fieldset>
  )
}
