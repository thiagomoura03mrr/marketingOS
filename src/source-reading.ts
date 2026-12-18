export type ReadingSource = {
  id: string
  docId: string
  title: string
  heading: string
  quote: string
  warnings: string[]
}

const sentences = new Intl.Segmenter('pt-BR', { granularity: 'sentence' })
const ignore = new Set(
  'qual quais quanto quantos quantas como onde quando que para com por dos das uma nao sao tem posso devo pode podem usar fazer sobre define definir'.split(
    ' ',
  ),
)
const requested = /^Definir (?:o |a )?([A-Z]{2,10})\b/
const threshold =
  /\b([A-Z]{2,10}) (acima de|abaixo de|maior que|menor que|mínimo de|máximo de) ((?:R\$ ?)?\d+(?:[.,]\d+)*%?)(?=\.?$)/
const negative = /\b(nao|nunca|sem|nenhum|nenhuma)\b/
const example = /\b(exemplo|proposta|hipotese)\b/

function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function terms(value: string) {
  return (value.match(/\p{L}{3,}/gu) ?? []).filter((word) => !ignore.has(fold(word)))
}

// Use the actual wording of one passage. A shared heading alone is not evidence.
function readings(question: string, sources: ReadingSource[]) {
  const query = new Set(terms(question).map(fold))
  return sources
    .flatMap((source) => {
      const pending =
        /^pendencias?\b/.test(fold(source.heading)) ||
        /\b(a definir|a confirmar)\b|❓|‼/.test(fold(source.quote)) ||
        source.warnings.some((w) => /\b(uma pendencia|a confirmar)\b/.test(fold(w)))
      return Array.from(sentences.segment(source.quote), ({ segment }) => {
        const sentence = segment.trim()
        const matches = terms(sentence).filter((word) => query.has(fold(word)))
        const hits = new Set(matches.map(fold))
        const metric = pending ? sentence.match(requested)?.[1] : undefined
        return { source, sentence, matches, hits, pending, metric }
      })
    })
    .sort(
      (a, b) =>
        b.hits.size - a.hits.size || Number(a.sentence.length > 120) - Number(b.sentence.length > 120),
    )
}

function explain(row: ReturnType<typeof readings>[number], abbreviated: boolean) {
  const { source, sentence, matches, pending, metric } = row
  const text = fold(source.heading + ' ' + sentence)
  if (metric) return 'A seção deixa em aberto qual valor de ' + metric + ' usar.'
  if (pending) return 'O documento sinaliza uma pendência. Confirme o critério antes de aplicá-lo.'
  if (abbreviated) return 'Confira as condições no trecho completo antes de aplicar essa orientação.'
  if (example.test(fold(source.heading + ' ' + source.quote)))
    return 'O trecho ilustra uma possibilidade. Verifique se existe uma regra para o seu caso.'
  if (negative.test(text)) return 'Observe a negação no trecho antes de aplicar a orientação.'
  const term = sentence.match(/^([^:]{2,35}):\s/)?.[1]
  if (term && /\b(dicionario|glossario|definicao)\b/.test(text)) {
    const limit = sentence.match(threshold)
    if (limit && !/^(mínimo|máximo)/.test(limit[2]))
      return 'Com ' + limit[1] + ' igual a ' + limit[3] + ', esse critério não é atendido.'
    if (limit) return 'O limite de ' + limit[3] + ' está incluído nesse critério de ' + limit[1] + '.'
    return 'O verbete explica o que o documento considera “' + term + '”.'
  }
  if (term && /:\s*quando\b/i.test(sentence)) return 'A condição descrita indica quando usar “' + term + '”.'
  if (/\b(?:somente|apenas|exclusivamente) na conta \d+\b/.test(text))
    return 'A restrição exclui as demais contas para essa finalidade.'
  if (/\b(maximo|minimo|limite|acima de|abaixo de|pelo menos)\b/.test(text))
    return 'O trecho traz um limite para comparar com a quantidade em questão.'
  if (/\b(apenas|somente|exclusivamente)\b/.test(text))
    return 'O trecho restringe as situações em que a orientação se aplica.'
  if (/\b(pre-requisitos|antes de)\b/.test(text))
    return 'O trecho indica o que precisa ser feito antes de avançar.'
  const topics = [...new Set(matches.filter((word) => word.length <= 24))].slice(0, 2)
  if (topics.length) return 'O trecho aborda “' + topics.join('” e “') + '”, como na pergunta.'
  return 'Confira o contexto na seção de origem.'
}

export function readDocument(question: string, sources: ReadingSource[], cited: ReadonlySet<string>) {
  const used = sources.filter((s) => cited.has(s.id))
  const [row] = readings(question, used.length ? used : sources)
  if (!row) return { summary: '', relevance: '', sourceIds: [] }
  const short = row.sentence.length > 120
  return {
    summary: short ? row.sentence.slice(0, 116).replace(/\s+\S*$/, '') + '…' : row.sentence,
    relevance: used.length
      ? explain(row, short)
      : 'A busca encontrou este trecho, mas a resposta não o citou.',
    sourceIds: [row.source.id],
  }
}

// Only compare a named numeric threshold with an explicit request to define that
// same metric. A shared word or a pending issue elsewhere is not a disagreement.
export function compareDocuments(question: string, sources: ReadingSource[], cited: ReadonlySet<string>) {
  const rows = readings(
    question,
    sources.filter((s) => cited.has(s.id)),
  )
  for (const row of rows) {
    const context = fold(row.source.heading + ' ' + row.source.quote)
    if (row.pending || negative.test(context) || example.test(context) || /\bteste\b/.test(context)) continue
    const limit = row.sentence.match(threshold)
    if (!limit || !row.hits.has(fold(limit[1]))) continue
    const open = rows.find(
      (other) =>
        other.source.docId !== row.source.docId &&
        other.metric === limit[1] &&
        [...row.hits].some((word) => word !== fold(limit[1]) && other.hits.has(word)),
    )
    if (!open) continue
    const name = row.source.title.match(/^[A-Z]+-?\d+\b/)?.[0] ?? 'Um documento'
    const other = open.source.title.match(/^[A-Z]+-?\d+\b/)?.[0] ?? 'Outro documento'
    return {
      text: `${name} menciona “${limit[0]}”. ${other} deixa o valor em aberto. Confirme o critério antes de aplicá-lo.`,
      sourceIds: [row.source.id, open.source.id],
    }
  }
}
