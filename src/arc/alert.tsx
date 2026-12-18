// Adapted from Arc UI · https://uiarc.dev/r/alert.json
import type { ReactNode } from 'react'
import { Info, TriangleAlert, CircleX } from 'lucide-react'
import { motion } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'

const icons = { neutral: Info, warning: TriangleAlert, danger: CircleX }
export function Alert({
  tone = 'neutral',
  children,
  className = '',
  role,
}: {
  tone?: keyof typeof icons
  children: ReactNode
  className?: string
  role?: 'alert' | 'status'
}) {
  const reduced = useReducedMotion()
  const Icon = icons[tone]
  return (
    <div
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={'alert ' + className}
      data-tone={tone}
    >
      <motion.span
        key={tone}
        aria-hidden
        initial={reduced ? false : { opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={motionTokens.spring.snappy}
      >
        <Icon size={16} />
      </motion.span>
      <div>{children}</div>
    </div>
  )
}
