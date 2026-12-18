import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, AudioLines, BookOpen, Check, ChevronRight, Download, FileAudio2,
  KeyRound, Mic, MonitorSpeaker, Square, Upload,
} from 'lucide-react'
import { Button } from '../arc/button'
import { Alert } from '../arc/alert'
import SegmentedControl from '../arc/segmented-control'
import { SearchField } from '../arc/search-field'
import { useApp } from '../store'
import { request, save, useMeetings } from './session'
import { defaultTerms, maxAudioBytes, validateTerms, type Meeting, type MeetingInfo, type MeetingSection, type Settings } from './types'
import { Transcript } from './Transcript'
import './meetings.css'

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const modes = [
  { value: 'mic', label: <><Mic />Presencial</> },
  { value: 'call', label: <><MonitorSpeaker />Chamada</> },
]

function Preferences({ settings, update, disabled, edit, setEdit }: {
  settings: Settings; update: (s: Settings) => void; disabled: boolean
  edit: 'terms' | 'key' | null; setEdit: (panel: 'terms' | 'key' | null) => void
}) {
  const { notify } = useApp()
  const [terms, setTerms] = useState(() => settings.terms.join(', '))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = useRef<HTMLInputElement>(null)
  const source = settings.credential
  function toggle(section: typeof edit) {
    setError('')
    setTerms(settings.terms.join(', '))
    setEdit(section === edit ? null : section)
  }
  async function submit(remove = false) {
    if (disabled || busy) return
    setBusy(true)
    setError('')
    try {
      if (edit === 'terms') {
        const list = validateTerms(terms.split(/[,;\n]/u))
        update(await save<Settings>('/terms', { terms: list }))
        notify('Vocabulário atualizado.')
      } else {
        update(remove
          ? await request<Settings>('/key', { method: 'DELETE' })
          : await save<Settings>('/key', { key: key.current?.value.trim() }))
        notify(remove ? 'Chave local removida.' : 'Chave salva. O acesso será verificado na primeira transcrição.')
      }
      setEdit(null)
    } catch (err) {
      setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return (
    <div className="meeting-options">
      <div className="meeting-row">
        <Button className="btn sm subtle" aria-expanded={edit === 'terms'} disabled={busy || disabled}
          onClick={() => toggle('terms')}>
          <BookOpen size={14} /> Vocabulário <span>{settings.terms.length}</span>
        </Button>
        <Button className="btn sm subtle" aria-expanded={edit === 'key'} disabled={busy || disabled}
          onClick={() => toggle('key')}>
          {source === 'missing' ? <KeyRound size={14} /> : <Check size={14} />}
          {source === 'missing' ? 'Configurar chave' : 'Chave configurada'}
        </Button>
      </div>
      {edit && (
        <form className="meeting-edit" onSubmit={e => { e.preventDefault(); void submit() }}>
          {edit === 'terms' ? (
            <>
              <label htmlFor="meeting-terms">Vocabulário da Murano</label>
              <p>Separe termos por vírgula ou linha. Até 1.000 termos de 5 palavras e 50 caracteres cada.
                Deixe em branco para transcrever sem o adicional de vocabulário.</p>
              <textarea autoFocus className="field" id="meeting-terms" rows={6} disabled={busy} value={terms}
                onChange={e => setTerms(e.target.value)} spellCheck={false} />
              <div className="meeting-row">
                <Button className="btn sm primary" type="submit" disabled={disabled || busy}>Salvar vocabulário</Button>
                <Button className="btn sm subtle" disabled={busy}
                  onClick={() => setTerms(defaultTerms.join(', '))}>Restaurar padrão</Button>
              </div>
            </>
          ) : source === 'env' ? (
            <p>O servidor usa <code>ELEVENLABS_API_KEY</code>. Altere a chave no ambiente ou no arquivo .env.</p>
          ) : (
            <>
              <label htmlFor="meeting-key">Chave da ElevenLabs</label>
              <p>
                <a href="https://elevenlabs.io/app/api/api-keys" rel="noreferrer" target="_blank">Crie uma chave <ArrowUpRight size={13} /></a>
                {' '}com acesso a Speech to Text. O servidor guarda a chave em um arquivo privado no Mac.
              </p>
              <input autoFocus className="field" type="password" id="meeting-key" autoComplete="off" required
                placeholder={source === 'local' ? 'Nova chave' : 'Cole a chave de API'} ref={key}
                minLength={16} maxLength={512} disabled={busy} />
              <div className="meeting-row">
                <Button className="btn sm primary" type="submit" disabled={disabled || busy}>Salvar chave</Button>
                {source === 'local' && (
                  <Button className="btn sm destructive" disabled={disabled || busy}
                    onClick={() => void submit(true)}>Remover chave</Button>
                )}
              </div>
            </>
          )}
          {error && <Alert tone="warning" role="alert">{error}</Alert>}
        </form>
      )}
    </div>
  )
}

function Meter({ level, started }: { level: () => number; started: number }) {
  const [elapsed, setElapsed] = useState(0)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function tick() {
      if (bar.current) bar.current.style.transform = 'scaleX(' + level() + ')'
      setElapsed(Math.floor((Date.now() - started) / 1000))
    }
    tick()
    const timer = setInterval(tick, 100)
    return () => clearInterval(timer)
  }, [started, level])
  return (
    <div className="meeting-meter">
      <div><i />Gravando <span>{new Date(elapsed * 1000).toISOString().slice(11, 19)}</span></div>
      <div aria-hidden="true"><div ref={bar} /></div>
    </div>
  )
}

function Preview({ file, recorded, enabled }: { file: File; recorded: boolean; enabled: boolean }) {
  const { title, setTitle, transcribe, status, cancel, discard } = useMeetings()
  const [url, setUrl] = useState('')
  const [confirm, setConfirm] = useState(false)
  const sending = status.phase === 'sending'
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <div className="meeting-review">
      <label htmlFor="meeting-title">Título da reunião</label>
      <input className="field" id="meeting-title" value={title} disabled={sending}
        maxLength={160} placeholder="Título da reunião" onChange={event => setTitle(event.target.value)} />
      <div className="meeting-filename"><FileAudio2 size={15} /><span>{file.name}</span>
        <small>{(file.size / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB</small>
      </div>
      {url && <audio src={url} controls preload="metadata" aria-label="Ouvir gravação" />}
      {file.size > maxAudioBytes && <Alert tone="warning">Baixe a gravação e reduza o arquivo para até 200 MB.</Alert>}
      <div className="meeting-row">
        {url && <a className="btn sm" download={file.name} href={url}><Download size={14} /> Baixar áudio</a>}
        {!sending && !confirm && (
          <Button className="btn sm subtle" onClick={() => recorded ? setConfirm(true) : discard()}>
            {recorded ? 'Descartar áudio' : 'Remover arquivo'}
          </Button>
        )}
      </div>
      {confirm ? (
        <>
          <p>Descartar esta gravação da aba? Baixe uma cópia antes se quiser guardar o áudio.</p>
          <div className="meeting-row">
            <Button className="btn sm destructive" onClick={discard}>Descartar gravação</Button>
            <Button className="btn sm" onClick={() => setConfirm(false)}>Manter</Button>
          </div>
        </>
      ) : (
        <>
          <p>Ao transcrever, o arquivo completo{!recorded && /\.(mp4|webm)$/i.test(file.name) && ' (inclusive vídeo, se houver)'} e os termos seguem para a ElevenLabs, que pode armazená-los e cobrar pelo uso.
            Só a transcrição fica no histórico local. Baixe o áudio antes de enviar se quiser guardá-lo.</p>
          <div className="meeting-row">
            <Button className="btn primary" loading={sending}
              disabled={!enabled || !title.trim() || file.size > maxAudioBytes} onClick={transcribe}>
              {!sending && <AudioLines size={16} />}{sending ? 'Transcrevendo…' : 'Transcrever com Scribe v3'}
            </Button>
            {sending && <Button onClick={cancel}>Cancelar</Button>}
          </div>
        </>
      )}
    </div>
  )
}

function Capture({ enabled }: { enabled: boolean }) {
  const { status, error, mode, setMode, start, stop, discard, input } = useMeetings()
  return (
    <>
      {status.phase === 'idle' && (
        <>
          <SegmentedControl value={mode} options={modes} label="Origem do áudio"
            onValueChange={value => setMode(value === 'mic' ? 'mic' : 'call')} />
          <p>{mode === 'mic'
            ? 'Grave pelo microfone deste dispositivo. Peça autorização aos participantes antes de começar.'
            : 'Com autorização dos participantes, selecione a aba da chamada no Chrome e marque “Compartilhar áudio da aba”. Gravamos seu microfone e o áudio compartilhado, sem vídeo.'}</p>
          <div className="meeting-row">
            <Button className="btn primary" onClick={start}>
              <span className="meeting-dot" />Iniciar gravação
            </Button>
            <Button onClick={() => input.current?.click()}><Upload size={15} />Importar áudio</Button>
          </div>
          <p className="meeting-small">Gravações de até 3 h · Arquivos de até 200 MB</p>
        </>
      )}
      {status.phase === 'starting' && (
        <div className="meeting-row">
          <span role="status">Aguardando permissão do navegador…</span>
          <Button onClick={discard}>Cancelar</Button>
        </div>
      )}
      {status.phase === 'recording' && (
        <>
          <Meter started={status.started} level={status.recorder.level} />
          <p>Você pode fechar o painel e continuar trabalhando. Mantenha a aba aberta até salvar a gravação.</p>
          <Button className="btn destructive" onClick={() => stop(status.recorder)}>
            <Square fill="currentColor" size={13} /> Parar e revisar
          </Button>
        </>
      )}
      {status.phase === 'stopping' && <p role="status">Preparando gravação…</p>}
      {(status.phase === 'ready' || status.phase === 'sending') &&
        <Preview enabled={enabled} file={status.file} recorded={status.recorded} />}
      {error && <Alert role="alert" tone="warning">{error}</Alert>}
    </>
  )
}

function History() {
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<MeetingInfo[]>()
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(false)
  const { setMeeting } = useMeetings()
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setError('')
      request<MeetingInfo[]>(query ? '?q=' + encodeURIComponent(query) : '', { signal: controller.signal })
        .then(value => { if (!controller.signal.aborted) setRows(value) })
        .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    }, query ? 140 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query, refresh])
  async function show(id: string) {
    setLoading(true)
    try { setMeeting(await request<Meeting>('/' + id)) }
    catch (err) { setError((err as Error).message) }
    finally { setLoading(false) }
  }
  return (
    <section className="meeting-history">
      <h2 className="panel-title">Transcrições neste Mac</h2>
      {(!!rows?.length || query) && <SearchField label="Buscar nas reuniões" placeholder="Buscar no título ou nas falas"
        maxLength={160} value={query} onValueChange={setQuery} />}
      {error
        ? <Alert tone="warning" role="alert">{error} <button onClick={() => setRefresh(n => n + 1)}>Tentar novamente</button></Alert>
        : !rows ? <p role="status">Carregando…</p>
        : !rows.length ? <p>{query ? 'Nenhuma transcrição encontrada.' : 'Suas transcrições aparecerão aqui, separadas dos documentos do Notion.'}</p>
        : <ul>{rows.map(item => (
          <li key={item.id}>
            <button disabled={loading} onClick={() => show(item.id)}>
              <AudioLines size={16} /><strong>{item.title}</strong>
              <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
              <ChevronRight size={14} />
            </button>
          </li>
        ))}</ul>}
    </section>
  )
}

export function Meetings({ section }: { section?: MeetingSection }) {
  const { meeting, setMeeting, status } = useMeetings()
  const [edit, setEdit] = useState<'terms' | 'key' | null>(section === 'terms' || section === 'key' ? section : null)
  const [settings, setSettings] = useState<Settings>()
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    request<Settings>('/settings', { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setSettings(value) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [refresh])
  if (meeting) return (
    <Transcript key={meeting.id} meeting={meeting} onBack={() => { setEdit(null); setMeeting(null) }}
      onDelete={async () => {
        await request('/' + meeting.id, { method: 'DELETE' })
        setEdit(null)
        setMeeting(null)
      }}
      onRenameSpeaker={async (speaker, name) => {
        const names = await save<Record<string, string>>('/' + meeting.id, { speaker, name }, 'PATCH')
        setMeeting(current => current?.id === meeting.id ? { ...current, speakerNames: names } : current)
      }} />
  )
  return (
    <div className="panel-body meetings">
      {status.phase === 'idle' && section === 'history' && <History />}
      <section className="meeting-new">
        <div className="meeting-heading">
          <h2 className="panel-title">{status.phase === 'recording' ? 'Gravação em andamento' :
            status.phase === 'ready' || status.phase === 'sending' ? 'Revisar áudio' : 'Nova transcrição'}</h2>
          <span><AudioLines size={15} />Scribe v3</span>
        </div>
        <Capture enabled={!!settings && settings.credential !== 'missing' && !edit} />
        {error && <Alert role="alert" tone="warning">{error} <button onClick={() => setRefresh(n => n + 1)}>Tentar novamente</button></Alert>}
        {settings && (
          <>
            <Preferences settings={settings} update={setSettings} edit={edit} setEdit={setEdit}
              disabled={status.phase === 'sending'} />
            <p className="meeting-small">
              Português e inglês · Falantes separados · Números em dígitos
            </p>
            {settings.credential === 'missing' &&
              <p className="meeting-key-note">Configure a chave da ElevenLabs para transcrever. Você já pode gravar e baixar o áudio.</p>}
          </>
        )}
      </section>
      {status.phase === 'idle' && section !== 'history' && <History />}
    </div>
  )
}
