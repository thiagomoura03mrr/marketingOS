import { setTimeout as pause } from 'node:timers/promises'
import { historical, notionColors, type NotionColor } from '../src/notion/types.ts'
import type { FieldValue, KnowledgeCatalog, KnowledgeFields, KnowledgeProperty } from '../src/knowledge.ts'
import { importScope, matchingArea, matchingLayer, type ImportScope } from './scope.ts'
import { decoded, projectView } from './views.ts'

export type NotionPage = {
  id: string
  fields?: KnowledgeFields
  title: string
  url: string
  area: string[]
  fronts: string[]
  status: string
  statusColor?: NotionColor
  layer: string
  tags: string[]
  owners: string[]
  verification: string
  lastEdited: string
  /** Undefined means reuse the saved body. An empty string is a real empty page. */
  markdown?: string
  warnings: string[]
}

type ImportOptions = {
  scope?: ImportScope
  previousCatalog?: KnowledgeCatalog
  onCatalog?: (catalog: KnowledgeCatalog) => void
  token: string
  databaseId: string
  previous: Record<string, string>
  progress?: (completed: number, total: number) => void
  fetcher?: typeof fetch
}

export class NotionError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'NotionError'
    this.status = status
  }
}

type Row = Record<string, unknown>
const obj = (value: unknown): Row =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {}
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const items = (value: unknown): unknown[] => (Array.isArray(value) ? value : value ? [value] : [])
const str = (value: unknown) => (typeof value === 'string' ? value : '')
const unique = (values: string[]) => [...new Set(values.map((s) => s.trim()).filter(Boolean))]
function normalize(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const incomplete = 'O Notion devolveu dados incompletos. Tente sincronizar novamente.'
const missingArea =
  'Não foi possível ler a propriedade Área. Confira o nome da coluna e compartilhe a base de áreas com a conexão se houver uma relação.'
const missingLayer =
  'Não foi possível ler a propriedade Camada. Confira se a base tem uma única coluna Camada do tipo Seleção.'

function notionId(value: unknown) {
  const id = str(value).replaceAll('-', '').toLowerCase()
  if (!/^[0-9a-f]{32}$/.test(id)) throw new NotionError('O identificador no Notion é inválido.')
  return id
}

function failure(status: number) {
  const messages: Record<number, string> = {
    400: 'O Notion recusou a consulta. Confira as propriedades e o identificador da base.',
    401: 'O Notion recusou o token. Confira o segredo da integração e tente novamente.',
    403: 'A conexão não tem permissão para ler a base. Habilite a leitura de conteúdo no Notion.',
    404: 'O Notion não encontrou a base ou uma de suas páginas. Conecte a integração à base de dados original e confira o acesso às páginas.',
    429: 'O Notion atingiu o limite de solicitações. Tente novamente mais tarde.',
    529: 'O Notion está sobrecarregado. Tente novamente mais tarde.',
  }
  return new NotionError(
    messages[status] ?? `O Notion não concluiu a consulta (HTTP ${status}). Tente novamente.`,
    status,
  )
}

// Only queries use POST. Never follow redirects with the integration secret.
function client(token: string, fetcher: typeof fetch) {
  let nextRequest = 0
  return async function read(path: string, query?: Row): Promise<Row> {
    for (let attempt = 0; ; attempt++) {
      const wait = nextRequest - Date.now()
      if (wait > 0) await pause(wait)
      nextRequest = Date.now() + 340
      let response: Response
      try {
        response = await fetcher(`https://api.notion.com/v1/${path}`, {
          method: query ? 'POST' : 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Notion-Version': '2026-12-01',
            'Content-Type': 'application/json',
          },
          body: query ? JSON.stringify(query) : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(60_000),
        })
      } catch (err) {
        const code = str(obj(obj(err).cause).code)
        if (
          attempt < 2 &&
          (['UND_ERR_CONNECT_TIMEOUT', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_SOCKET'].includes(
            code,
          ) ||
            obj(err).name === 'TimeoutError')
        ) {
          nextRequest = Date.now() + 1000 * 2 ** attempt
          continue
        }
        throw new NotionError(
          'Não foi possível acessar a API do Notion. Confira a conexão e tente novamente.',
        )
      }
      if (response.ok) {
        try {
          return obj(await response.json())
        } catch {
          throw new NotionError(incomplete)
        }
      }
      const { status } = response
      await response.body?.cancel().catch(() => {})
      const delay = response.headers.get('Retry-After')
      const seconds = delay && /^\d+$/.test(delay) ? Number(delay) : 2 ** attempt
      if (attempt >= 3 || seconds > 120 || ![429, 529, 500, 502, 503, 504].includes(status))
        throw failure(status)
      nextRequest = Math.max(nextRequest, Date.now() + seconds * 1000)
    }
  }
}
type Read = ReturnType<typeof client>

// Treat broken pagination as a failed sync. Missing rows must not retire local documents.
async function* paginate(load: (cursor?: string) => Promise<Row>) {
  const seen = new Set<string>()
  let cursor: string | undefined
  for (;;) {
    const page = await load(cursor)
    if (!Array.isArray(page.results) || obj(page.request_status).type === 'incomplete') {
      throw new NotionError('A consulta ao Notion ficou incompleta. Nenhuma alteração foi aplicada.')
    }
    for (const row of page.results) yield obj(row)
    cursor = str(page.next_cursor)
    if (!cursor && page.has_more === false) return
    if (!cursor || seen.has(cursor)) throw new NotionError(incomplete)
    seen.add(cursor)
  }
}

function field(name: string, prop: Row): KnowledgeProperty['role'] {
  const key = normalize(name)
  if (prop.type === 'title') return 'title'
  if (prop.type === 'verification' || /\b(verific\w*|verification|verified)\b/.test(key))
    return 'verification'
  if (/^(area|areas|area da empresa|departamento)$/.test(key)) return 'area'
  if (/^(frentes?|frentes? de marketing|frentes? de atuacao)$/.test(key)) return 'fronts'
  if (/^(status|status do documento|situacao)$/.test(key)) return 'status'
  if (/^(camada|camadas|camada do documento)$/.test(key)) return 'layer'
  if (/^(tags?|etiquetas?)$/.test(key)) return 'tags'
  if (/^(responsavel|responsaveis|proprietari[oa]s?|owners?|responsavel pelo documento)$/.test(key))
    return 'owners'
}

function person(value: unknown) {
  const user = obj(value)
  return str(user.name) || str(obj(user.person).email) || str(user.id)
}
function dates(value: unknown) {
  return [str(obj(value).start), str(obj(value).end)].filter(Boolean).join(' – ')
}
const verificationStates: Record<string, string> = {
  verified: 'Verificado',
  unverified: 'Não verificado',
  expired: 'Expirado',
}
function propertyText(prop: Row): string[] {
  const type = str(prop.type)
  const value = prop[type]
  switch (type) {
    case 'title':
    case 'rich_text':
      return [
        items(value)
          .map(obj)
          .map((t) => str(t.plain_text) || str(obj(t.text).content))
          .join(''),
      ]
    case 'people':
      return items(value).map(person)
    case 'created_by':
    case 'last_edited_by':
      return [person(value)]
    case 'multi_select':
      return list(value).map((v) => str(obj(v).name))
    case 'select':
    case 'status':
      return [str(obj(value).name)]
    case 'formula':
      return propertyText(obj(value))
    case 'date':
      return [dates(value)]
    case 'verification': {
      const v = obj(value)
      const state = verificationStates[str(v.state)]
      return [[state || str(v.state), person(v.verified_by), dates(v.date)].filter(Boolean).join(' · ')]
    }
    case 'checkbox':
      return [value === true ? 'Sim' : 'Não']
    case 'unique_id':
      return [[str(obj(value).prefix), obj(value).number].filter((part) => part !== '').join('-')]
    default:
      return [typeof value === 'number' ? String(value) : str(value)]
  }
}

function option(value: unknown): FieldValue {
  const raw = obj(value)
  const name = str(raw.name).trim()
  const color = notionColors.find((item) => item === raw.color)
  return { id: str(raw.id) || name, name, ...(color && { color }) }
}

function fieldValues(prop: Row): FieldValue[] {
  const type = str(prop.type)
  const value = prop[type]
  if (['select', 'multi_select', 'status'].includes(type)) return items(value).map(option)
  if (['people', 'created_by', 'last_edited_by'].includes(type))
    return items(value).map((user) => ({ id: str(obj(user).id) || person(user), name: person(user) }))
  if (type === 'formula') return fieldValues(obj(value))
  return propertyText(prop).map((name) => ({ id: name, name }))
}

function withOptions(property: KnowledgeProperty, values: FieldValue[]) {
  if (!property.options) return values
  return values.map((value) => {
    const known = property.options?.find((o) => o.id === value.id || o.name === value.name)
    return known ? { ...known, ...value, id: value.id === value.name ? known.id : value.id } : value
  })
}

// Related areas and fronts are often shared by dozens of rows. Resolve titles once per sync.
function properties(read: Read) {
  const titles = new Map<string, string>()
  async function values(prop: Row, resolveTitles: boolean): Promise<FieldValue[]> {
    if (prop.type === 'relation') {
      const result: FieldValue[] = []
      for (const item of items(prop.relation)) {
        const id = notionId(obj(item).id)
        if (resolveTitles && !titles.has(id)) {
          const related = await read(`pages/${id}?filter_properties=title`)
          const title = Object.values(obj(related.properties))
            .map(obj)
            .find((p) => p.type === 'title')
          if (!title) throw new NotionError(incomplete)
          titles.set(id, propertyText(title).join(''))
        }
        result.push({ id, name: resolveTitles ? titles.get(id)! : id })
      }
      return result
    }
    if (prop.type === 'rollup') {
      const rollup = obj(prop.rollup)
      if (rollup.type !== 'array') return fieldValues(rollup)
      const result: FieldValue[] = []
      for (const item of list(rollup.array)) result.push(...(await values(obj(item), resolveTitles)))
      return result
    }
    return fieldValues(prop)
  }
  return async function get(id: string, prop: Row, resolveTitles = true) {
    const type = str(prop.type)
    const rollup = obj(prop.rollup)
    const largeRollup = type === 'rollup' && (rollup.type === 'incomplete' || list(rollup.array).length >= 25)
    if (
      prop.has_more ||
      largeRollup ||
      (['people', 'rich_text', 'title'].includes(type) && list(prop[type]).length >= 25)
    ) {
      // Short property IDs in Notion responses are already URL-encoded.
      const key = str(prop.id)
      if (!key || /[/?#]/.test(key) || /^\.{1,2}$/.test(key)) throw new NotionError(incomplete)
      let calculation: Row = {}
      const parts = paginate(async (cursor) => {
        const page = await read(
          `pages/${id}/properties/${key}?page_size=100${cursor ? '&start_cursor=' + encodeURIComponent(cursor) : ''}`,
        )
        calculation = obj(obj(page.property_item).rollup)
        return page
      })
      const all: unknown[] = []
      for await (const item of parts) all.push(type === 'rollup' ? item : item[type])
      if (type === 'rollup') {
        if (!calculation.type || calculation.type === 'incomplete') throw new NotionError(incomplete)
        prop = { type, rollup: { ...calculation, array: all } }
      } else prop = { ...prop, [type]: all }
    }
    const fields = await values(prop, resolveTitles)
    return [...new Map(fields.filter((f) => f.name.trim()).map((f) => [f.id, f])).values()]
  }
}

function unsupported(prop: Row) {
  return obj(prop.rollup).type === 'unsupported' || obj(prop.formula).type === 'unsupported'
}

// Additional columns that can be grouped, filtered or sorted on the map.
// Do not copy files, signed URLs, raw user objects or contact columns.
const mappable = new Set([
  'select', 'multi_select', 'status', 'relation', 'people', 'date', 'checkbox', 'number',
  'rich_text', 'formula', 'created_time', 'last_edited_time', 'unique_id',
])

function queryFor(schema: Row, scope: ImportScope, sourceId: string, prefix: string, previous?: KnowledgeCatalog) {
  const params = new URLSearchParams()
  const columns = new Map<string, KnowledgeProperty>()
  const bindings = new Map<string, KnowledgeProperty>()
  const roles = new Set<KnowledgeProperty['role']>()
  for (const property of previous?.properties ?? []) {
    if (property.dataSourceId !== sourceId) continue
    const nativeId = property.id.startsWith(sourceId + ':') ? property.id.slice(sourceId.length + 1) : property.id
    bindings.set(decoded(nativeId), property)
    if (property.role) roles.add(property.role)
  }
  let areaName = ''
  let layerName = ''
  let areaFilter: Row | undefined
  for (const [name, value] of Object.entries(schema)) {
    const prop = obj(value)
    // A rename keeps its original role, even if another column takes the former name.
    const prior = bindings.get(decoded(str(prop.id) || name))
    const guessed = field(name, prop)
    const key = prior?.role ?? (roles.has(guessed) ? undefined : guessed)
    const type = str(prop.type)
    if (!key && !mappable.has(type)) continue
    const options = list(obj(prop[type]).options).map(option).filter((v) =>
      !!v.name && (key !== 'layer' || !!matchingLayer(scope.layers, v.name)) &&
      (key !== 'area' || !!matchingArea(scope.areas, v.name)),
    )
    columns.set(name, {
      id: prior?.id ?? prefix + (str(prop.id) || name),
      dataSourceId: sourceId,
      name,
      type,
      role: key,
      ...(options.length && { options }),
    })
    params.append('filter_properties', name)
    if (key === 'layer') {
      if (layerName || prop.type !== 'select') throw new NotionError(missingLayer)
      layerName = name
    }
    if (key !== 'area') continue
    if (areaName)
      throw new NotionError(
        'Há mais de uma coluna de área. Use uma única propriedade Área para definir o escopo de importação.',
      )
    areaName = name
    if (type === 'select' || type === 'multi_select' || type === 'status') {
      const filters = scope.areas.map((area) => ({
        property: name,
        [type]: { [type === 'multi_select' ? 'contains' : 'equals']:
          matchingArea(options.map((item) => item.name), area) || area },
      }))
      areaFilter = filters.length === 1 ? filters[0] : { or: filters }
    }
  }
  if (areaName && !layerName) throw new NotionError(missingLayer)
  const layerOptions = columns.get(layerName)?.options?.map((item) => item.name) ?? []
  const layers = { or: scope.layers.map((layer) => ({
    property: layerName, select: { equals: matchingLayer(layerOptions, layer) ?? layer },
  })) }
  // Related areas require title resolution, but layers can always be filtered at the source.
  const filter = areaFilter ? { and: [areaFilter, layers] } : layers
  return { areaName, layerName, params, filter, columns }
}

type SourceSchema = {
  id: string
  prefix: string
  properties: KnowledgeProperty[]
  pages: NotionPage[]
  relations: Set<string>
}

async function scopedPages(
  read: Read, databaseId: string, scope: ImportScope, withCatalog: boolean, previous?: KnowledgeCatalog,
) {
  const database = await read(`databases/${notionId(databaseId)}`)
  const sources = list(database.data_sources)
  if (!sources.length)
    throw new NotionError(
      'Nenhuma fonte acessível nesta base. Conecte a integração à base original do Notion.',
    )
  const pages = new Map<string, NotionPage>()
  const schemas: SourceSchema[] = []
  const sourceIds = new Set(sources.map((source) => notionId(obj(source).id)))
  const get = properties(read)
  for (const sourceId of sourceIds) {
    const path = `data_sources/${sourceId}`
    const prefix = sources.length > 1 ? sourceId + ':' : ''
    const properties = obj((await read(path)).properties)
    const { areaName, layerName, params, filter, columns } = queryFor(
      properties, scope, sourceId, prefix, previous,
    )
    if (!areaName) continue
    // Only the existing area/front taxonomies need external title resolution.
    // In particular, a same-database relation named "Frente" is still a document link.
    const relations = new Set<string>()
    for (const column of columns.values()) {
      if (column.type !== 'relation') continue
      const target = obj(obj(properties[column.name]).relation)
      const internal = target.data_source_id
        ? sourceIds.has(notionId(target.data_source_id))
        : target.database_id && notionId(target.database_id) === notionId(databaseId)
      if (column.role === 'area') {
        if (internal) throw new NotionError(missingArea)
      } else if (column.role !== 'fronts' || internal) relations.add(column.id)
    }
    const schema: SourceSchema = { id: sourceId, prefix, properties: [...columns.values()], pages: [], relations }
    schemas.push(schema)
    const rows = paginate((cursor) =>
      read(`${path}/query?${params}`, { page_size: 100, result_type: 'page', filter, start_cursor: cursor }),
    )
    let queriedRelation = false
    let hasAreaValue = false
    for await (const row of rows) {
      if (row.in_trash || row.archived || row.is_archived || row.object === 'data_source') continue
      const id = notionId(row.id)
      if (pages.has(id)) continue
      const props = obj(row.properties)
      if (!props[areaName]) throw new NotionError(missingArea)
      if (!props[layerName]) throw new NotionError(missingLayer)
      const layerProp = obj(props[layerName])
      const layer = layerProp.type === 'select' ? matchingLayer(scope.layers, obj(layerProp.select).name) : undefined
      if (!layer) continue
      const areaProp = obj(props[areaName])
      if (unsupported(areaProp)) throw new NotionError(missingArea)
      if (areaProp.type === 'relation' || areaProp.type === 'rollup') queriedRelation = true
      let areaValues: FieldValue[]
      try {
        areaValues = await get(id, areaProp)
      } catch (error) {
        if (error instanceof NotionError && [403, 404].includes(error.status ?? 0))
          throw new NotionError(missingArea)
        throw error
      }
      if (areaValues.length) hasAreaValue = true
      const selectedAreas = areaValues.filter((v) => matchingArea(scope.areas, v.name))
      if (!selectedAreas.length) continue
      const area = unique((withCatalog ? selectedAreas : areaValues).map((v) => v.name))
      const url = str(row.url)
      const page: NotionPage = {
        id,
        area,
        title: '',
        fronts: [],
        status: '',
        layer,
        tags: [],
        owners: [],
        verification: '',
        lastEdited: str(row.last_edited_time),
        warnings: [],
        url: /^https:\/\/(?:www\.|app\.)?notion\.(?:com|so)\//i.test(url)
          ? url
          : `https://www.notion.so/${id}`,
      }
      if (withCatalog) {
        page.fields = Object.create(null) as KnowledgeFields
        const areaField = columns.get(areaName)!
        const layerField = columns.get(layerName)!
        page.fields[areaField.id] = withOptions(areaField, selectedAreas)
        page.fields[layerField.id] = withOptions(layerField, fieldValues(layerProp))
      }
      for (const [name, value] of Object.entries(props)) {
        const prop = obj(value)
        const column = columns.get(name)
        if (!column) continue
        const key = column.role
        if ((!key && !page.fields) || key === 'area' || key === 'layer') continue
        if (withCatalog && prop.type === 'relation' && column.type !== 'relation')
          throw new NotionError(incomplete)
        if (unsupported(prop)) {
          page.warnings.push(`O Notion não conseguiu calcular “${name}”. Confira as bases vinculadas.`)
          continue
        }
        try {
          // Arbitrary relation targets are never fetched. Resolve only from the authorized snapshot below.
          const deferred = withCatalog && relations.has(column.id)
          const values = await get(id, prop, !deferred && !!key)
          if (page.fields) page.fields[column.id] = withOptions(column, values)
          if (!key || deferred) continue
          const strings = unique(values.map((v) => v.name))
          if (key === 'status' && strings.length && (prop.type === 'status' || prop.type === 'select')) {
            const color = obj(prop[prop.type]).color
            page.statusColor = notionColors.find((name) => name === color)
          }
          if (key === 'verification' && prop.type !== 'verification' && strings.length) strings.unshift(name)
          if (key === 'owners' || key === 'tags' || key === 'fronts')
            page[key] = unique([...page[key], ...strings])
          else page[key] = unique([page[key], ...strings]).join(' · ')
        } catch (error) {
          if (!(error instanceof NotionError) || ![403, 404].includes(error.status ?? 0)) throw error
          page.warnings.push(`Não foi possível ler a relação “${name}”. Confira o acesso à base vinculada.`)
        }
      }
      page.title ||= 'Sem título'
      pages.set(id, page)
      if (historical({ active: true, status: page.status })) delete page.fields
      else schema.pages.push(page)
    }
    // All-empty relations can mean that the related data source is not shared with the connection.
    if (queriedRelation && !hasAreaValue) throw new NotionError(missingArea)
  }
  if (!schemas.length) throw new NotionError(missingArea)
  if (previous?.properties.some((p) => p.dataSourceId && !schemas.some((s) => p.dataSourceId === s.id)))
    throw new NotionError('Uma fonte anterior não pôde ser lida. A última cópia local foi preservada.')
  for (const schema of schemas) {
    const relations = schema.properties.filter((p) => schema.relations.has(p.id))
    for (const page of schema.pages) {
      if (!page.fields) continue
      for (const { id: propertyId, role } of relations) {
        const values = (page.fields[propertyId] ?? []).flatMap(({ id }) => {
          const related = pages.get(id)
          return related && !historical({ active: true, status: related.status }) ? [{ id, name: related.title }] : []
        })
        page.fields[propertyId] = values
        if (role === 'fronts' || role === 'owners' || role === 'tags')
          page[role] = unique([...page[role], ...values.map((v) => v.name)])
      }
    }
  }
  return { pages: [...pages.values()], schemas }
}

async function discoverCatalog(read: Read, databaseId: string, schemas: SourceSchema[]) {
  const catalog: KnowledgeCatalog = { properties: schemas.flatMap((s) => s.properties), views: [] }
  const partial = 'Não foi possível ler todas as visões do Notion. As propriedades continuam disponíveis.'
  const seen = new Set<string>()
  try {
    const rows = paginate((cursor) =>
      read(`views?database_id=${notionId(databaseId)}${cursor ? '&start_cursor=' + encodeURIComponent(cursor) : ''}`),
    )
    for await (const row of rows) {
      try {
        const id = notionId(row.id)
        if (seen.has(id)) continue
        seen.add(id)
        const view = await read('views/' + id)
        if (view.in_trash || view.is_archived || view.archived) continue
        if ((view.id && notionId(view.id) !== id) ||
            (view.database_id && notionId(view.database_id) !== notionId(databaseId))) continue
        const source = view.data_source_id || row.data_source_id
        const schema = source
          ? schemas.find((s) => s.id === notionId(source))
          : schemas.length === 1 ? schemas[0] : undefined
        if (!schema || !view.name) {
          catalog.warning = partial
          continue
        }
        catalog.views.push(projectView(id, view, schema))
      } catch {
        catalog.warning = partial
      }
    }
  } catch {
    // The views API is optional. Never discard a complete document snapshot over it.
    catalog.warning = partial
  }
  return catalog
}

export function checkStatus(page: NotionPage, markdown: string) {
  if (!page.status) return
  const content = markdown.replace(/^```[^]*?^```/gm, '').replace(/<[^>\n]+>/g, '')
  // Only flag an explicit editorial notice, not instructions about draft campaigns.
  for (const line of content.split('\n')) {
    const match = normalize(line).match(
      /^(?:(?:aviso|atencao|status|versao|este documento|documento|pagina|esta pagina|metodologia|este pop) )*(?:ainda )?(?:esta )?(?:em )?(rascunho|aprovado|aprovada|a construir|migrado arquivar)\b/,
    )
    if (!match) continue
    const notice = match[1].replace('aprovada', 'aprovado')
    if (notice !== normalize(page.status).replace('aprovada', 'aprovado')) {
      page.warnings.push(
        `O texto indica “${match[1]}”. Prevalece a propriedade Status do Notion, “${page.status}”.`,
      )
      return
    }
  }
}

// The v2 endpoint can emit a page alias as an unknown tag without listing its
// block ID in unknown_block_ids. Read the block, never the linked page.
async function resolveAliases(read: Read, pageId: string, titles: Map<string, string>, markdown: string) {
  if (!markdown.includes('alt="alias"')) return markdown
  const marker =
    /^([ \t]*)<unknown\s+url="https:\/\/app\.notion\.com\/p\/([a-f\d-]{32,36})#([a-f\d-]{32,36})"\s+alt="alias"\s*\/>[ \t]*\r?$/i
  const lines = markdown.split('\n')
  let fence = ''
  let remaining = 64
  for (const [index, line] of lines.entries()) {
    const delimiter = line.trimStart().match(/^(`{3,}|~{3,})/)?.[1]
    if (delimiter) {
      if (!fence) fence = delimiter
      else if (delimiter.startsWith(fence)) fence = ''
      continue
    }
    if (fence) continue
    const match = line.match(marker)
    if (!match) continue
    try {
      if (notionId(match[2]) !== pageId) continue
      const id = notionId(match[3])
      if (!remaining--) break
      const block = await read(`blocks/${id}`)
      const parent = obj(block.parent)
      if (block.id && notionId(block.id) !== id) continue
      if (parent.page_id && notionId(parent.page_id) !== pageId) continue
      const link = obj(block.link_to_page)
      if (block.type !== 'link_to_page' || link.type !== 'page_id') continue
      const target = notionId(link.page_id)
      const title = (titles.get(target) || 'Abrir página no Notion')
        .replace(/[\r\n]+/g, ' ')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
      lines[index] = `${match[1]}<mention url="https://app.notion.com/p/${target}">${title}</mention>`
    } catch (error) {
      // Preserve the marker and the partial-content warning for the next sync.
      if (!(error instanceof NotionError)) throw error
      if (error.status !== 404 && error.status !== 403) break
    }
  }
  return lines.join('\n')
}

async function readMarkdown(read: Read, page: NotionPage, titles: Map<string, string>) {
  const seen = new Set<string>()
  let partial = false
  async function subtree(id: string): Promise<string> {
    seen.add(id)
    const data = await read(`pages/${id}/markdown?markdown_version=v2`)
    if (typeof data.markdown !== 'string') throw new NotionError(incomplete)
    let markdown = data.markdown
    const unknown = list(data.unknown_block_ids)
    if (data.truncated && !unknown.length) partial = true
    for (const raw of unknown) {
      const child = notionId(raw)
      // Replace only the placeholder corresponding to an ID returned by the API.
      const marker = new RegExp(
        `^([\\t ]*)<unknown\\b[^>]*?[/#]${child.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-?$2-?$3-?$4-?$5')}["'][^>]*\\/?>`,
        'im',
      )
      if (seen.has(child) || seen.size >= 64 || !marker.test(markdown)) {
        partial = true
        continue
      }
      try {
        const body = await subtree(child)
        markdown = markdown.replace(marker, (_match, indent: string) =>
          body
            .split('\n')
            .map((line) => indent + line)
            .join('\n'),
        )
      } catch (error) {
        if (!(error instanceof NotionError) || ![403, 404].includes(error.status ?? 0)) throw error
        partial = true
      }
    }
    return markdown
  }
  const markdown = await resolveAliases(read, page.id, titles, await subtree(page.id))
  if (partial || /<unknown\b/i.test(markdown))
    page.warnings.push(
      'Conteúdo parcial. Há blocos indisponíveis ou sem permissão de leitura. Confira o original no Notion.',
    )
  checkStatus(page, markdown)
  return markdown
}

export async function importNotion({
  token,
  databaseId,
  scope = importScope(),
  previousCatalog,
  onCatalog,
  previous,
  progress,
  fetcher = fetch,
}: ImportOptions): Promise<NotionPage[]> {
  if (!token.trim()) throw new NotionError('Informe o token da integração do Notion.')
  const read = client(token.trim(), fetcher)
  const { pages, schemas } = await scopedPages(read, databaseId, scope, !!onCatalog, previousCatalog)
  const titles = new Map(pages.map((page) => [page.id, page.title]))
  progress?.(0, pages.length)
  for (const [index, page] of pages.entries()) {
    if (!page.lastEdited || previous[page.id] !== page.lastEdited)
      page.markdown = await readMarkdown(read, page, titles)
    progress?.(index + 1, pages.length)
  }
  if (onCatalog) onCatalog(await discoverCatalog(read, databaseId, schemas))
  return pages
}
