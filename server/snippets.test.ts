import { describe, expect, it } from 'vitest'
import { snippets } from './snippets.ts'

describe('Prévias do mapa', () => {
  it('preserva o texto dos títulos H2 e H3 e os números, sem destinos de links ou XML do Notion', () => {
    const input = [
      '# Manual de testes',
      'Introdução de exemplo.',
      '## **1. Regras** &amp; [critérios](https://notion.com/demo) {color="purple"}',
      '<callout icon="📝">',
      '- [x] Limite de <b>5 anúncios</b> por conjunto.',
      '</callout>',
      '<h3 color="blue"><span color="gray">Custo</span> máximo</h3>',
      'Use R\\$ 52,72 na <mention url="https://notion.com/p?token=aaa">conta 04</mention>.',
      '<toggle heading="h2">',
      'Revisão _mensal_',
      '',
      '1. Conferir em <date start="2026-12-15" />.',
      '</toggle>',
    ].join('\r\n')
    expect(snippets(input)).toEqual([
      { heading: '1. Regras & critérios', text: 'Limite de 5 anúncios por conjunto.' },
      { heading: 'Custo máximo', text: 'Use R$ 52,72 na conta 04.' },
      { heading: 'Revisão mensal', text: 'Conferir em 2026-12-15.' },
    ])
  })

  it('ignora blocos de código, imagens, links privados, lacunas e duplicatas', () => {
    const input = [
      '## Dados',
      '```md',
      '## Exemplo',
      'Texto fictício.',
      '```',
      '![Foto](https://example.org/foto(1).png?token=privado)',
      '<image source="https://example.org/demo.jpg">Legenda</image>',
      '<unknown url="https://example.org/xyz" />',
      'https://example.org/p?token=privado',
      'Status: aprovado.',
      'A documentar, se houver.',
      'Confira [a tabela](https://example.org/p(1)) para começar.',
      '',
      'Outro parágrafo.',
      '## Dados',
      'Duplicata.',
      '### Pendente',
      '- [ ] Registrar decisões pendentes, se houver.',
      '## https://example.org/secret',
      'Não usar.',
    ]
    expect(snippets(input.join('\n'))).toEqual([{ heading: 'Dados', text: 'Confira a tabela para começar.' }])
  })

  it('limita a cinco seções na ordem de leitura e não corta palavras ao abreviar', () => {
    const long = 'Reter os dados por 30 dias. '.repeat(15)
    const input = Array.from({ length: 8 }, (_, i) => '## Item ' + i + '\n' + long).join('\n')
    const list = snippets(input)
    expect(list.map((s) => s.heading)).toEqual(['Item 0', 'Item 1', 'Item 2', 'Item 3', 'Item 4'])
    for (const { text } of list) {
      expect(text.length).toBeLessThanOrEqual(220)
      expect(text.endsWith('…')).toBe(true)
      expect(long.startsWith(text.slice(0, -1) + ' ')).toBe(true)
    }
  })

  it('mantém valores de tabelas e não junta conteúdo antes e depois de um link privado', () => {
    expect(
      snippets('## Tabela\n| Conta | Custo |\n|---|---|\n| 01 | 0 |\nhttps://privado.test/\nOutra regra.'),
    ).toEqual([{ heading: 'Tabela', text: 'Conta Custo 01 0' }])
    expect(snippets('## Valores\n<table>\n<tr><td>Conta</td></tr>\n<tr><td>04</td></tr>\n</table>')).toEqual([
      { heading: 'Valores', text: 'Conta 04' },
    ])
  })

  it('não apresenta regras riscadas como vigentes nem inclui destinos sem protocolo', () => {
    expect(
      snippets('## Limite\n~~Até 7 anúncios.~~\n<s>Até 6.</s>\nnotion.so/teste\nAté 5 anúncios.'),
    ).toEqual([{ heading: 'Limite', text: 'Até 5 anúncios.' }])
  })

  it('não inventa títulos nem resumo na ausência de seções', () => {
    expect(snippets('')).toEqual([])
    expect(snippets('## Objetivo\n\n### Metas\n- A definir.')).toEqual([])
    expect(snippets('Verifique a *meta* semanal.')).toEqual([
      { heading: '', text: 'Verifique a meta semanal.' },
    ])
    expect(snippets('# Leitura\n\n**Texto** novo.')).toEqual([{ heading: 'Leitura', text: 'Texto novo.' }])
  })
})
