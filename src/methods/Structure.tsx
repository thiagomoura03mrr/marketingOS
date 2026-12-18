import { useMemo, useState } from 'react'
import { ChevronRight, FileText, GitFork, Layers, Plus, Trash2, X } from 'lucide-react'
import { Button } from '../arc/button'
import { DialogClose, DialogContent, DialogTrigger } from '../arc/dialog'
import { ReorderableList } from '../arc/reorderable-list'
import { Select } from '../arc/select'
import SegmentedControl from '../arc/segmented-control'
import { Switch } from '../arc/switch'
import type { MethodMap, Source } from '../notion/types'
import type { KnowledgeGroup } from '../knowledge'
import { useApp } from '../store'
import { IconButton } from '../ui'
import { defaultView, linksWithin, mapProperties, project, resolveProperty, type MapView } from './projection'
import type { CustomView } from './preferences'

const modes = [
  { value: 'methods', label: 'Metodologias' },
  { value: 'notion', label: 'Notion' },
  { value: 'custom', label: 'Personalizada' },
  { value: 'relations', label: 'Relações' },
]

export function StructureButton({ view, data }: { view: MapView; data?: MethodMap }) {
  const name =
    view.mode === 'methods'
      ? 'Estrutura'
      : view.mode === 'relations'
        ? 'Relações'
        : view.mode === 'custom'
          ? view.name
          : data?.catalog?.views.find((v) => v.id === view.viewId)?.name || 'Notion'
  return (
    <DialogTrigger asChild>
      <Button
        className="btn glass structure-trigger"
        aria-label="Estrutura do mapa"
        title={'Estrutura do mapa · ' + name}
      >
        <Layers size={15} />
        <span>{name}</span>
      </Button>
    </DialogTrigger>
  )
}

function preview(tree: KnowledgeGroup) {
  const docs = new Set<string>()
  let groups = 0
  let refs = 0
  function visit(node: KnowledgeGroup) {
    for (const child of node.children) {
      if (child.kind === 'group') {
        groups++
        visit(child)
      } else {
        docs.add(child.id)
        for (const id of child.related) docs.add(id)
        if (child.reference) refs++
      }
    }
  }
  visit(tree)
  return [
    groups + (groups === 1 ? ' grupo' : ' grupos'),
    docs.size + (docs.size === 1 ? ' documento único' : ' documentos únicos'),
    refs ? refs + (refs === 1 ? ' referência ↗' : ' referências ↗') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

type Props = { pages: Source[]; data: MethodMap; view: MapView; close: () => void }
function Editor({ data, pages, view, close }: Props) {
  const { savedStructures: saved, applyStructure, workspace } = useApp()
  const { front, warnings } = workspace.notion ?? {}
  const [mode, setMode] = useState(view.mode)
  const [removing, setRemoving] = useState(false)
  const props = mapProperties(data.catalog)
  const views = data.catalog?.views ?? []
  const [notion, setNotion] = useState(
    view.mode === 'notion' ? view.viewId : views.find((v) => !v.warning)?.id || '',
  )
  const selected = views.find((v) => v.id === notion)
  function fresh(): CustomView {
    const levels = ['status', 'layer', 'fronts'].flatMap(
      (role) => props.find((p) => p.role === role)?.id ?? [],
    )
    return { mode: 'custom', id: '', name: '', levels }
  }
  const [custom, setCustom] = useState<CustomView>(() =>
    view.mode === 'custom' ? view : (saved[0] ?? fresh()),
  )
  const links = useMemo(
    () => linksWithin(pages, data.links ?? [], front, warnings),
    [pages, data, front, warnings],
  )
  const suggestions = links.filter((l) => l.origin === 'code').length
  const [graph, setGraph] = useState<Extract<MapView, { mode: 'relations' }>>(() =>
    view.mode === 'relations'
      ? view
      : {
          mode: 'relations',
          relation: '',
          reverse: false,
          suggestions: suggestions > 0 && suggestions === links.length,
        },
  )
  const relationOptions = [
    { value: '', label: 'Todos os vínculos' },
    ...props.filter((p) => p.type === 'relation').map((p) => ({ value: 'property/' + p.id, label: p.name })),
    { value: 'reference', label: 'Referências entre páginas' },
  ]
  const levels = custom.levels.map((id) => resolveProperty(props, id)?.id || id)
  const draft = useMemo<MapView>(() => {
    if (mode === 'custom') return custom
    if (mode === 'notion') return { mode, viewId: notion }
    if (mode === 'relations') return graph
    return defaultView
  }, [mode, custom, notion, graph])
  const result = useMemo(() => {
    try {
      return { caption: preview(project(pages, data, draft, front, warnings)) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Estrutura indisponível' }
    }
  }, [pages, data, draft, front, warnings])
  const names = (ids: string[]) =>
    ids.map((id) => resolveProperty(props, id)?.name ?? 'Propriedade indisponível')
  const name = custom.name.trim() || (names(levels).join(' · ') || 'Todos os documentos').slice(0, 80)
  const duplicate =
    mode === 'custom' &&
    saved.some(
      (v) => v.id !== custom.id && v.name.localeCompare(name, 'pt-BR', { sensitivity: 'base' }) === 0,
    )
  const error = duplicate ? 'Já existe uma visão com esse nome.' : result.error
  function apply() {
    if (error) return
    if (mode === 'custom') {
      const next = { ...custom, name, levels, id: custom.id || crypto.randomUUID() }
      applyStructure(next, [...saved.filter((s) => s.id !== next.id), next])
    } else applyStructure(draft, saved)
    close()
  }
  const path =
    mode === 'methods'
      ? ['Área', 'Frente', 'Metodologia', 'Apoios']
      : mode === 'relations'
        ? [graph.reverse ? 'Destino' : 'Origem', 'Páginas relacionadas']
        : [...names(mode === 'custom' ? levels : (selected?.levels ?? [])), 'Documento']
  const addable = props.filter((p) => !levels.includes(p.id))
  const editing = saved.some((v) => v.id === custom.id)
  return (
    <div className="structure-form">
      <SegmentedControl
        label="Organização"
        fullWidth
        options={modes}
        value={mode}
        onValueChange={(next) => {
          setMode(next as MapView['mode'])
          setRemoving(false)
        }}
      />
      {mode === 'methods' && (
        <p>
          Agrupe por área e frente. Cada cartão reúne uma metodologia e os documentos de apoio vinculados a
          ela.
        </p>
      )}
      {mode === 'notion' && (
        <>
          <div className="structure-field">
            <span>Visualização no Notion</span>
            <Select
              label="Visualização no Notion"
              value={selected?.id ?? ''}
              onValueChange={setNotion}
              disabled={!views.length}
              placeholder={views.length ? 'Escolher uma visualização' : 'Nenhuma visão sincronizada'}
              options={views.map((v) => ({ value: v.id, label: v.name }))}
            />
          </div>
          <p>
            O mapa acompanha os agrupamentos da visualização a cada sincronização, dentro do acervo
            autorizado.
          </p>
          {data.catalog?.warning && <p className="amber">{data.catalog.warning}</p>}
        </>
      )}
      {mode === 'custom' && (
        <>
          {saved.length > 0 && (
            <div className="structure-choices">
              <Select
                label="Visões salvas"
                value={editing ? custom.id : ''}
                options={[
                  { value: '', label: 'Nova visão' },
                  ...saved.map((v) => ({ value: v.id, label: v.name })),
                ]}
                onValueChange={(id) => {
                  setCustom(saved.find((v) => v.id === id) ?? fresh())
                  setRemoving(false)
                }}
              />
              {editing && (
                <IconButton label="Excluir visão" icon={Trash2} onClick={() => setRemoving(true)} />
              )}
            </div>
          )}
          {removing && (
            <div className="structure-choices">
              <span>Excluir esta visão local?</span>
              <Button className="btn sm" onClick={() => setRemoving(false)}>
                Cancelar
              </Button>
              <Button
                className="btn sm destructive"
                onClick={() => {
                  const next = saved.filter((v) => v.id !== custom.id)
                  applyStructure(view.mode === 'custom' && view.id === custom.id ? defaultView : view, next)
                  close()
                }}
              >
                Excluir
              </Button>
            </div>
          )}
          <label className="structure-field">
            Nome da visão
            <span className="field">
              <input
                aria-label="Nome da visão"
                value={custom.name}
                maxLength={80}
                placeholder={name}
                onChange={(e) => setCustom({ ...custom, name: e.target.value })}
              />
            </span>
          </label>
          <div className="structure-field">
            <span>Níveis do mapa</span>
            <ReorderableList
              label="Níveis do mapa"
              items={levels.map((id) => ({ id, title: names([id])[0] }))}
              onReorder={(ids) => setCustom({ ...custom, levels: ids })}
              actions={(item) => (
                <IconButton
                  icon={X}
                  label={'Remover ' + item.title}
                  onClick={() => setCustom({ ...custom, levels: levels.filter((id) => id !== item.id) })}
                />
              )}
            />
            {!!addable.length && (
              <Select
                label="Adicionar nível"
                value=""
                leading={<Plus size={15} />}
                placeholder="Adicionar nível"
                onValueChange={(id) => {
                  if (id) setCustom({ ...custom, levels: [...levels, id] })
                }}
                options={addable.map((p) => ({ value: p.id, label: p.name }))}
              />
            )}
          </div>
          <p>
            Arraste os níveis ou use as setas sobre a alça para reordenar. As visões ficam salvas neste
            navegador.
          </p>
        </>
      )}
      {mode === 'relations' && (
        <>
          <div className="structure-field">
            <span>Vínculos que formam os grupos</span>
            <Select
              label="Tipo de vínculo"
              value={graph.relation}
              options={relationOptions}
              onValueChange={(relation) => setGraph({ ...graph, relation })}
            />
          </div>
          <SegmentedControl
            fullWidth
            label="Direção"
            value={graph.reverse ? 'in' : 'out'}
            onValueChange={(v) => setGraph({ ...graph, reverse: v === 'in' })}
            options={[
              { value: 'out', label: 'Da origem ao destino' },
              { value: 'in', label: 'Do destino à origem' },
            ]}
          />
          {!graph.relation && (
            <Switch
              className="setting-row"
              label={'Incluir sugestões por código (' + suggestions + ')'}
              checked={graph.suggestions}
              onCheckedChange={(suggestions) => setGraph({ ...graph, suggestions })}
            />
          )}
          <p>
            {suggestions && suggestions === links.length && !graph.relation
              ? 'Todos os vínculos encontrados são sugestões por código. '
              : ''}
            Uma página já expandida aparece como referência ↗ nos outros caminhos e conta uma vez.
          </p>
        </>
      )}
      <div className="structure-preview" aria-live="polite">
        {(front || warnings) && (
          <div className="structure-summary">
            {[front, warnings && 'Só com avisos'].filter(Boolean).join(' · ')}
          </div>
        )}
        {error ? (
          <span className="amber">{error}</span>
        ) : (
          <>
            <div className="structure-path">
              {mode === 'relations' ? <GitFork size={15} /> : <Layers size={15} />}
              {path.map((p, i) => (
                <span key={i}>
                  {i > 0 && <ChevronRight size={13} />} {p}
                </span>
              ))}
            </div>
            <div className="structure-summary">
              <FileText size={13} />
              {result.caption}
            </div>
          </>
        )}
      </div>
      <div className="structure-actions">
        <DialogClose asChild>
          <Button>Cancelar</Button>
        </DialogClose>
        <Button className="btn primary" disabled={!!error || removing} onClick={apply}>
          {mode === 'custom' ? 'Salvar e aplicar' : 'Aplicar'}
        </Button>
      </div>
    </div>
  )
}

export function StructureEditor(props: Props) {
  return (
    <DialogContent title="Estrutura do mapa" className="structure-dialog">
      <Editor {...props} />
    </DialogContent>
  )
}
