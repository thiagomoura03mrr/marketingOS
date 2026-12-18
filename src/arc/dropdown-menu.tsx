// Adapted from Arc UI · https://uiarc.dev/r/dropdown-menu.json
import useReducedMotion from './use-reduced-motion'
import { Button } from './button'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FocusEvent, ReactNode, Ref } from 'react'
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import styles from './dropdown-menu.module.css'

export interface DropdownMenuProps {
  label: string
  children: ReactNode
  icon?: ReactNode
  className?: string
  triggerRef?: Ref<HTMLButtonElement>
  triggerProps?: { title?: string; 'data-phase'?: string }
  menuClassName?: string
  align?: 'start' | 'end'
  showChevron?: boolean
}

type Highlight = { top: number; height: number; danger: boolean; glide: boolean }

/** A new trigger label rises in while the old one leaves, and the trigger width springs to the measured text instead of snapping. */
function TriggerLabel({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const measure = useRef<HTMLSpanElement>(null)
  const measured = useRef<string | null>(null)
  const [size, setSize] = useState<{ width: number | 'auto'; animate: boolean }>({
    width: 'auto',
    animate: false,
  })
  useLayoutEffect(() => {
    const node = measure.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const current = node.textContent
      // Only a text change morphs; the first measure and font swaps settle instantly.
      const animate = measured.current !== null && measured.current !== current
      measured.current = current
      setSize({ width: Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth), animate })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.span
      className={styles.label}
      initial={false}
      animate={{ width: size.width }}
      transition={size.animate && !reduced ? motionTokens.spring.morph : { duration: 0 }}
    >
      <span ref={measure} className={styles.labelMeasure} aria-hidden="true">
        {text}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          className={styles.labelText}
          initial={reduced ? false : { opacity: 0, y: '0.3em', filter: `blur(${motionTokens.blur.soft}px)` }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  y: '-0.3em',
                  filter: `blur(${motionTokens.blur.subtle}px)`,
                  transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
                }
          }
          transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  )
}

export function DropdownMenu({
  label,
  children,
  icon,
  align = 'start',
  className,
  triggerRef,
  triggerProps,
  menuClassName,
  showChevron = true,
}: DropdownMenuProps) {
  const reduced = useReducedMotion()
  const [highlight, setHighlight] = useState<Highlight | null>(null)
  const pointer = useRef(false)
  const clearTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(clearTimer.current), [])
  // Radix focuses the highlighted item (pointer or keyboard) and the content when the pointer leaves an item.
  function onMenuFocus(event: FocusEvent<HTMLDivElement>) {
    const item =
      event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="menuitem"]') : null
    window.clearTimeout(clearTimer.current)
    if (!item) {
      // A short grace period keeps the highlight gliding across separators and item gaps.
      clearTimer.current = window.setTimeout(() => setHighlight(null), pointer.current ? 70 : 0)
      return
    }
    const next = { top: item.offsetTop, height: item.offsetHeight, danger: item.dataset.tone === 'danger' }
    const glide = pointer.current
    setHighlight((current) => ({ ...next, glide: glide && current !== null }))
  }
  return (
    <DropdownPrimitive.Root
      modal={false}
      onOpenChange={(open) => {
        if (open) {
          window.clearTimeout(clearTimer.current)
          setHighlight(null)
        }
      }}
    >
      <DropdownPrimitive.Trigger asChild>
        <Button ref={triggerRef} className={className} aria-label={label} {...triggerProps}>
          {icon}
          <TriggerLabel text={label} />
          {showChevron && <ChevronDown className={styles.chevron} size={14} aria-hidden />}
        </Button>
      </DropdownPrimitive.Trigger>
      <DropdownPrimitive.Portal>
        <DropdownPrimitive.Content
          className={['dropdown', styles.menu, menuClassName].filter(Boolean).join(' ')}
          sideOffset={7}
          align={align}
          collisionPadding={12}
          loop
          onFocus={onMenuFocus}
          onPointerMoveCapture={() => {
            pointer.current = true
          }}
          onKeyDownCapture={() => {
            pointer.current = false
          }}
        >
          {/* One highlight glides between items for the pointer and jumps instantly for the keyboard. */}
          <motion.span
            className={styles.highlight}
            data-tone={highlight?.danger ? 'danger' : undefined}
            aria-hidden="true"
            initial={false}
            animate={highlight ? { y: highlight.top, height: highlight.height, opacity: 1 } : { opacity: 0 }}
            transition={{
              default: highlight?.glide && !reduced ? motionTokens.spring.morph : { duration: 0 },
              opacity: { duration: reduced ? 0 : motionTokens.duration.instant },
            }}
          />
          {children}
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  )
}

export default DropdownMenu
