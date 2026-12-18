import { expect, it } from 'vitest'
import { snippets } from '../../server/snippets'
import { sourcePassage } from './passage'

it('localiza uma prévia sem título e preserva o Markdown entre as palavras', () => {
  const markdown = '- [x] Conferir **todos** os dados…\n'
  const range = sourcePassage(markdown, snippets(markdown)[0])!
  expect(markdown.slice(range.start, range.end)).toBe('Conferir **todos** os dados…')
})

it('ignora exemplos em código e limita o destaque à tabela da seção escolhida', () => {
  const table = '| Conta | Valor |\n|---|---|\n| 01 | 0 |'
  const markdown = ['~~~md', '## Dados', table, '~~~', '<h2>Dados</h2>', table, '## Outra', 'Fim.'].join('\n')
  const range = sourcePassage(markdown, snippets(markdown)[0])!
  expect(range.start).toBe(markdown.lastIndexOf('Conta'))
  expect(markdown.slice(range.start, range.end)).toBe('Conta | Valor |\n|---|---|\n| 01 | 0')
  expect(sourcePassage(markdown, { heading: 'Dados', text: 'Fim.' })).toBeUndefined()
})
