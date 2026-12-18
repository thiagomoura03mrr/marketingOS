// Arc Chat Thread + Chat Composer · https://uiarc.dev/r/chat-thread.json
// Local question/answer pairs supply their own live citations. No remote delivery state or uploads.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { animate, AnimatePresence, motion, useMotionValue, type Transition } from 'motion/react'
import { Button } from './button'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './chat-thread.module.css'

const { spring, duration, ease, blur } = motionTokens
const enter = [...ease.enter] as [number, number, number, number]
const standard = [...ease.standard] as [number, number, number, number]
const STICK_DISTANCE = 48
const FAR_DISTANCE = 180
const physical = (visualDuration: number): Transition => {
  const root = (2 * Math.PI) / (visualDuration * 1.2)
  return { type: 'spring', stiffness: root * root, damping: 2 * root, mass: 1 }
}
const SETTLE = physical(spring.morph.visualDuration)
const GROW = physical(spring.smooth.visualDuration)
const ARRIVE = physical(spring.smooth.visualDuration)

function useAutoHeight(mirror: RefObject<HTMLElement | null>, maxHeight: number, reduced: boolean) {
  const height = useMotionValue<number | 'auto'>('auto')
  const measured = useRef(false)
  useLayoutEffect(() => {
    const node = mirror.current
    if (!node) return
    const fit = () => {
      const target = Math.min(maxHeight, node.offsetHeight)
      if (!measured.current || reduced) {
        height.jump(target)
        measured.current = true
        return
      }
      animate(height, target, GROW)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [height, maxHeight, mirror, reduced])
  return height
}

interface ChatComposerProps {
  inputRef: RefObject<HTMLTextAreaElement | null>
  text: string
  onChange: (text: string) => void
  onSend: (text: string) => void
  context?: string
  maxLength: number
  busy?: boolean
}

export function ChatComposer({
  inputRef,
  text,
  onChange,
  onSend,
  context,
  maxLength,
  busy,
}: ChatComposerProps) {
  const reduced = useReducedMotion()
  const mirrorRef = useRef<HTMLDivElement>(null)
  const height = useAutoHeight(mirrorRef, 6 * 22 + 18, reduced)
  const [sent, setSent] = useState(0)
  const ready = !!text.trim() && !busy

  function send() {
    if (!ready) return
    onSend(text.trim())
    setSent((count) => count + 1)
  }
  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      {context && <span className="text-xs muted">Contexto · {context}</span>}
      <div className={styles.box}>
        <motion.div className={styles.field} style={{ height }}>
          <div ref={mirrorRef} className={styles.mirror} aria-hidden="true">
            {text}
            {'\u200b'}
          </div>
          <textarea
            ref={inputRef}
            className={styles.textarea}
            aria-label="Sua pergunta"
            placeholder="Faça uma pergunta…"
            maxLength={maxLength}
            rows={1}
            value={text}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                send()
              }
            }}
          />
        </motion.div>
        <Button
          type="submit"
          aria-label="Enviar pergunta"
          className={'btn sm primary ' + styles.send}
          disabled={!ready}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={sent}
              className={styles.sendIcon}
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                reduced
                  ? undefined
                  : { opacity: 0, y: -18, transition: { duration: duration.fast, ease: standard } }
              }
              transition={reduced ? { duration: 0 } : spring.snappy}
            >
              <ArrowUp size={16} aria-hidden="true" />
            </motion.span>
          </AnimatePresence>
        </Button>
      </div>
    </form>
  )
}

interface ChatMessage {
  id: string
  mine: boolean
  content: ReactNode
  showFromStart?: boolean
}

export function ChatThread({ messages, label }: { messages: ChatMessage[]; label: string }) {
  const reduced = useReducedMotion()
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const y = useMotionValue(0)
  const stick = useRef(true)
  const [far, setFar] = useState(false)
  const showFromStart = messages.at(-1)?.showFromStart

  // New questions always bring their answer into view. Resizing keeps the reader's place.
  useLayoutEffect(() => {
    stick.current = true
    const scroller = scrollRef.current!
    scroller.scrollTop = scroller.scrollHeight
  }, [messages.length])
  // An interactive answer can replace a tiny progress message. Keep its title
  // and first controls visible on arrival, even on a phone with the keyboard up.
  useLayoutEffect(() => {
    if (!showFromStart || !stick.current) return
    const scroller = scrollRef.current!
    const item = contentRef.current!.querySelector('ol > li:last-child') as HTMLElement | null
    if (!item || item.offsetHeight + 32 <= scroller.clientHeight) return
    y.jump(0)
    stick.current = false
    scroller.scrollTop += item.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 10
    setFar(false)
  }, [messages.length, showFromStart, y])
  useLayoutEffect(() => {
    const scroller = scrollRef.current!
    const content = contentRef.current!
    let lastHeight = content.offsetHeight
    const observer = new ResizeObserver(() => {
      const delta = content.offsetHeight - lastHeight
      lastHeight = content.offsetHeight
      if (!stick.current) return
      scroller.scrollTop = scroller.scrollHeight
      if (delta > 0 && delta < scroller.clientHeight && !reduced) {
        y.jump(y.get() + delta)
        animate(y, 0, SETTLE)
      }
    })
    observer.observe(content)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [reduced, y])

  function onScroll() {
    const scroller = scrollRef.current!
    const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight
    stick.current = distance < STICK_DISTANCE
    const latest = showFromStart && contentRef.current?.querySelector<HTMLElement>('ol > li:last-child')
    // Keep controls and cells unobstructed while reading a tall visualization.
    setFar(distance > FAR_DISTANCE && (!latest || distance > latest.offsetHeight))
  }
  function scrollToBottom() {
    const scroller = scrollRef.current!
    stick.current = true
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }
  return (
    <div className={styles.viewport}>
      <div className={styles.scroller} ref={scrollRef} onScroll={onScroll} data-chat-scroller="">
        <div className={styles.track}>
          <motion.div ref={contentRef} className={styles.content} style={{ y }}>
            <ol
              className={styles.list}
              role="log"
              aria-label={label}
              aria-live="polite"
              aria-relevant="additions"
            >
              <AnimatePresence initial={false}>
                {messages.map(({ id, mine, content }) => (
                  <motion.li
                    key={id}
                    className={styles.row}
                    data-mine={mine || undefined}
                    initial={
                      reduced
                        ? false
                        : {
                            opacity: 0,
                            scale: 0.92,
                            y: 14,
                            x: mine ? 8 : -8,
                            filter: `blur(${blur.subtle}px)`,
                          }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0, x: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : {
                            ...ARRIVE,
                            opacity: { duration: duration.standard, ease: enter },
                            filter: { duration: duration.standard, ease: enter },
                          }
                    }
                    style={{ transformOrigin: mine ? '100% 100%' : '0 100%' }}
                  >
                    <div className={styles.bubble}>{content}</div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </motion.div>
        </div>
      </div>
      <AnimatePresence>
        {far && (
          <motion.button
            key="pill"
            type="button"
            className={styles.pill}
            onClick={scrollToBottom}
            initial={reduced ? false : { opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduced
                ? undefined
                : { opacity: 0, y: 12, scale: 0.94, transition: { duration: duration.exit, ease: standard } }
            }
            transition={reduced ? { duration: 0 } : { ...spring.morph, opacity: { duration: duration.fast } }}
          >
            <ArrowDown size={14} aria-hidden="true" />
            Última resposta
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
