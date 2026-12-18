// Recorte inteiramente local. A data fixa garante que os resultados da demonstração sejam reproduzíveis.
export const today = '2026-12-18'
export const period = '4 a 17 dez 2026'
export const dateLabel = (value: string) => value.split('-').reverse().join('/')
export const amount = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
  .format
export const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format
export const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format
export const norm = (str: string) =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export const units = (n: number, single: string, plural: string) => number(n) + ' ' + (n === 1 ? single : plural)

export const ads = [
  {
    id: 'A12',
    tile: 0,
    name: 'Um coração de prata',
    product: 'Colar Coração',
    copy: 'Um jeito de dizer que pensou nela.',
    spend: 1200,
    revenue: 6480,
    piece: 'P08',
  },
  {
    id: 'A17',
    tile: 4,
    name: 'Elos que ficam',
    product: 'Colar Elos',
    copy: 'Para quem está sempre ao seu lado.',
    spend: 1100,
    revenue: 4609,
    piece: 'P11',
  },
  {
    id: 'A23',
    tile: 5,
    name: 'O seu par',
    product: 'Duo de anéis',
    copy: 'Uma combinação para chamar de sua.',
    spend: 600,
    revenue: 2130,
    piece: 'P14',
  },
  {
    id: 'A14',
    tile: 2,
    name: 'O laço vermelho',
    product: 'Embalagem de Natal',
    copy: 'Seu presente de Natal já chega pronto para encantar.',
    spend: 4800,
    revenue: 21600,
    piece: 'P09',
  },
  {
    id: 'A19',
    tile: 3,
    name: 'No pulso',
    product: 'Pulseira Riviera',
    copy: 'Seu brilho de todos os dias.',
    spend: 1400,
    revenue: 5782,
    piece: 'P12',
  },
  {
    id: 'A21',
    tile: 1,
    name: 'Dupla de argolas',
    product: 'Argolas Bold',
    copy: 'Misture volumes e encontre seu estilo.',
    spend: 900,
    revenue: 3465,
    piece: 'P13',
  },
] as const
export type Ad = (typeof ads)[number]
export type AdId = Ad['id']
export const concepts = ['Presente', 'Uso pessoal', 'Pendente'] as const
export type Concept = (typeof concepts)[number]
export const reason = (id: AdId) =>
  id === 'A17' ? 'Sem vínculo com o board' : id === 'A23' ? 'Vínculo em revisão' : 'Sem conceito confirmado'
export const campaignSpend = ads.reduce((n, item) => n + item.spend, 0)
export function distribution(labels: Record<AdId, Concept>) {
  const sum = (label: Concept) => ads.reduce((n, item) => n + (labels[item.id] === label ? item.spend : 0), 0)
  const pending = ads.filter((a) => labels[a.id] === 'Pendente').sort((a, b) => b.spend - a.spend)
  const gift = sum('Presente')
  const self = sum('Uso pessoal')
  const unknown = sum('Pendente')
  return {
    pending,
    gift,
    self,
    unknown,
    classified: gift + self,
    min: gift / campaignSpend,
    max: (gift + unknown) / campaignSpend,
  }
}

export const fronts = { meta: 'Meta Ads', crm: 'CRM', cro: 'CRO' }
export type Front = keyof typeof fronts
export const cases = {
  conceitos: {
    title: 'Quanto da verba depende de uma só ideia?',
    short: 'Verba por conceito',
    front: 'meta',
    object: 'Natal em prata',
    owner: 'Alan',
    source: 'board',
    task: 'Testar duas promessas para o mesmo colar',
    why: 'Comparar presente e uso pessoal com produto, oferta, público e página iguais. Rever se o custo por pedido cair sem reduzir a margem.',
    metric: 'Custo por pedido e margem de contribuição',
    question: 'Quanto ainda falta classificar?',
  },
  vencedor: {
    title: 'Já podemos escalar o A12?',
    short: 'Escala do anúncio A12',
    front: 'meta',
    object: 'A12 · Um coração de prata',
    owner: 'Thiago',
    source: 'meta',
    method: 'm04',
    task: 'Validar a atribuição e o orçamento do A12',
    why: 'Conferir a janela de atribuição, o orçamento histórico e a meta de escala antes de testar um aumento de verba.',
    metric: 'ROAS na fonte definida e participação no orçamento',
    question: 'O A12 é um vencedor?',
  },
  frequencia: {
    title: 'A campanha está repetindo demais?',
    short: 'Frequência de mídia',
    front: 'meta',
    object: 'C12 · Coleção Essenciais',
    owner: 'Alan',
    source: 'meta',
    method: 'm07',
    task: 'Revisar a frequência da campanha C12',
    why: 'Checar o alcance único da janela e comparar custo por pedido e conversão antes de trocar o criativo.',
    metric: 'Frequência e custo por pedido',
    question: 'O que a M07 recomenda?',
  },
  crm: {
    title: 'Quem deve receber o guia de presentes?',
    short: 'Público do guia de Natal',
    front: 'crm',
    object: 'Guia de presentes',
    owner: 'Equipe de CRM',
    source: 'klaviyo',
    method: 'crm01',
    task: 'Validar o segmento do guia de Natal',
    why: 'Excluir contatos sem consentimento e compradores recentes. Aprovar a regra de elegibilidade antes de preparar o fluxo.',
    metric: 'Contatos elegíveis e pedidos por destinatário',
    question: 'Quem entra no segmento de CRM?',
  },
  cro: {
    title: 'A página do colar perdeu conversão?',
    short: 'Conversão da página',
    front: 'cro',
    object: 'Página do Colar Elos',
    owner: 'Equipe de e-commerce',
    source: 'shopify',
    task: 'Conferir a origem das sessões no celular',
    why: 'Comparar as mesmas origens em cada dispositivo. Considerar um teste da página apenas se houver queda dentro de grupos comparáveis.',
    metric: 'Pedidos por sessão na página do Colar Elos',
    question: 'A conversão caiu em cada dispositivo?',
  },
} as const
export type CaseId = keyof typeof cases
export const caseIds = Object.keys(cases) as CaseId[]
export const scope = (id: CaseId) =>
  id === 'crm'
    ? 'Klaviyo · 18 dez 2026'
    : id === 'cro'
      ? 'Loja · 4 a 17 dez 2026'
      : id === 'frequencia'
        ? 'Conta 04 · até 17 dez 2026'
        : 'Conta 04 · ' + period

export const statuses = {
  open: 'Em análise',
  draft: 'Rascunho',
  approved: 'A medir',
  later: 'Adiada',
  closed: 'Concluída',
  skipped: 'Dispensada',
}
export type Status = keyof typeof statuses
export type Brief = { ad: AdId; gift: string; self: string; offer: string }
export type Task = { title: string; owner: string; due: string; why: string; metric: string; brief?: Brief }
export function briefFor(ad: Ad, offer: string): Brief {
  return {
    ad: ad.id,
    offer,
    gift: 'Para quem faz parte da sua história.',
    self: 'Escolha um brilho que seja só seu.',
  }
}
export function briefLabel(brief?: Brief) {
  if (!brief) return ''
  return [brief.ad, brief.offer, 'A · Presente · ' + brief.gift, 'B · Uso pessoal · ' + brief.self].join(' / ')
}
export const samples: Record<CaseId, string> = {
  conceitos:
    'Com R$ 1.200 em cada versão, A gerou 24 pedidos a R$ 50 e B gerou 30 a R$ 40. O prazo de entrega mudou no segundo dia. A margem ainda precisa de validação.',
  vencedor:
    'O orçamento histórico não foi confirmado. O ROAS atribuído pelo Meta ficou acima do último clique. A janela oficial ainda está em revisão.',
  frequencia:
    'A equipe conferiu o alcance único da campanha. A oferta mudou durante a janela e afetou a comparação do custo por pedido.',
  crm: 'O time revisou as exclusões de consentimento e compra recente. A aprovação da regra de entrada continua pendente.',
  cro: 'A conversão por dispositivo permaneceu estável. Ainda faltou isolar a origem do tráfego em cada dispositivo.',
}
export type Resolution = { outcome: string; observation: string; conclusion: string }
export type Entry = {
  status: Status
  task?: Task
  baseline?: string
  resolution?: Resolution
  reason?: string
  resume?: string
}
export type Event = { title: string; detail: string; id?: CaseId; link?: string }
export type Revision = { text: string; mode: string; date: string; stage: 'Proposta' | 'Para o Notion' | 'Arquivada' }
export const brand = {
  name: 'Murano Joias',
  focus: 'Joias de prata para presentear e usar no dia a dia.',
  tone: 'Próximo, delicado e direto. Evitar superlativos e promessas de entrega sem confirmação.',
  offer: 'Embalagem para presente incluída',
  end: '2026-12-24',
  owner: 'Thiago',
}
export const frequencyWindows = [7, 14, 30] as const
export const audiences = ['Prospecção', 'Remarketing'] as const
export type WindowSize = (typeof frequencyWindows)[number]
export type Audience = (typeof audiences)[number]
export type Attribution = 'Meta Ads' | 'Last click da loja'
export type State = {
  labels: Record<AdId, Concept>
  complete: boolean
  collected: boolean
  audience: Audience
  days: WindowSize
  attribution: Attribution
  budget: number | null
  exclusion: 7 | 30
  decisions: Record<CaseId, Entry>
  events: Event[]
  brand: typeof brand
  revisions: Record<string, Revision>
  notes: { title: string; text: string }[]
}
export const initial = (): State => ({
  labels: {
    A12: 'Presente',
    A14: 'Presente',
    A17: 'Pendente',
    A19: 'Uso pessoal',
    A21: 'Uso pessoal',
    A23: 'Pendente',
  },
  complete: true,
  collected: false,
  audience: 'Prospecção',
  days: 14,
  attribution: 'Meta Ads',
  budget: null,
  exclusion: 30,
  decisions: {
    conceitos: { status: 'open' },
    vencedor: { status: 'open' },
    frequencia: { status: 'open' },
    crm: { status: 'open' },
    cro: { status: 'open' },
  },
  events: [],
  brand: { ...brand },
  revisions: {},
  notes: [],
})
export const storageKey = 'murano.marketing-demo.v1'
export function restore(): State {
  try {
    const s = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    if (
      s &&
      s.decisions &&
      s.labels &&
      caseIds.every((id) => s.decisions[id]?.status in statuses) &&
      ads.every((ad) => concepts.includes(s.labels[ad.id]))
    )
      return s
  } catch {
    /* Private sessions can disable storage. */
  }
  return initial()
}

const bands = {
  Prospecção: { 7: [2, 3], 14: [2, 5], 30: [2, 7] },
  Remarketing: { 7: [2, 4], 14: [4, 10], 30: [null, 15] },
} as const
export function frequencyRange(audience: Audience, days: WindowSize) {
  const [min, max] = bands[audience][days]
  return min === null ? 'até ' + max + '×' : min + ' a ' + max + '×'
}
export function frequency(s: State) {
  const [min, max] = bands[s.audience][s.days]
  const observed = { 7: 2.8, 14: 5.6, 30: 7.8 }[s.days]
  const range = frequencyRange(s.audience, s.days)
  const reach = s.days === 7 ? 8000 : s.days === 14 ? 10000 : 12500
  const value = s.collected ? observed : null
  const diagnosis =
    value === null
      ? 'Alcance pendente'
      : value > max
        ? 'Acima da faixa'
        : min !== null && value < min
          ? 'Abaixo da faixa'
          : 'Dentro da faixa'
  return { min, max, range, value, diagnosis, reach, impressions: Math.round(observed * reach) }
}
export function winner(s: State) {
  const revenue = s.attribution === 'Meta Ads' ? ads[0].revenue : 4800
  const roas = revenue / ads[0].spend
  const share = s.budget ? ads[0].spend / s.budget : null
  return { revenue, roas, share, inRange: share !== null && share >= 0.1 && share <= 0.2 }
}
export function segment(s: State) {
  const total = 2400,
    blocked = 360,
    purchased = s.exclusion === 30 ? 460 : 180
  return { total, blocked, purchased, eligible: total - blocked - purchased }
}
export const devices = [
  { name: 'Celular', before: 4000, after: 8000, rate: 0.02 },
  { name: 'Computador', before: 6000, after: 2000, rate: 0.05 },
]
export function conversion(time: 'before' | 'after') {
  return devices.reduce((n, d) => n + d[time] * d.rate, 0) / devices.reduce((n, d) => n + d[time], 0)
}

export function diagnosis(s: State, id: CaseId) {
  switch (id) {
    case 'conceitos': {
      if (!s.complete) return 'Coleta incompleta. Falta uma página de anúncios.'
      const d = distribution(s.labels)
      return (
        'Presente concentra ' +
        percent(d.min) +
        ' da verba. ' +
        (d.unknown ? amount(d.unknown) + ' por classificar.' : 'Todos os anúncios foram classificados.')
      )
    }
    case 'vencedor': {
      const w = winner(s)
      return (
        number(w.roas) +
        '× de ROAS em ' +
        s.attribution +
        ' · ' +
        (w.share === null ? 'Orçamento histórico pendente' : percent(w.share) + ' do orçamento simulado')
      )
    }
    case 'frequencia': {
      const f = frequency(s)
      return (
        s.audience +
        ' · ' +
        s.days +
        ' dias · ' +
        (f.value === null ? f.diagnosis : number(f.value) + '× · ' + f.diagnosis)
      )
    }
    case 'crm':
      return number(segment(s).eligible) + ' contatos elegíveis no cenário de ' + s.exclusion + ' dias.'
    case 'cro':
      return (
        'Conversão de ' +
        percent(conversion('before')) +
        ' para ' +
        percent(conversion('after')) +
        ' com mais tráfego móvel.'
      )
  }
}
export function snapshot(s: State, id: CaseId) {
  const item = cases[id]
  const basis =
    id === 'conceitos'
      ? ads.map((a) => a.id + ' ' + s.labels[a.id]).join(' · ') +
        ' · ' +
        s.brand.offer +
        ' até ' +
        dateLabel(s.brand.end)
      : id === 'vencedor'
        ? 'M04 v2 · janela e critério de escala em aberto'
        : id === 'frequencia'
          ? 'M07 v1 · ' + frequency(s).range
          : id === 'crm'
            ? 'M01 CRM · sem regra publicada'
            : 'Pedidos por sessão · celular e computador'
  return [item.object, scope(id), diagnosis(s, id), basis].join(' · ')
}
export const active = (status: Status) => status === 'open' || status === 'draft'
export function priority(s: State) {
  const order: CaseId[] =
    s.complete && !distribution(s.labels).unknown
      ? ['vencedor', 'frequencia', 'crm', 'conceitos', 'cro']
      : [...caseIds]
  if (s.collected && frequency(s).diagnosis === 'Acima da faixa' && s.complete)
    return ['frequencia' as const, ...order.filter((id) => id !== 'frequencia')]
  return order
}

// A linha do tempo mantém a evidência vista na decisão. Mudar uma proposta requer nova aprovação.
export function changed(s: State, id: CaseId, entry: Entry, title: string, detail: string): State {
  return { ...s, decisions: { ...s.decisions, [id]: entry }, events: [{ title, detail, id }, ...s.events] }
}
export function draft(s: State, id: CaseId, task: Task) {
  const baseline = snapshot(s, id)
  return changed(
    s,
    id,
    { status: 'draft', task, baseline },
    'Rascunho salvo',
    [task.title, task.owner, dateLabel(task.due), task.why, task.metric, briefLabel(task.brief), baseline]
      .filter(Boolean)
      .join(' · '),
  )
}
export function approve(s: State, id: CaseId) {
  const old = s.decisions[id]
  if (old.status !== 'draft' || !old.task || old.baseline !== snapshot(s, id)) return s
  if (old.task.brief && (old.task.brief.offer !== s.brand.offer || !s.complete)) return s
  return changed(
    s,
    id,
    { ...old, status: 'approved' },
    'Tarefa aprovada por ' + s.brand.owner,
    old.task.title + ' · ' + old.task.owner + ' · ' + dateLabel(old.task.due),
  )
}
