import { describe, it, expect } from 'vitest'
import { chartValues, tableValue } from './visual-values'
import { visualRequest, wantsGuide } from './visual-request'

const values = (...cells: string[]) => chartValues({ id: 'r', label: 'Título', cells }, ['A', 'B'])
describe('Comparações documentais', () => {
  it('mantém o texto e converte reais, percentuais e zero para o eixo', () => {
    expect(values('R$ 1.234,56', 'R$ 0,00')?.map((d) => [d.display, d.value])).toEqual([
      ['R$ 1.234,56', 1234.56],
      ['R$ 0,00', 0],
    ])
    expect(values('1,5%', '50%')?.map((d) => d.value)).toEqual([1.5, 50])
    expect(values('0', '4')?.[0].value).toBe(0)
    expect(tableValue('0')).toBe('0')
    expect(tableValue('❓')).toBe('A definir')
    expect(tableValue('—')).toBe('—')
  })
  it.each([
    ['1 a 3', '4'],
    ['R$ 1', '2'],
    ['1%', '1x'],
    ['0', '❓'],
    ['5', '—'],
    ['1', ''],
    ['>5', '6'],
    ['1', '2', '3'],
  ])('mantém em tabela %s e %s', (...cells) => expect(values(...cells)).toBeUndefined())
  it('separa a continuação de uma nova consulta e preserva a busca comum', () => {
    expect(visualRequest('Agora só o ROAS', true)).toBe('continue')
    expect(visualRequest('Agora compare com M07', true)).toBe('visual')
    expect(visualRequest('O que é uma campanha?', true)).toBe('standard')
    expect(visualRequest('Faça um gráfico', false)).toBe('visual')
    expect(wantsGuide('Guia de critérios')).toBe(true)
    expect(wantsGuide('Compare as regras em tabela')).toBe(false)
  })
})
