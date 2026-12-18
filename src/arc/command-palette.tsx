// Arc UI Command Palette • https://uiarc.dev/r/command-palette.json
// Keep the catalog's accent-insensitive full-text search, filters and ID ranking.
// The palette controls focus, selection, row motion and the shared active highlight.
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { AnimatePresence, animate, motion, useMotionValue, type Transition } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import { SearchField } from './search-field'
import { Kbd } from './kbd'
import styles from './command-palette.module.css'

const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
const leave: Transition = { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] }
const instant = { duration: 0 }

/** Only the matched letters receive emphasis, including matches without diacritics. */
function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return text
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const label = normalize(text)
  const marked = new Array<boolean>(text.length).fill(false)
  for (const word of normalize(query).trim().split(/\s+/)) {
    const start = label.indexOf(word)
    if (start !== -1) marked.fill(true, start, start + word.length)
  }
  const parts: ReactNode[] = []
  for (let i = 0; i < text.length; ) {
    let end = i + 1
    while (end < text.length && marked[end] === marked[i]) end++
    parts.push(
      marked[i] ? (
        <mark key={i} className={styles.match}>
          {text.slice(i, end)}
        </mark>
      ) : (
        text.slice(i, end)
      ),
    )
    i = end
  }
  return parts
}

interface CommandPaletteProps<T> {
  items: T[]
  label: string
  placeholder: string
  query: string
  onQueryChange: (query: string) => void
  onSelect: (item: T) => void
  onClose: () => void
  active: number
  onActiveChange: (index: number) => void
  filters: ReactNode
  empty: ReactNode
  renderItem: (item: T, title: ReactNode) => ReactNode
}

export function CommandPalette<T extends { id: string; title: string; kind: string }>({
  items,
  label,
  placeholder,
  query,
  onQueryChange,
  onSelect,
  onClose,
  active,
  onActiveChange,
  filters,
  empty,
  renderItem,
}: CommandPaletteProps<T>) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const lastPointer = useRef({ x: -1, y: -1 })
  const keyboardMove = useRef(true)
  const highlightShown = useRef(false)
  const highlightY = useMotionValue(0)
  const highlightHeight = useMotionValue(0)
  const highlightOpacity = useMotionValue(0)
  const [listHeight, setListHeight] = useState<number | 'auto'>('auto')
  const reduced = useReducedMotion()
  const selected = items[Math.min(active, items.length - 1)]
  const activeId = selected && `${inputId}-${selected.id}`

  useEffect(() => {
    const focusShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    document.addEventListener('keydown', focusShortcut)
    return () => document.removeEventListener('keydown', focusShortcut)
  }, [])

  // The results frame springs to its new measured height as filters change.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const observer = new ResizeObserver(([entry]) => {
      setListHeight(Math.round(entry?.borderBoxSize?.[0]?.blockSize ?? list.offsetHeight))
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [])

  // Pointer moves glide, keyboard moves land immediately. Ignore layout transforms.
  useLayoutEffect(() => {
    const row = activeId && document.getElementById(activeId)
    if (!row) {
      highlightShown.current = false
      animate(highlightOpacity, 0, reduced ? instant : leave)
      return
    }
    const position = () => {
      const move =
        !highlightShown.current || reduced || keyboardMove.current ? instant : motionTokens.spring.snappy
      let top = 0
      for (
        let node: HTMLElement | null = row;
        node && node !== listRef.current;
        node = node.offsetParent as HTMLElement | null
      )
        top += node.offsetTop + (node === row ? 0 : node.clientTop)
      animate(highlightY, top, move)
      animate(highlightHeight, row.offsetHeight, move)
      animate(highlightOpacity, 1, reduced ? instant : leave)
      highlightShown.current = true
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(row)
    return () => observer.disconnect()
  }, [activeId, items, reduced, highlightY, highlightHeight, highlightOpacity])

  useEffect(() => {
    if (activeId && keyboardMove.current)
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!selected || event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      onSelect(selected)
      return
    }
    const keys: Record<string, number> = {
      ArrowDown: (active + 1) % items.length,
      ArrowUp: (active + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }
    if (Object.hasOwn(keys, event.key)) {
      event.preventDefault()
      keyboardMove.current = true
      onActiveChange(keys[event.key])
    }
    // The surrounding Dialog closes with Esc, even while text is present.
  }

  return (
    <>
      <div className={styles.searchRow}>
        <SearchField
          ref={inputRef}
          id={inputId}
          label={label}
          className={styles.search}
          placeholder={placeholder}
          aria-controls={`${inputId}-results`}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          value={query}
          onValueChange={(value) => {
            keyboardMove.current = true
            onQueryChange(value)
            onActiveChange(0)
          }}
          onKeyDown={handleKeyDown}
        />
        <button type="button" className={styles.closeButton} aria-label="Fechar busca" onClick={onClose}>
          <Kbd>Esc</Kbd>
        </button>
      </div>
      <div className={styles.toolbar}>
        {filters}
        <span role="status">
          {items.length} {items.length === 1 ? 'resultado' : 'resultados'}
        </span>
      </div>
      <motion.div
        className={styles.resultsFrame}
        initial={false}
        animate={{ height: listHeight }}
        transition={reduced ? instant : motionTokens.spring.smooth}
      >
        <motion.div ref={listRef} layoutScroll className={`find-results ${styles.results}`}>
          <motion.span
            className={styles.highlight}
            style={{ y: highlightY, height: highlightHeight, opacity: highlightOpacity }}
            aria-hidden
          />
          <div
            id={`${inputId}-results`}
            role="listbox"
            aria-label="Resultados da busca"
            className="document-rows compact-rows"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {items.map((item, index) => (
                <motion.button
                  type="button"
                  key={item.id}
                  id={`${inputId}-${item.id}`}
                  data-kind={item.kind}
                  role="option"
                  aria-selected={item === selected}
                  tabIndex={-1}
                  className={`document-row data-row ${styles.result}`}
                  onClick={() => onSelect(item)}
                  onPointerMove={(event) => {
                    if (event.clientX === lastPointer.current.x && event.clientY === lastPointer.current.y)
                      return
                    lastPointer.current = { x: event.clientX, y: event.clientY }
                    keyboardMove.current = false
                    if (index !== active) onActiveChange(index)
                  }}
                  layout={reduced ? false : 'position'}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, pointerEvents: 'none', transition: reduced ? instant : leave }}
                  transition={reduced ? instant : { default: enter, layout: motionTokens.spring.smooth }}
                >
                  {renderItem(item, <Highlighted text={item.title} query={query} />)}
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
          {!items.length && empty}
        </motion.div>
      </motion.div>
      <div className={styles.footer}>
        <span>
          <Kbd>↑ ↓</Kbd> Navegar
        </span>
        <span>
          <Kbd>↵</Kbd> Abrir
        </span>
        <span>
          <Kbd>Esc</Kbd> Fechar
        </span>
      </div>
    </>
  )
}
