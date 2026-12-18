import { Tooltip } from './arc/tooltip'
import { Button } from './arc/button'
import { DropdownMenu } from './arc/dropdown-menu'
import { EmptyState } from './arc/feedback'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  BookOpen,
  CalendarClock,
  Check,
  ShieldCheck,
  MessageCircle,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode, ReactElement } from 'react'
import { useApp } from './store'

export function Tip({
  label,
  children,
  disabled,
  side = 'top',
}: {
  label: string
  children: ReactElement
  disabled?: boolean
  side?: 'top' | 'bottom' | 'right' | 'left'
}) {
  if (disabled) return children
  return (
    <Tooltip content={label} side={side}>
      {children}
    </Tooltip>
  )
}
export function IconButton({
  label,
  icon: Icon,
  onClick,
  disabled = false,
  size = 17,
  active = false,
}: {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
  size?: number
  active?: boolean
}) {
  return (
    <Tip label={label}>
      <Button
        className={'icon-btn' + (active ? ' active' : '')}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        <Icon size={size} />
      </Button>
    </Tip>
  )
}
export function AskButton() {
  const { open } = useApp()
  return (
    <Button
      className="btn primary"
      aria-label="Perguntar"
      title="Perguntar"
      onClick={() => open({ type: 'ask' })}
    >
      <MessageCircle size={15} />
      <span>Perguntar</span>
    </Button>
  )
}
export const kindIcons = {
  Metodologia: BookOpen,
  Governança: ShieldCheck,
  Rotina: CalendarClock,
}
export function Select<T extends string>({
  value,
  choices,
  label,
  update,
  small = false,
}: {
  value?: T
  choices: { value: T; name: string }[]
  label: string
  update: (v?: T) => void
  small?: boolean
}) {
  return (
    <DropdownMenu
      label={choices.find((c) => c.value === value)?.name || label}
      className={'btn subtle ' + (small ? 'sm ' : '') + (value ? 'selected' : '')}
    >
      {[{ name: label, value: undefined }, ...choices].map((c) => (
        <Menu.Item key={c.value || 'all'} onSelect={() => update(c.value)}>
          {c.name}
          {value === c.value && <Check size={14} />}
        </Menu.Item>
      ))}
    </DropdownMenu>
  )
}
export function Empty({ text = 'Nenhum resultado', children }: { text?: string; children?: ReactNode }) {
  return <EmptyState title={text} action={children} />
}
