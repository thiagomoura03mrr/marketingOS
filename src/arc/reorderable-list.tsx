// Arc Reorderable List · https://uiarc.dev/r/reorderable-list.json
// Stable IDs keep drags intact when the catalog rebuilds rows after each move.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, GripVertical } from 'lucide-react'
import {
  AnimatePresence,
  Reorder,
  motion,
  useDragControls,
  useMotionValue,
  type Variants,
} from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './reorderable-list.module.css'

export type ReorderableItem = { id: string; title: string; detail?: string }
type Direction = -1 | 1
type Move = (id: string, direction: Direction) => void

interface Props {
  items: ReorderableItem[]
  label: string
  onReorder: (ids: string[], moved?: ReorderableItem) => void
  onOpen?: (item: ReorderableItem) => void
  actions?: (item: ReorderableItem, index: number, move: Move) => ReactNode
}

const settle = { bounceStiffness: 520, bounceDamping: 40 }
const roll: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    y: `${0.5 * direction}em`,
    filter: `blur(${motionTokens.blur.subtle}px)`,
  }),
  center: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: (direction: number) => ({
    opacity: 0,
    y: `${-0.5 * direction}em`,
    filter: `blur(${motionTokens.blur.subtle}px)`,
    transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] },
  }),
}

export function ReorderableList({ items, label, onReorder, onOpen, actions }: Props) {
  const [moved, setMoved] = useState<string | null>(null)
  const handles = useRef(new Map<string, HTMLButtonElement>())
  const ids = items.map((item) => item.id)
  useEffect(() => {
    if (!moved) return
    const handle = handles.current.get(moved)
    if (handle && document.activeElement !== handle) handle.focus()
    const timer = window.setTimeout(() => setMoved(null), 260)
    return () => window.clearTimeout(timer)
  }, [moved, items])

  function move(id: string, direction: Direction) {
    const index = ids.indexOf(id)
    const next = index + direction
    if (index < 0 || next < 0 || next >= ids.length) return
    const copy = [...ids]
    copy[index] = ids[next]
    copy[next] = id
    setMoved(id)
    onReorder(copy, items[index])
  }

  return (
    <Reorder.Group
      as="ol"
      axis="y"
      values={ids}
      onReorder={(order, movedId) =>
        onReorder(
          order,
          items.find((item) => item.id === movedId),
        )
      }
      className={styles.list}
      aria-label={label}
    >
      {items.map((item, index) => (
        <Row
          key={item.id}
          item={item}
          index={index}
          count={items.length}
          onMove={move}
          onOpen={onOpen}
          lifted={moved === item.id}
          handleRef={(element) => {
            if (element) handles.current.set(item.id, element)
            else handles.current.delete(item.id)
          }}
        >
          {actions?.(item, index, move)}
        </Row>
      ))}
    </Reorder.Group>
  )
}

function Row({
  item,
  index,
  count,
  onMove,
  onOpen,
  lifted,
  handleRef,
  children,
}: {
  item: ReorderableItem
  index: number
  count: number
  onMove: Move
  onOpen: Props['onOpen']
  lifted: boolean
  handleRef: (element: HTMLButtonElement | null) => void
  children: ReactNode
}) {
  const controls = useDragControls()
  const reduced = useReducedMotion()
  const [dragging, setDragging] = useState(false)
  const [pressed, setPressed] = useState(false)
  useEffect(() => {
    if (!pressed) return
    const release = () => setPressed(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [pressed])
  const [previous, setPrevious] = useState(index)
  const [direction, setDirection] = useState(1)
  if (previous !== index) {
    setDirection(index > previous ? 1 : -1)
    setPrevious(index)
  }
  const raised = dragging || lifted || pressed
  const y = useMotionValue(0)
  const number = String(index + 1).padStart(2, '0')
  const copy = (
    <span className={styles.copy}>
      <strong>{item.title}</strong>
      {item.detail && <small>{item.detail}</small>}
    </span>
  )
  return (
    <Reorder.Item
      value={item.id}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragTransition={settle}
      data-lifted={raised || undefined}
      style={{ y }}
      animate={{ scale: raised && !reduced ? 1.02 : 1 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false)
        if (reduced) y.jump(0)
      }}
      transition={
        reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, scale: motionTokens.spring.snappy }
      }
      className={styles.row}
    >
      <button
        ref={handleRef}
        type="button"
        className={styles.handle}
        disabled={count < 2}
        aria-label={`Reordenar ${item.title}. Posição ${index + 1} de ${count}. Use as setas para cima e para baixo.`}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          setPressed(true)
          controls.start(event)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            onMove(item.id, event.key === 'ArrowUp' ? -1 : 1)
          }
        }}
      >
        <GripVertical size={16} aria-hidden="true" />
      </button>
      {onOpen ? (
        <button
          type="button"
          className={styles.open}
          aria-label={'Organizar ' + item.title}
          onClick={() => onOpen(item)}
        >
          {copy}
          <ChevronRight size={14} />
        </button>
      ) : (
        copy
      )}
      <span className={styles.position}>
        <span className={styles.srOnly}>{number}</span>
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.span
            key={reduced ? 'static' : index}
            aria-hidden="true"
            className={styles.digits}
            custom={direction}
            variants={roll}
            initial={reduced ? false : 'enter'}
            animate="center"
            exit={reduced ? undefined : 'exit'}
            transition={{
              duration: reduced ? 0 : motionTokens.duration.standard,
              ease: [...motionTokens.ease.enter],
            }}
          >
            {number}
          </motion.span>
        </AnimatePresence>
      </span>
      {children}
    </Reorder.Item>
  )
}
