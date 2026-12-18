import { describe, expect, it } from 'vitest'
import { answer } from './Assistant'
import { method, methods, methodSections } from './catalog'
import {
  ads,
  audiences,
  frequencyWindows,
  approve,
  campaignSpend,
  cases,
  changed,
  conversion,
  distribution,
  draft,
  frequency,
  initial,
  priority,
  segment,
  snapshot,
  winner,
  type Task,
} from './model'

describe('campanha fictícia de Natal', () => {
  it('o mapa só aprofunda trechos existentes e exibe as mesmas faixas do simulador', () => {
    expect(methodSections(method('crm01'))).toEqual([])
    expect(methodSections(method('m04')).map((step) => step.heading)).toEqual([
      'Criativo vencedor',
      'Investimento relevante',
      'Pausa e escala',
    ])
    const sections = methodSections(method('m07'))
    for (const audience of audiences) {
      const passage = sections.find((item) => item.heading === audience)!
      for (const days of frequencyWindows) {
        expect(passage.text).toContain(days + ' dias · ' + frequency({ ...initial(), audience, days }).range)
      }
    }
  })

  it('conserva os dois denominadores e a parcela desconhecida', () => {
    const s = initial()
    const d = distribution(s.labels)
    expect(campaignSpend).toBe(10000)
    expect(d).toMatchObject({ gift: 6000, self: 2300, unknown: 1700, min: 0.6, max: 0.77, classified: 8300 })
    expect((d.gift / d.classified) * 100).toBeCloseTo(72.289, 3)
    expect(d.pending.map((a) => a.id)).toEqual(['A17', 'A23'])
    s.labels.A17 = 'Presente'
    expect(distribution(s.labels)).toMatchObject({ min: 0.71, max: 0.77, unknown: 600 })
    s.labels.A23 = 'Uso pessoal'
    expect(distribution(s.labels)).toMatchObject({ min: 0.71, max: 0.71, unknown: 0, pending: [] })
    expect(priority(s)[0]).toBe('vencedor')
  })
  it('não calcula o total do recorte parcial nem divide por zero', () => {
    const s = initial()
    for (const ad of ads) s.labels[ad.id] = 'Pendente'
    expect(distribution(s.labels)).toMatchObject({ classified: 0, min: 0, max: 1 })
    expect(answer(s, 'Verba de Natal', 'Operação', {}).body).not.toMatch(/NaN|Infinity/)
    s.complete = false
    expect(answer(s, 'Verba de Natal', 'Operação', {}).body).not.toContain('%')
  })
  it('não transforma gasto em orçamento, meta de pausa em escala nem falta de alcance em zero', () => {
    const s = initial()
    expect(winner(s)).toMatchObject({ share: null, roas: 5.4 })
    expect(winner({ ...s, budget: 8000 })).toMatchObject({ share: 0.15, inRange: true })
    expect(winner({ ...s, budget: 15000, attribution: 'Last click da loja' })).toMatchObject({
      share: 0.08,
      inRange: false,
      roas: 4,
    })
    expect(frequency(s).value).toBe(null)
    s.collected = true
    expect(frequency(s)).toMatchObject({ value: 5.6, diagnosis: 'Acima da faixa' })
    expect(frequency({ ...s, audience: 'Remarketing' })).toMatchObject({ value: 5.6, diagnosis: 'Dentro da faixa' })
    expect(frequency({ ...s, audience: 'Remarketing', days: 30 })).toMatchObject({ min: null, max: 15 })
  })
  it('reconcilia sessões, conversão e exclusões de contatos', () => {
    expect(segment(initial()).eligible).toBe(1580)
    expect(segment({ ...initial(), exclusion: 7 }).eligible).toBe(1860)
    expect(conversion('before')).toBeCloseTo(0.038)
    expect(conversion('after')).toBeCloseTo(0.026)
  })
})

describe('curadoria e aprovação', () => {
  const task: Task = {
    title: 'Testar',
    owner: 'Alan',
    due: '2026-12-21',
    why: 'Comparar as promessas',
    metric: 'Custo por pedido',
  }
  it('mantém o recorte local e distingue as duas M01', () => {
    expect(methods.length).toBe(14)
    expect(methods.filter((m) => m.status === 'Aprovado')).toHaveLength(7)
    expect(methods.filter((m) => m.status === 'Aprovado' && m.excerpt)).toHaveLength(6)
    expect(answer(initial(), 'M01', 'Operação', {}).body).toContain('duas M01')
    expect(answer(initial(), 'M01', 'Trecho', { doc: 'crm01' }).doc).toBe('crm01')
    expect(answer(initial(), 'M01', 'Trecho', { doc: 'm01' }).doc).toBe('m01')
    expect(answer(initial(), 'Vencedor?', 'Documento', { doc: 'm08' }).doc).toBeUndefined()
    expect(answer(initial(), 'M08', 'Operação', {}).doc).toBe('m04')
    expect(answer(initial(), 'M07', 'Frente', { doc: 'crm01' }).doc).toBeUndefined()
  })
  it('o escopo de cada decisão aceita a pergunta sugerida', () => {
    for (const id of Object.keys(cases) as (keyof typeof cases)[]) {
      expect(answer(initial(), cases[id].question, 'Decisão', { id }).id).toBe(id)
    }
  })
  it('invalida aprovação obsoleta, mantém evidência e impede aprovação duplicada', () => {
    const d = draft(initial(), 'conceitos', task)
    const before = snapshot(d, 'conceitos')
    const edited = { ...d, labels: { ...d.labels, A17: 'Presente' as const } }
    expect(approve(edited, 'conceitos')).toBe(edited)
    const a = approve(d, 'conceitos')
    expect(a.decisions.conceitos.status).toBe('approved')
    expect(approve(a, 'conceitos')).toBe(a)
    expect(a.decisions.conceitos.baseline).toBe(before)
    expect(draft(a, 'conceitos', { ...task, owner: 'Thiago' }).decisions.conceitos.status).toBe('draft')
    const b = changed(a, 'conceitos', { status: 'closed' }, 'Concluída', 'Encerrada')
    expect(b.events.at(-1)?.detail).toContain(before)
  })
})

describe('recortes do assistente', () => {
  it('diferencia mídia mensal, meta ilustrativa, criativo e oferta', () => {
    const s = initial()
    expect(answer(s, 'Qual é o ROAS de dezembro?', 'Operação', {}).source).toBe('dashboard')
    expect(answer(s, 'ROAS do anúncio A12', 'Operação', {}).source).toBe('meta')
    expect(answer(s, 'Qual é o BP?', 'Operação', {}).body).toContain('não está conectado')
    expect(answer(s, 'Quais promessas criativas?', 'Operação', {}).source).toBe('board')
    s.brand.offer = 'Caixa de teste'
    expect(answer(s, 'Qual é a oferta?', 'Operação', {}).why).toContain('Caixa de teste')
  })
})
