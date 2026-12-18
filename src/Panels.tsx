import { Drawer, DrawerContent, useDrawerItem } from './arc/drawer'
import { Switch } from './arc/switch'
import { Button } from './arc/button'
import { Alert } from './arc/alert'
import { Kbd } from './arc/kbd'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronsLeftRight, ChevronsRightLeft, Database, RefreshCw } from 'lucide-react'
import { useApp } from './store'
import { IconButton } from './ui'
import { MaterialQuestions, ModelStatus, type MaterialTurn } from './notion/Questions'
import { syncSummary, useNotionSync } from './notion/Sync'
import { baseUrl, historical, type SyncState } from './notion/types'
import './panels.css'
import { Meetings } from './meetings/Meetings'

const date = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
})

function progressText(progress?: SyncState['progress']) {
  if (!progress?.total) return 'Consultando o Notion…'
  const stage = progress.stage === 'pages' ? 'Lendo documentos' : 'Conferindo imagens'
  return stage + ' · ' + progress.completed + ' de ' + progress.total
}

function NotionSettings() {
  const { state, all, busy, serverError, retry, sync } = useNotionSync()
  const missing = state?.credential === 'missing'
  const report = state?.report
  const archived = all?.filter(historical).length ?? 0
  const error = serverError
    ? 'Não foi possível acessar o servidor local. Verifique se o MarketingOS está aberto.'
    : state?.error
  const status = serverError ? 'Servidor indisponível'
    : busy ? 'Sincronizando'
    : missing ? 'Sem conexão'
    : error ? 'Falha ao sincronizar'
    : report ? 'Conectado'
    : state ? 'Pronto para importar' : 'Verificando…'
  return (
    <section className="sync-settings" aria-labelledby="notion-settings-title">
      <div className="sync-heading">
        <h2 id="notion-settings-title" className="panel-title">
          <Database size={20} aria-hidden="true" /> Notion
        </h2>
        <span className="status" data-state={error || missing ? 'warning' : !busy && report ? 'ok' : ''}>
          <i /> {status}
        </span>
      </div>
      <p>Base de processos da Murano · Somente leitura</p>
      {missing && (
        <section className="sync-guide">
          <h3>Conectar o Notion</h3>
          <p>
            Crie uma{' '}
            <a href="https://app.notion.com/developers/connections" target="_blank" rel="noreferrer">
              conexão interna <ArrowUpRight size={13} />
            </a>{' '}
            com acesso de leitura. Adicione a conexão à base de processos no Notion.
          </p>
          <p>
            Salve a chave como <code>NOTION_TOKEN</code> no arquivo <code>.env</code> do MarketingOS.
            Depois, clique em {report ? 'Sincronizar' : 'Importar do Notion'}.
          </p>
        </section>
      )}
      {error && (
        <Alert tone="warning" role="alert">
          {error}
        </Alert>
      )}
      {all && (report || all.length > 0) && (
        <dl className="sync-info">
          <div className="setting-row">
            <dt>Documentos ativos</dt>
            <dd>{all.length - archived}</dd>
          </div>
          {archived > 0 && (
            <div className="setting-row">
              <dt>Histórico privado</dt>
              <dd>{archived}</dd>
            </div>
          )}
          {report && (
            <div className="setting-row">
              <dt>Última sincronização</dt>
              <dd><time dateTime={report.at}>{date.format(new Date(report.at))}</time></dd>
            </div>
          )}
          <div className="setting-row">
            <dt>Atualização automática</dt>
            <dd>{serverError ? 'Indisponível' : missing ? 'Pausada' : 'A cada 15 min'}</dd>
          </div>
        </dl>
      )}
      <div className="sync-result" role="status">
        {busy ? progressText(state?.progress) : !error && report ? syncSummary(report) : null}
      </div>
      <div className="sync-actions">
        {serverError ? (
          <Button onClick={retry}>Tentar novamente</Button>
        ) : (
          <Button className="btn primary" onClick={sync} loading={busy} disabled={!state}>
            {!busy && <RefreshCw size={15} aria-hidden="true" />}
            {busy ? 'Sincronizando…' : report ? 'Sincronizar' : 'Importar do Notion'}
          </Button>
        )}
        <a className="btn" href={baseUrl} target="_blank" rel="noopener noreferrer">
          Base no Notion <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}

function Settings() {
  const { changes, setChanges } = useApp()
  return (
    <div className="panel-body settings">
      <NotionSettings />
      <h3>Respostas com IA</h3>
      <div className="setting-row">
        <span>OpenRouter</span>
        <ModelStatus />
      </div>
      <h3>Preferências do mapa</h3>
      {(['hideMini', 'reduce'] as const).map((k) => (
        <Switch
          key={k}
          className="setting-row"
          checked={changes[k]}
          label={k === 'hideMini' ? 'Ocultar minimapa' : 'Reduzir movimento'}
          onCheckedChange={(next) => setChanges((c) => ({ ...c, [k]: next }))}
        />
      ))}
      <p>Essas preferências ficam salvas neste navegador.</p>
      <h3>Prévia da interface</h3>
      <a className="setting-row" href="#design-system">
        Design System <ArrowUpRight size={16} aria-hidden="true" />
      </a>
      <a className="setting-row" href="#mvp">
        MarketingOS · Demonstração <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </div>
  )
}

function Help() {
  const { open } = useApp()
  return (
    <div className="panel-body settings">
      <h2 className="panel-title">Explorar as metodologias</h2>
      <p>
        Por padrão, o mapa agrupa as metodologias por área e frente. Clique em uma frente e depois em uma
        metodologia para ver seus documentos. Use a roda do mouse ou o gesto de pinça para mudar
        o zoom. Arraste para mover o mapa.
      </p>
      <p>
        Abra <strong>Estrutura do mapa</strong> no menu inferior para seguir uma visão do Notion,
        agrupar documentos por propriedades ou explorar relações. As visões personalizadas ficam
        neste navegador. Escolha <strong>Metodologias</strong> para voltar à organização original.
      </p>
      <p>
        Use o menu flutuante para alternar entre Mapa e Lista. Na lista, explore as frentes e camadas. Os materiais de apoio também aparecem
        quando ainda não têm uma metodologia vinculada. Abra qualquer documento para ler o Markdown formatado.
      </p>
      <p>Para atualizar os documentos, acesse Configurações e sincronize a base do Notion.</p>
      {Object.entries({
        'Buscar documentos': 'mod+k',
        'Aproximar ou afastar': '+ / −',
        'Selecionar no mapa': '← ↑ ↓ →',
        'Aproximar ou abrir seleção': 'Enter',
        'Voltar um nível no mapa': 'Esc / ⌫',
        'Enquadrar o mapa': '0',
        'Alternar entre mapa e lista': 'mod+\\',
        'Ajuda e atalhos': '?',
      }).map(([label, keys]) => (
        <div key={label} className="setting-row">
          {label}
          {keys.startsWith('mod+') ? <Kbd keys={keys} /> : <Kbd>{keys}</Kbd>}
        </div>
      ))}
      <h3>Consultar os materiais</h3>
      <p>As respostas usam as versões aprovadas e ativas do Notion. Abra uma citação para conferir o trecho original.</p>
      <Button className="btn" onClick={() => open({ type: 'ask' })}>
        Perguntar
        <ArrowUpRight size={15} />
      </Button>
    </div>
  )
}

const titles = {
  meetings: 'Reuniões',
  ask: 'Perguntar',
  help: 'Ajuda e atalhos',
  settings: 'Configurações',
}

export default function Panels() {
  const { panel: active, panels, wide, setWide, close } = useApp()
  const stack = useDrawerItem(active ? panels : null)
  const p = stack?.at(-1)
  const [materials, setMaterials] = useState<MaterialTurn[]>([])
  const [useMaterialAI, setUseMaterialAI] = useState(true)
  // The drawer has no Radix trigger. Remember the opener
  // before autofocus and keep it while the user moves through panel history.
  const opener = useRef<HTMLElement | null>(null)
  const stackOpen = useRef(false)
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (active && !stackOpen.current && focused instanceof HTMLElement) {
      if (!focused.closest('[role="dialog"]') || focused.closest('.document-drawer')) opener.current = focused
    }
    stackOpen.current = !!active
  }, [active])
  function restoreFocus(event: Event) {
    event.preventDefault()
    // Radix dispatches this after unmount, including when one panel replaces another.
    if (stackOpen.current) return
    const target = opener.current
    opener.current = null
    if (document.activeElement !== document.body) return
    const reader = document.querySelector<HTMLElement>('.document-drawer[data-state="open"]')
    if (reader && !reader.contains(target)) reader.focus({ preventScroll: true })
    else if (target?.isConnected) target.focus({ preventScroll: true })
  }
  if (!p) return null
  const depth = stack?.length ?? 0
  return (
    <Drawer
      open={!!active}
      onOpenChange={(open) => {
        if (!open && active) close()
      }}
    >
      <DrawerContent
        key={p.type + '-' + depth}
        title={titles[p.type]}
        className={'panel' + (wide ? ' expanded' : '') + (p.type === 'meetings' ? ' meetings-panel' : '')}
        onCloseButton={() => close(true)}
        onCloseAutoFocus={restoreFocus}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || !active) return
          // A source dialog rendered in a portal has its own Escape behavior.
          if (!(event.target instanceof Element) || event.target.closest('[role="dialog"]') !== event.currentTarget) return
          event.preventDefault()
          event.stopPropagation()
          close()
        }}
        leading={
          depth > 1 && <IconButton label="Voltar no painel" icon={ArrowLeft} onClick={() => close()} />
        }
        actions={
          <IconButton
            label={wide ? 'Recolher painel' : 'Expandir painel'}
            icon={wide ? ChevronsRightLeft : ChevronsLeftRight}
            onClick={() => setWide(!wide)}
          />
        }
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          const dialog = event.target as HTMLElement
          const target = p.type === 'ask' ? dialog.querySelector('textarea') : null
          ;(target ?? dialog).focus()
        }}
      >
        {p.type === 'settings' && <Settings />}
        {p.type === 'meetings' && <Meetings section={p.section} />}
        {p.type === 'ask' && (
          <MaterialQuestions
            turns={materials}
            update={setMaterials}
            preferAI={useMaterialAI}
            setAI={setUseMaterialAI}
          />
        )}
        {p.type === 'help' && <Help />}
      </DrawerContent>
    </Drawer>
  )
}
