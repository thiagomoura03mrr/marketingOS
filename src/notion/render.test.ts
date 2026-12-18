import { describe, expect, it } from 'vitest'
import { renderNotion } from './render'
import { imageSources, normalizeImageSources } from './imageSources'

const asset = '/api/notion/assets/' + 'a'.repeat(64)
const url = 'https://cdn.notion.com/images/file(1).png?key=x%2F&expires=1'

describe('Notion-flavored Markdown', () => {
  it('normaliza apenas destinos de imagens sem alterar links, código ou quebras de linha', () => {
    const input = [
      'https://n/i?x=2&y=3',
      '![A](https://n/i?x=2&y=3) ![B](<https://n/image\\(1\\)>)',
      '<image color="green" source="https://n/i?x=2&amp;y=3">C</image>',
      '`![A](https://n/i?x=2&y=3)`',
    ]
    expect(normalizeImageSources(input.join('\r\n'), (url) => url.split('?')[0])).toBe(
      [
        input[0],
        '![A](https://n/i) ![B](<https://n/image(1)>)',
        '<image color="green" source="https://n/i">C</image>',
        input[3],
      ].join('\r\n'),
    )
  })
  it('mantém listas, chamadas e seções recolhíveis da v2', () => {
    const html = renderNotion(
      [
        '## Contas',
        '',
        '<toggle heading="h3">',
        'Regra **ativa**',
        '',
        '<callout icon="📝" color="blue_bg">',
        'Consulte <span color="yellow_bg"><u>a política</u></span>.',
        '',
        '- [x] Confirmado',
        '- [ ] Consultar',
        '\t- Rever ajustes',
        '</callout>',
        '</toggle>',
      ].join('\n'),
      {},
    )
    expect(html).toContain('<h2>Contas</h2>')
    expect(html).toContain('<details><summary class="nm-h3">Regra <strong>ativa</strong></summary>')
    expect(html).toContain('<aside class="nm-blue_bg"><span>📝</span>')
    expect(html).toContain('<span class="nm-yellow_bg"><u>a política</u></span>')
    expect(html).toContain('aria-label="Concluído"')
    expect(html).toContain('aria-label="Pendente"')
    expect(html.match(/<ul>/g)).toHaveLength(2)
  })

  it('traduz a versão anterior com tabulação e mantém links externos explícitos', () => {
    const html = renderNotion(
      '<details>\n<summary>**Mais**</summary>\n\t[Consultar](https://notion.com)\n</details>',
      {},
    )
    expect(html).toContain('<details><summary><strong>Mais</strong></summary>')
    expect(html).toContain(
      '<a href="https://notion.com" target="_blank" rel="noopener noreferrer">Consultar</a>',
    )
    expect(renderNotion('# Regra {toggle="true" color="orange"}\n\t**Teste**\nFim', {})).toMatch(
      /<details class="nm-orange"><summary class="nm-h1">Regra<\/summary><p><strong>Teste<\/strong><\/p>\s*<\/details>\s*<p>Fim<\/p>/,
    )
  })

  it('preserva tabelas Markdown e estilizadas, com destaque de linha, coluna e célula', () => {
    const html = renderNotion(
      [
        '| A | B |',
        '|---|---|',
        '| 0 | — |',
        '',
        '<table header-row="true" header-column="true"><colgroup><col/><col color="green"/></colgroup>',
        '<tr color="purple"><td>Item</td><td>Qtd.</td></tr>',
        '<tr><td color="yellow_bg">Máximo<br />por conjunto</td><td>**5**</td></tr>',
        '</table>',
      ].join('\n'),
      {},
    )
    expect(html.match(/<table>/g)).toHaveLength(2)
    expect(html).toContain('<td>0</td>')
    expect(html).toContain('<th class="nm-purple">Qtd.</th>')
    expect(html).toContain('<th class="nm-yellow_bg">Máximo<br>por conjunto</th>')
    expect(html).toContain('<td class="nm-green"><strong>5</strong></td>')
  })

  it('reconhece imagens reais, sem baixar exemplos literais, e só usa o caminho local', () => {
    const input = [
      '![Gráfico](' + url + ')',
      '<image source="' + url.replace('&', '&amp;') + '">Legenda</image>',
      '![Outro](https://notion.com/b.png "Título")',
      '`![Código](https://notion.com/falso.png)`',
      '```markdown',
      '![Exemplo](https://notion.com/exemplo.png)',
      '```',
      '\\![Escapado](https://notion.com/escapado.png)',
    ].join('\n')
    expect(imageSources(input)).toEqual([url, 'https://notion.com/b.png'])
    const html = renderNotion(input, { [url]: asset })
    expect(html.match(/<img /g)).toHaveLength(2)
    expect(html).toContain('src="' + asset + '" alt="Gráfico"')
    expect(html).toContain('>Legenda</span>')
    expect(html).toContain('Imagem indisponível')
    expect(html).not.toContain('src="https://')
  })

  it('isola HTML, links e incorporações maliciosos mesmo antes da sanitização', () => {
    const html = renderNotion(
      [
        '<script>alert(1)</script>',
        '<img src="https://evil.example/track" onerror="evil()">',
        '<iframe src="https://evil.example/embed" />',
        '<video src="javascript:evil()">Clipe</video>',
        '<span onmouseover="take()" color="bad">teste</span>',
        '[ruim](javascript:alert%281%29)',
        '<mention url="file:///secret">Local</mention>',
        '![Maliciosa](' + url + ')',
      ].join('\n'),
      { [url]: 'https://remote.test/asset' },
    )
    expect(html).not.toMatch(/<(?:script|video|img|iframe)\b/)
    expect(html).not.toContain('href=')
    expect(html).toContain('<span>teste</span>')
  })

  it('preserva colunas compactas, menções e datas', () => {
    const html = renderNotion(
      '<columns><column>**Nome**</column><column><mention url="user://1">Ana</mention> <date start="2026-12-16" /></column></columns>',
      {},
    )
    expect(html).toContain('class="nm-columns"')
    expect(html).toContain('<strong>Nome</strong>')
    expect(html).toContain('>Ana</span>')
    expect(html).toContain('>2026-12-16</span>')
    expect(html).not.toContain('&lt;column')
    expect(renderNotion('<mention url="user://1">A &amp; B &lt;img&gt;</mention>', {})).toContain(
      '>A &amp; B &lt;img&gt;</span>',
    )
  })
})
