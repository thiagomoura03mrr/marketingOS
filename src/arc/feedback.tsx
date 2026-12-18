// Arc UI · adaptations of the feedback primitives for the local catalog.
// https://uiarc.dev/r/{badge,empty-state,toast}.json
import type { ReactNode } from 'react'
import { FileText, X } from 'lucide-react'
import { AnimatePresence, motion, useIsPresent, type HTMLMotionProps } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'

const { duration, ease, spring } = motionTokens
const enter = { duration: duration.standard, ease: [...ease.enter] as [number, number, number, number] }
const textOut = {
  opacity: 0,
  y: '-0.3em',
  transition: { duration: duration.fast, ease: [...ease.standard] as [number, number, number, number] },
}

function Swap(props: HTMLMotionProps<'span'>) {
  const present = useIsPresent()
  return <motion.span {...props} aria-hidden={present ? undefined : true} />
}

export function Badge({ children, className = 'badge' }: { children: string | number; className?: string }) {
  const reduced = useReducedMotion()
  return (
    <span className={className}>
      <AnimatePresence mode="popLayout" initial={false}>
        <Swap
          key={children}
          initial={reduced ? false : { opacity: 0, y: '0.3em' }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : textOut}
          transition={enter}
        >
          {children}
        </Swap>
      </AnimatePresence>
    </span>
  )
}
export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <section className="empty">
      <div aria-hidden>
        <FileText size={24} />
      </div>
      <h3>
        <AnimatePresence mode="popLayout" initial={false}>
          <Swap
            key={title}
            initial={reduced ? false : { opacity: 0, y: '0.3em' }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : textOut}
            transition={enter}
          >
            {title}
          </Swap>
        </AnimatePresence>
      </h3>
      {action}
    </section>
  )
}

// The store already owns the timeout and lifetime of a notification.
export function Toast({ title, onDismiss }: { title: string; onDismiss: () => void }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence>
      {title && (
        <motion.div
          key={title}
          className="toast"
          role="status"
          aria-live="polite"
          aria-atomic
          initial={reduced ? false : { opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ ...spring.morph, opacity: enter }}
          exit={{ opacity: 0, y: reduced ? 0 : 8, transition: { duration: duration.exit } }}
          drag={reduced ? false : 'x'}
          dragMomentum={false}
          dragSnapToOrigin
          onDragEnd={(_, info) => {
            if (Math.abs(info.offset.x) >= 80 || Math.abs(info.velocity.x) >= 480) onDismiss()
          }}
        >
          <span>{title}</span>
          <button className="icon-btn" type="button" aria-label="Fechar notificação" onClick={onDismiss}>
            <X size={15} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
