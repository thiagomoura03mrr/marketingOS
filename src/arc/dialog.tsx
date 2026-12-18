// Arc UI Dialog • https://uiarc.dev/r/dialog.json
// The command palette supplies its own visible header and close action.
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { X } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './dialog.module.css'

const OpenContext = createContext(false)

export function Dialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  return (
    <OpenContext.Provider value={open}>
      <DialogPrimitive.Root {...props} open={open} onOpenChange={setOpen} />
    </OpenContext.Provider>
  )
}

export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

interface DialogContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  title: string
  description?: string
  children: ReactNode
  palette?: boolean
}

const instant: Transition = { duration: 0 }
const leave: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] }
const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }

/** Shared title transition for Arc drawers and dialogs. */
export function SwapText({ text }: { text: string }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={text}
        className={styles.swap}
        initial={reduced ? false : { opacity: 0, y: '0.3em', filter: `blur(${motionTokens.blur.soft}px)` }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={
          reduced
            ? { opacity: 0, transition: instant }
            : {
                opacity: 0,
                y: '-0.3em',
                filter: `blur(${motionTokens.blur.subtle}px)`,
                transition: leave,
              }
        }
        transition={reduced ? instant : enter}
      >
        {text}
      </motion.span>
    </AnimatePresence>
  )
}

export function DialogContent({
  title,
  description,
  children,
  className,
  palette,
  onPointerDownOutside,
  ...props
}: DialogContentProps) {
  const open = useContext(OpenContext)
  const reduced = useReducedMotion()
  const change = useRef({ open, at: 0 })
  useLayoutEffect(() => {
    change.current = { open, at: performance.now() }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Portal key="dialog" forceMount>
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              className={styles.overlay}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: reduced ? instant : leave }}
              transition={reduced ? instant : enter}
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content
            {...(!description && { 'aria-describedby': undefined })}
            {...props}
            onPointerDownOutside={(event) => {
              onPointerDownOutside?.(event)
              // Ignore an outside press that started before the dialog reopened.
              if (!change.current.open || event.detail.originalEvent.timeStamp < change.current.at)
                event.preventDefault()
            }}
            asChild
            forceMount
          >
            <motion.div
              className={[styles.content, palette && styles.palette, className].filter(Boolean).join(' ')}
              initial={reduced ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reduced
                  ? { opacity: 0, transition: instant }
                  : { opacity: 0, y: 4, scale: 0.98, transition: leave }
              }
              transition={
                reduced
                  ? instant
                  : {
                      default: motionTokens.spring.smooth,
                      opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] },
                    }
              }
            >
              {palette ? (
                <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
              ) : (
                <div className={styles.header}>
                  <div>
                    <DialogPrimitive.Title>
                      <SwapText text={title} />
                    </DialogPrimitive.Title>
                    {description && (
                      <DialogPrimitive.Description className={styles.description}>
                        <SwapText text={description} />
                      </DialogPrimitive.Description>
                    )}
                  </div>
                  <DialogPrimitive.Close className={styles.close} aria-label="Fechar diálogo">
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </DialogPrimitive.Close>
                </div>
              )}
              {palette ? children : <div className={styles.body}>{children}</div>}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  )
}
