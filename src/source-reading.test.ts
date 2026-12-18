import { expect, it } from 'vitest'
import { compareDocuments, readDocument, type ReadingSource } from './source-reading'

const question = 'Qual ROAS define um criativo vencedor?'
const glossary: ReadingSource = {
  id: 'g',
  docId: 'a',
  title: 'M04 Dicionário',
  heading: 'Dicionário',
  quote: 'Criativo vencedor: investimento relevante com ROAS acima de 5.',
  warnings: ['O texto indica “rascunho”. Prevalece a propriedade Status do Notion, “Aprovado”.'],
}
const pending: ReadingSource = {
  id: 'p',
  docId: 'b',
  title: 'M08 Criativos',
  heading: 'Pendências',
  quote:
    'Definir o ROAS para considerar um criativo vencedor. Avaliar a proposta de ROAS móvel conforme a oferta.',
  warnings: ['O trecho contém uma pendência ou um ponto a confirmar.'],
}
const cited = new Set(['g', 'p'])

it('distingue um verbete de uma pendência sem completar o valor em aberto', () => {
  expect(readDocument(question, [glossary], cited)).toEqual({
    summary: glossary.quote,
    relevance: expect.stringContaining('ROAS igual a 5, esse critério não é atendido'),
    sourceIds: ['g'],
  })
  const open = readDocument(question, [pending], cited)
  expect(open.summary).toBe('Definir o ROAS para considerar um criativo vencedor.')
  expect(open.relevance).toContain('em aberto')
  expect(open.relevance).not.toContain('5')
})

it('diferencia limites inclusivos de comparações estritas sem arredondar valores', () => {
  const quote = 'Campanha: CPA máximo de R$ 12,45.'
  const row = readDocument('Qual o CPA?', [{ ...glossary, quote }], cited)
  expect(row.relevance).toContain('R$ 12,45 está incluído')
  expect(
    readDocument('Qual o CPA?', [{ ...glossary, quote: 'Campanha: CPA abaixo de R$ 12,45.' }], cited)
      .relevance,
  ).toContain('igual a R$ 12,45, esse critério não é atendido')
})

it('prioriza a frase citada que corresponde à pergunta e preserva a negação', () => {
  const other = { ...glossary, id: 'ignored', quote: 'Teste de promoções em agosto.' }
  const used = { ...glossary, quote: 'O cronograma pode variar. Não veicule promoções durante o feriado.' }
  const row = readDocument('Teste de promocoes em agosto?', [other, used], cited)
  expect(row.summary).toBe('Não veicule promoções durante o feriado.')
  expect(row.sourceIds).toEqual(['g'])
  expect(readDocument('Quando?', [other], cited).relevance).toContain('não o citou')
})

it('sinaliza o corte de um trecho longo e remete ao contexto original', () => {
  const long = { ...glossary, quote: 'O investimento ' + 'pode variar '.repeat(20) + 'durante a semana.' }
  const row = readDocument(question, [long], cited)
  expect(row.summary.length).toBeLessThanOrEqual(120)
  expect(row.summary.endsWith('…')).toBe(true)
  expect(long.quote.startsWith(row.summary.slice(0, -1))).toBe(true)
  expect(row.relevance).toContain('trecho completo')
})

it('evita inferir um teto quando a fonte nega o limite ou apenas dá um exemplo', () => {
  const question = 'Qual o limite de anúncios?'
  const source = { ...glossary, heading: 'Conjunto', quote: 'Não há limite de anúncios.' }
  expect(readDocument(question, [source], cited).relevance).toContain('negação')
  const example = { ...source, quote: 'Exemplo da equipe. O limite de anúncios era cinco.' }
  expect(readDocument(question, [example], cited).relevance).toContain('possibilidade')
})

it('liga o limite à pendência da mesma métrica e referencia os dois trechos em ordem de leitura', () => {
  expect(compareDocuments(question, [pending, glossary], cited)).toEqual({
    text: expect.stringMatching(/M04.*ROAS acima de 5.*M08.*em aberto/),
    sourceIds: ['g', 'p'],
  })
  const cpa = { ...glossary, title: 'Guia', quote: 'Campanha com CPA abaixo de R$ 50,25.' }
  const missing = { ...pending, title: 'Revisão', quote: 'Definir o CPA da campanha.' }
  expect(compareDocuments('Qual o CPA da campanha?', [cpa, missing], cited)?.text).toContain(
    'CPA abaixo de R$ 50,25',
  )
})

it('omite a comparação sem vínculo claro entre documentos citados', () => {
  for (const other of [
    { ...pending, id: 'uncited' },
    { ...pending, docId: glossary.docId },
    { ...pending, quote: 'Definir a data de revisão do ROAS para criativo vencedor.' },
    { ...pending, quote: 'Definir o ROAS para campanhas de pesquisa.' },
    { ...pending, quote: 'Definir o CPA para um criativo vencedor.' },
  ])
    expect(compareDocuments(question, [other, glossary], cited)).toBeUndefined()
  for (const quote of [
    'Não use ROAS acima de 5 para criativo vencedor.',
    'Exemplo de criativo vencedor com ROAS acima de 5.',
    'Criativo vencedor com ROAS acima de 5 mil.',
  ])
    expect(compareDocuments(question, [pending, { ...glossary, quote }], cited)).toBeUndefined()
})
