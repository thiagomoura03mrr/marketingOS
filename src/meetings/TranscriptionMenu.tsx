import { useRef } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  AudioLines,
  BookOpen,
  FileText,
  History,
  KeyRound,
  Mic,
  MonitorSpeaker,
  Square,
  Upload,
} from 'lucide-react'
import { DropdownMenu } from '../arc/dropdown-menu'
import { useApp } from '../store'
import { useMeetings } from './session'
import type { MeetingSection } from './types'

const labels = {
  idle: 'Transcrição',
  starting: 'Conectando',
  recording: 'Gravando',
  stopping: 'Finalizando',
  ready: 'Revisar áudio',
  sending: 'Transcrevendo',
}

export function TranscriptionMenu() {
  const { open } = useApp()
  const { status, setMode, input, meeting, setMeeting, stop } = useMeetings()
  const trigger = useRef<HTMLButtonElement>(null)
  const label = labels[status.phase]

  function show(section?: MeetingSection, resume = false) {
    // The drawer restores focus to its opener. Menu items disappear on selection.
    trigger.current?.focus({ preventScroll: true })
    if (!resume) setMeeting(null)
    open({ type: 'meetings', section })
  }
  return (
    <DropdownMenu
      label={label}
      align="end"
      icon={<AudioLines size={16} aria-hidden />}
      className="btn toolbar-surface meetings-trigger"
      menuClassName="meetings-menu"
      triggerRef={trigger}
      triggerProps={{ title: label, 'data-phase': status.phase }}
    >
      {status.phase === 'idle' ? (
        <>
          <Menu.Item
            onSelect={() => {
              setMode('mic')
              show()
            }}
          >
            <Mic />
            Gravar presencialmente
          </Menu.Item>
          <Menu.Item
            onSelect={() => {
              setMode('call')
              show()
            }}
          >
            <MonitorSpeaker />
            Gravar chamada
          </Menu.Item>
          <Menu.Item
            onSelect={() => {
              show()
              input.current?.click()
            }}
          >
            <Upload />
            Importar áudio
          </Menu.Item>
          <Menu.Separator />
          {meeting && (
            <Menu.Item onSelect={() => show(undefined, true)}>
              <FileText />
              Retomar leitura
            </Menu.Item>
          )}
          <Menu.Item onSelect={() => show('history')}>
            <History />
            Histórico de transcrições
          </Menu.Item>
        </>
      ) : (
        <>
          <Menu.Item onSelect={() => show()}>
            <AudioLines />
            {status.phase === 'sending'
              ? 'Acompanhar transcrição'
              : status.phase === 'ready'
                ? 'Revisar áudio'
                : 'Ver gravação'}
          </Menu.Item>
          {status.phase === 'recording' && (
            <Menu.Item
              onSelect={() => {
                show()
                void stop(status.recorder)
              }}
            >
              <Square />
              Parar e revisar
            </Menu.Item>
          )}
        </>
      )}
      {status.phase !== 'sending' && (
        <>
          <Menu.Separator />
          <Menu.Item onSelect={() => show('terms')}>
            <BookOpen />
            Vocabulário
          </Menu.Item>
          <Menu.Item onSelect={() => show('key')}>
            <KeyRound />
            Chave da ElevenLabs
          </Menu.Item>
        </>
      )}
    </DropdownMenu>
  )
}
