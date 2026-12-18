export type Segment = { speaker: string; start: number | null; end: number | null; text: string }
export type MeetingSection = 'history' | 'terms' | 'key'
export type MeetingInfo = { id: string; title: string; createdAt: string }
export type SummaryPoint = { id: string; text: string; segment: number }
export type SummaryAction = SummaryPoint & { ownerId?: string; due?: string; done: boolean }
export type MeetingSummary = {
  model: string
  generatedAt: string
  summary: SummaryPoint[]
  decisions: SummaryPoint[]
  actionItems: SummaryAction[]
}
export type Meeting = MeetingInfo & {
  text: string
  segments: Segment[]
  speakerNames?: Record<string, string>
  summary?: MeetingSummary
}
export type Settings = {
  credential: 'env' | 'local' | 'missing'
  terms: string[]
}
export const maxAudioBytes = 200 * 1024 * 1024
export const audioFormats = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', webm: 'audio/webm',
  wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac',
}
export const defaultTerms = [
  'Murano Joias', 'Meta Ads', 'Google Ads', 'Shopify', 'Performance Max', 'Advantage+',
  'ROAS', 'CPA', 'CTR', 'CPC', 'CPM', 'CAC', 'CRO', 'CRM', 'LTV', 'AOV', 'MER',
  'CBO', 'ABO', 'UGC', 'VSL', 'B-roll', 'hook', 'thumbstop', 'hold rate', 'scaling',
  'broad', 'lookalike', 'retargeting', 'remarketing', 'native ads', 'full funnel',
  'awareness', 'checkout', 'upsell', 'cross-sell', 'order bump', 'landing page', 'copywriting',
]

export function validateTerms(terms: unknown): string[] {
  if (!Array.isArray(terms) || terms.some(term => typeof term !== 'string')) throw new Error('Vocabulário inválido.')
  const unique = new Map<string, string>()
  for (const item of terms) {
    const term = item.trim().normalize('NFC').replace(/\s+/g, ' ')
    if (!term) continue
    if (term.length > 50 || term.split(' ').length > 5 || /[<>{}[\]\\\p{Cc}]/u.test(term))
      throw new Error('Cada termo pode ter até 5 palavras e 50 caracteres, sem colchetes, chaves, sinais de maior ou menor ou barra invertida.')
    const key = term.toLowerCase()
    // A repeated lowercase spelling must not erase an acronym such as CPA.
    if (!unique.has(key) || term !== key) unique.set(key, term)
  }
  if (unique.size > 1000) throw new Error('O Scribe aceita até 1.000 termos por reunião.')
  return [...unique.values()]
}
