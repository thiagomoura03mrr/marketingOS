import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { startRecording } from './recorder'
import { audioFormats, maxAudioBytes, type Meeting, type MeetingSummary } from './types'

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch('/api/meetings' + path, {
    cache: 'no-store',
    ...options,
    headers: { 'X-MarketingOS': '1', ...options.headers },
  }).catch(() => { throw new Error('Verifique se o servidor local do MarketingOS está aberto.') })
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) throw new Error(data?.error || 'O servidor local de reuniões está indisponível.')
  return data
}

export function save<T>(path: string, body: unknown, method = 'PUT') {
  return request<T>(path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
}

type Recording = Awaited<ReturnType<typeof startRecording>>
type SummaryState = { generating?: boolean; error?: string; actionId?: string }
type Status =
  | { phase: 'idle' | 'starting' | 'stopping' }
  | { phase: 'recording'; started: number; recorder: Recording }
  | { phase: 'ready' | 'sending'; file: File; id: string; recorded: boolean }

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const extension = (name: string) => name.split('.').at(-1)?.toLowerCase() ?? ''

// Capturing and uploading belong to the tab, not to the drawer. A user can keep
// working in the map and return to the same recording or retry a failed request.
function useSession() {
  const { notify } = useApp()
  const [status, setStatus] = useState<Status>({ phase: 'idle' })
  const [mode, setMode] = useState<'mic' | 'call'>('mic')
  const [title, setTitle] = useState('')
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [summaries, setSummaries] = useState<Record<string, SummaryState>>({})
  const [error, setError] = useState('')
  const capture = useRef<AbortController | null>(null)
  const upload = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const active = status.phase !== 'idle' || Object.values(summaries).some(s => s.generating)
  useEffect(() => {
    if (!active) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
  useEffect(() => () => {
    capture.current?.abort()
    upload.current?.abort()
  }, [])

  function prepare(file: File, recorded = false) {
    if (!Object.hasOwn(audioFormats, extension(file.name)) || !file.size) {
      setError('Escolha uma gravação válida em MP3, M4A, WAV, WebM, OGG, Opus, FLAC, AAC ou MP4.')
      return
    }
    if (file.size > maxAudioBytes && !recorded) {
      setError('O arquivo ultrapassa 200 MB. Exporte uma versão menor antes de enviar.')
      return
    }
    setTitle(recorded ? 'Reunião de ' + date.format(new Date()) : file.name.replace(/\.[^.]+$/, '').slice(0, 160))
    setError('')
    setStatus({ phase: 'ready', file, recorded, id: crypto.randomUUID() })
  }

  async function stop(recorder: Recording, reason?: string) {
    if (!capture.current) return
    capture.current = null
    setStatus({ phase: 'stopping' })
    try {
      prepare(await recorder.stop(), true)
      if (reason) setError(reason + ' Confira o trecho gravado antes de enviar.')
      notify('Gravação pronta para revisar em Reuniões.')
    } catch (err) {
      setStatus({ phase: 'idle' })
      setError((err as Error).message)
    }
  }

  async function start() {
    if (capture.current || status.phase !== 'idle') return
    const controller = new AbortController()
    capture.current = controller
    setError('')
    setStatus({ phase: 'starting' })
    try {
      const recording = await startRecording(mode, (reason) => void stop(recording, reason), controller.signal)
      if (controller.signal.aborted) return recording.discard()
      setStatus({ phase: 'recording', started: Date.now(), recorder: recording })
    } catch (err) {
      if (controller.signal.aborted) return
      capture.current = null
      setError((err as Error).message)
      setStatus({ phase: 'idle' })
    }
  }

  function discard() {
    capture.current?.abort()
    capture.current = null
    setStatus({ phase: 'idle' })
    setTitle('')
    setError('')
  }

  function summaryState(id: string, state?: SummaryState) {
    setSummaries(current => {
      const next = { ...current }
      if (state) next[id] = state
      else delete next[id]
      return next
    })
  }

  // Closing the drawer or switching meetings must not interrupt a paid request
  // or put its result in a different transcript.
  async function updateSummary(id: string, change?: { actionId: string; done: boolean }) {
    if (summaries[id]?.generating || summaries[id]?.actionId) return
    summaryState(id, change ? { actionId: change.actionId } : { generating: true })
    const path = '/' + id + '/summary'
    try {
      const summary = change
        ? await save<MeetingSummary>(path, change, 'PATCH')
        : await request<MeetingSummary>(path, { method: 'POST' })
      setMeeting(current => current?.id === id ? { ...current, summary } : current)
      summaryState(id)
    } catch (cause) {
      const message = (cause as Error).message
      summaryState(id, change ? undefined : { error: message })
      if (change) notify(message)
    }
  }

  async function transcribe() {
    if (status.phase !== 'ready' || !title.trim() || upload.current) return
    const controller = new AbortController()
    upload.current = controller
    setError('')
    setStatus({ ...status, phase: 'sending' })
    try {
      const result = await request<Meeting>('/transcribe', {
        method: 'POST', signal: controller.signal, body: status.file,
        headers: {
          'X-Meeting-Title': encodeURIComponent(title.trim()),
          'X-Meeting-Id': status.id,
          'X-Audio-Format': extension(status.file.name),
        },
      })
      setMeeting(result)
      setTitle('')
      setStatus({ phase: 'idle' })
      notify('Transcrição salva em Reuniões.')
    } catch (err) {
      setStatus(status)
      setError(controller.signal.aborted
        ? 'Envio cancelado. Se o áudio já chegou à ElevenLabs, pode haver cobrança.'
        : (err as Error).message)
    } finally {
      upload.current = null
    }
  }

  return { status, mode, setMode, start, stop, prepare, input, discard, transcribe, cancel: () => upload.current?.abort(),
    error, setError, title, setTitle, meeting, setMeeting, summaries, updateSummary,
    clearSummaryError: (id: string) => summaryState(id) }
}

const Context = createContext<ReturnType<typeof useSession> | null>(null)

export function MeetingProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  return (
    <Context.Provider value={session}>
      {children}
      <input hidden ref={session.input} type="file" aria-label="Arquivo de áudio"
        accept={Object.keys(audioFormats).map(ext => '.' + ext).join(',')}
        onChange={event => {
          const file = event.target.files?.[0]
          if (file && session.status.phase === 'idle') session.prepare(file)
          event.target.value = ''
        }} />
    </Context.Provider>
  )
}
export function useMeetings() {
  return useContext(Context)!
}
