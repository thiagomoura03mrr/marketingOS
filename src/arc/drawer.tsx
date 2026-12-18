// Arc UI Drawer • https://uiarc.dev/r/drawer.json
// Adapted to the two workspace edges and the history and resize actions.

import * as DialogPrimitive from '@radix-ui/react-dialog'
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode, RefObject } from 'react'
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react'
import type { PanInfo, Transition } from 'motion/react'
import { X } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import { SwapText } from './dialog'
import styles from './drawer.module.css'

/**
 * The last item a drawer showed. Pass the selected item (or null when nothing is open) and render the drawer's content
 * from the result, so the content stays on screen while the panel slides out instead of vanishing the moment it closes.
 */
export function useDrawerItem<T>(item: T | null | undefined): T | null | undefined {
  const [last, setLast] = useState(item)
  if (item != null && item !== last) setLast(item)
  return item ?? last
}

/** Mirrors the open state so the panel can stay mounted while it slides out, retarget mid-flight, and close itself after a drag. */
const DrawerContext = createContext<{
  open: boolean
  flung: boolean
  setOpen: (open: boolean) => void
  fling: () => void
  openedAt: RefObject<number>
} | null>(null)

export function Drawer({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen)
  // A drag that dismisses the panel hands its velocity to the exit spring; every other close uses the shorter tween.
  const [flung, setFlung] = useState(false)
  // When the drawer last opened, so a click that reopens it mid-close is not also read as a click outside the leaving panel.
  const openedAt = useRef(0)
  const open = openProp ?? uncontrolled
  const setOpen = useCallback(
    (next: boolean) => {
      setFlung(false)
      if (next) openedAt.current = performance.now()
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  const fling = useCallback(() => {
    setOpen(false)
    setFlung(true)
  }, [setOpen])
  const value = useMemo(() => ({ open, flung, setOpen, fling, openedAt }), [open, flung, setOpen, fling])
  return (
    <DrawerContext.Provider value={value}>
      <DialogPrimitive.Root {...props} open={open} onOpenChange={setOpen} />
    </DrawerContext.Provider>
  )
}

export const DrawerTrigger = DialogPrimitive.Trigger
export const DrawerClose = DialogPrimitive.Close

export interface DrawerContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  title: string
  description?: string
  children: ReactNode
  side?: 'left' | 'right'
  leading?: ReactNode
  actions?: ReactNode
  closeLabel?: string
  overlayClassName?: string
  /** An explicit dismissal can close the entire history stack. */
  onCloseButton?: () => void
}

/* A click or Escape returns the panel quickly; a flick keeps its velocity in a spring of the same length. The shadow fades over the last stretch so it leaves with the panel instead of popping away at unmount. */
const shadowOut: Transition = {
  duration: motionTokens.duration.standard,
  times: [0, 0.65, 1],
  ease: 'linear',
}
const leave: Transition = {
  default: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.standard] },
  opacity: shadowOut,
}
const flingOut: Transition = {
  default: { ...motionTokens.spring.smooth, visualDuration: motionTokens.duration.standard },
  opacity: shadowOut,
}

export function DrawerContent({
  title,
  description,
  children,
  side = 'right',
  leading,
  actions,
  onCloseButton,
  overlayClassName,
  closeLabel = side === 'left' ? 'Fechar navegação' : 'Fechar painel',
  className,
  onInteractOutside,
  ...props
}: DrawerContentProps) {
  const drawer = useContext(DrawerContext)!
  const reduced = useReducedMotion()
  const fade = { duration: 0 }
  const panelRef = useRef<HTMLDivElement>(null)
  const offset = useMotionValue<number | string>(0)
  const pan = useRef<number | null>(null)
  const sign = side === 'right' ? 1 : -1
  const offscreen = { x: `${sign * 100}%` }
  const classes = [styles.content, className].filter(Boolean).join(' ')
  const draggable = !reduced

  const panelSize = () => panelRef.current?.offsetWidth ?? 480

  // The header is the grab handle. It follows the pointer toward the edge and rubber-bands the other way.
  function panStart(event: PointerEvent) {
    const target = event.target instanceof Element ? event.target : null
    if (!draggable || target?.closest("button, a, input, select, textarea, [role='button']")) return
    // The entrance animates in percent of the panel, so a grab mid-flight converts it to pixels.
    const value = offset.get()
    pan.current = typeof value === 'number' ? value : (parseFloat(value) / 100) * panelSize()
    offset.stop()
  }
  function panMove(_: PointerEvent, info: PanInfo) {
    if (pan.current === null) return
    const toward = (pan.current + info.offset.x) * sign
    offset.set(sign * (toward >= 0 ? toward : -Math.sqrt(-toward)))
  }
  // Past a third of the panel, or on a quick flick toward the edge, the drawer closes and keeps its velocity; otherwise it springs back.
  function panEnd(_: PointerEvent, info: PanInfo) {
    if (pan.current === null) return
    pan.current = null
    const toward = Number(offset.get()) * sign
    if (toward > panelSize() / 3 || (toward > 0 && info.velocity.x * sign > 500)) drawer.fling()
    else animate(offset, 0, motionTokens.spring.snappy)
  }

  const close = (
    <button type="button" className={styles.close} aria-label={closeLabel} onClick={onCloseButton}>
      <X size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
  const inner = (
    <>
      <motion.div
        className={[styles.header, draggable && styles.handle].filter(Boolean).join(' ')}
        onPanStart={panStart}
        onPan={panMove}
        onPanEnd={panEnd}
      >
        {leading}
        <div className={styles.copy}>
          <DialogPrimitive.Title className={styles.title}>
            <SwapText text={title} />
          </DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description className={styles.description}>
              <SwapText text={description} />
            </DialogPrimitive.Description>
          )}
        </div>
        {actions}
        {onCloseButton ? close : <DialogPrimitive.Close asChild>{close}</DialogPrimitive.Close>}
      </motion.div>
      <div className={styles.body}>{children}</div>
    </>
  )

  // The panel springs fully opaque from its own edge and returns to it faster than it arrived, from wherever it is.
  return (
    <AnimatePresence custom={drawer.flung}>
      {drawer.open && (
        <DialogPrimitive.Portal key="drawer" forceMount>
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              className={[styles.overlay, overlayClassName].filter(Boolean).join(' ')}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: reduced
                  ? fade
                  : { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
              }}
              transition={
                reduced
                  ? fade
                  : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
              }
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content
            {...(!description && { 'aria-describedby': undefined })}
            {...props}
            asChild
            forceMount
            // Radix reads a click outside on click, so the press that reopens a closing drawer would dismiss it again.
            onInteractOutside={(event) => {
              onInteractOutside?.(event)
              if (event.detail.originalEvent.timeStamp < drawer.openedAt.current) event.preventDefault()
            }}
          >
            <motion.div
              ref={panelRef}
              className={classes}
              data-side={side}
              style={{ x: offset }}
              variants={{
                exit: (flung: boolean) =>
                  reduced
                    ? { opacity: 0, transition: fade }
                    : { ...offscreen, opacity: [1, 1, 0], transition: flung ? flingOut : leave },
              }}
              initial={reduced ? { opacity: 0 } : { ...offscreen, opacity: 1 }}
              animate={reduced ? { opacity: 1 } : { x: 0, opacity: 1 }}
              exit="exit"
              transition={reduced ? fade : motionTokens.spring.smooth}
            >
              {inner}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  )
}

export default Drawer
