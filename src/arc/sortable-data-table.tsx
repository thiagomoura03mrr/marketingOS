/*! Sortable data table · Arc UI · https://uiarc.dev/r/sortable-data-table.json
 * @license MIT License
 *
 * Copyright (c) 2026 Elia Kuratli
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import { ArrowUp } from 'lucide-react'
import { animate, motion, useMotionValue, type Transition } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './sortable-data-table.module.css'

export type SortDirection = 'asc' | 'desc'
export type SortState = { key: string; direction: SortDirection }

type Row = { id: string; label: string; cells: string[] }
type Column = { key: string; label: string }
export type SortableDataTableProps = {
  columns: string[]
  rows: Row[]
  caption: string
  rowHeader?: string
  onRow?: (id: string) => void
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const isEmpty = (value: string) => !value || /^(?:[❓?]+|—|a definir|sem dados)$/iu.test(value.trim())

// Retain localized source strings in the cells. Compare decimal numbers within each unit.
function comparable(row: Row, key: string) {
  if (key === 'label') return row.label
  return row.cells[Number(key)] ?? ''
}
function compare(a: string, b: string) {
  const scalar = /^(R\$\s*)?(-?\d{1,3}(?:\.\d{3})+|-?\d+)(,\d+)?\s*(%|x)?$/i
  const left = a.trim().match(scalar),
    right = b.trim().match(scalar)
  if (!left || !right) return left ? -1 : right ? 1 : collator.compare(a, b)
  const unit = (match: RegExpMatchArray) => (match[1] ? 'BRL' : (match[4] ?? ''))
  const value = (match: RegExpMatchArray) =>
    Number(match[2].replace(/\./g, '') + (match[3] ?? '').replace(',', '.'))
  return collator.compare(unit(left), unit(right)) || value(left) - value(right)
}

const blur = (px: number) => `blur(${px}px)`
const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
const instant: Transition = { duration: motionTokens.duration.instant }
/** The arrow fades in where a column becomes sorted and flips on a spring when the direction changes. */
function SortGlyph({
  active,
  descending,
  reduced,
}: {
  active: boolean
  descending: boolean
  reduced: boolean
}) {
  const rotate = useMotionValue(descending ? 180 : 0)
  const seen = useRef({ active, hiddenAt: -Infinity })
  useLayoutEffect(() => {
    const state = seen.current
    if (active) {
      // Turn only while the arrow is visible; a freshly shown arrow starts pointing the right way.
      const visible = state.active || performance.now() - state.hiddenAt < 160
      if (visible && !reduced) animate(rotate, descending ? 180 : 0, motionTokens.spring.snappy)
      else rotate.jump(descending ? 180 : 0)
    } else if (state.active) state.hiddenAt = performance.now()
    state.active = active
  }, [active, descending, reduced, rotate])
  const transition: Transition = reduced
    ? instant
    : active
      ? { opacity: enter, filter: enter, scale: motionTokens.spring.snappy }
      : { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] }
  return (
    <span className={styles.sortIcon} aria-hidden="true">
      <ArrowUp className={styles.sortHint} size={16} strokeWidth={1.75} />
      <motion.span
        className={styles.sortArrow}
        style={{ rotate }}
        initial={false}
        animate={
          active
            ? { opacity: 1, scale: 1, filter: blur(0) }
            : { opacity: 0, scale: 0.6, filter: blur(motionTokens.blur.subtle) }
        }
        transition={transition}
      >
        <ArrowUp size={16} strokeWidth={1.75} />
      </motion.span>
    </span>
  )
}

export function SortableDataTable({
  rows,
  columns: headers,
  caption,
  onRow,
  rowHeader = 'Item',
}: SortableDataTableProps) {
  const columns = [
    { key: 'label', label: rowHeader || 'Item' },
    ...headers.map((label, i) => ({ key: String(i), label })),
  ]
  const reduced = useReducedMotion()
  const tableRef = useRef<HTMLTableElement>(null)
  const [sort, setSort] = useState<SortState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const sortedRows = useMemo(() => {
    if (!sort) return rows
    return rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const left = comparable(a.row, sort.key)
        const right = comparable(b.row, sort.key)
        // Empty values stay at the bottom in both directions.
        if (isEmpty(left) || isEmpty(right))
          return isEmpty(left) === isEmpty(right) ? a.index - b.index : isEmpty(left) ? 1 : -1
        const result = sort.key === 'label' ? collator.compare(left, right) : compare(left, right)
        return (sort.direction === 'asc' ? result : -result) || a.index - b.index
      })
      .map((entry) => entry.row)
  }, [rows, sort])

  const order = sortedRows.map((row) => row.id).join('\u0000')
  // Measure the natural column widths once, then hold them with a fixed layout so nothing reflows while rows move.
  const signature = columns.map((column) => column.label).join('\u0000')
  const [locked, setLocked] = useState<{ signature: string; widths: Record<string, number> } | null>(null)
  const widths = locked?.signature === signature ? locked.widths : null
  useLayoutEffect(() => {
    const table = tableRef.current
    if (!table || widths) return
    const measure = () => {
      const total = table.getBoundingClientRect().width
      if (!total || getComputedStyle(table).display !== 'table') return false
      const next: Record<string, number> = {}
      table.querySelectorAll<HTMLElement>('thead th[data-key]').forEach((cell) => {
        next[cell.dataset.key ?? ''] = (cell.getBoundingClientRect().width / total) * 100
      })
      setLocked({ signature, widths: next })
      return true
    }
    if (measure()) return
    const observer = new ResizeObserver(() => {
      if (measure()) observer.disconnect()
    })
    observer.observe(table)
    return () => observer.disconnect()
  }, [signature, widths])

  // A still tint under the sorted column fills the gaps that open while rows pass each other.
  const [band, setBand] = useState<{ left: number; width: number } | null>(null)
  const seenSort = useRef(false)
  useLayoutEffect(() => {
    const table = tableRef.current
    const key = sort?.key
    const update = () => {
      const cell = key ? table?.querySelector<HTMLElement>(`thead th[data-key="${CSS.escape(key)}"]`) : null
      setBand((current) =>
        !cell
          ? null
          : current?.left === cell.offsetLeft && current.width === cell.offsetWidth
            ? current
            : { left: cell.offsetLeft, width: cell.offsetWidth },
      )
    }
    update()
    if (!table || !key) return
    // On a phone the header is a scrolling strip of sort controls; keep the active one in view.
    const cell = table.querySelector<HTMLElement>(`thead th[data-key="${CSS.escape(key)}"]`)
    const strip = cell?.parentElement
    if (
      cell &&
      strip &&
      strip.scrollWidth > strip.clientWidth &&
      getComputedStyle(table).display !== 'table'
    ) {
      const bounds = strip.getBoundingClientRect(),
        target = cell.getBoundingClientRect(),
        inset = 8
      const start = bounds.left + inset
      const shift =
        target.right > bounds.right - inset
          ? target.right - bounds.right + inset
          : target.left < start
            ? target.left - start
            : 0
      if (shift)
        strip.scrollTo({
          left: strip.scrollLeft + shift,
          behavior: reduced || !seenSort.current ? 'auto' : 'smooth',
        })
    }
    seenSort.current = true
    const observer = new ResizeObserver(update)
    observer.observe(table)
    return () => observer.disconnect()
  }, [reduced, sort?.key, widths])

  function sortBy(column: Column) {
    const next: SortState = {
      key: column.key,
      direction: sort?.key === column.key && sort.direction === 'asc' ? 'desc' : 'asc',
    }
    setSort(next)
    setAnnouncement(
      'Ordenado por ' +
        column.label +
        ' em ordem ' +
        (next.direction === 'asc' ? 'crescente' : 'decrescente') +
        '.',
    )
  }

  // A row opens its cited passage. Keep native text selection and keyboard activation.
  function onRowClick(event: ReactMouseEvent<HTMLTableRowElement>, key: string) {
    if (!onRow || (event.target as HTMLElement).closest('button') || window.getSelection()?.toString()) return
    onRow(key)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    const nav = target.dataset.nav
    if (!nav) return
    const list = (name: string) => [
      ...event.currentTarget.querySelectorAll<HTMLElement>(`[data-nav="${name}"]`),
    ]
    const items = list(nav)
    const index = items.indexOf(target)
    const steps: Record<string, [HTMLElement[], number]> =
      nav === 'head'
        ? {
            ArrowRight: [items, index + 1],
            ArrowLeft: [items, index - 1],
            Home: [items, 0],
            End: [items, items.length - 1],
            ArrowDown: [list('row'), 0],
          }
        : {
            ArrowDown: [items, index + 1],
            ArrowUp: index === 0 ? [list('head'), 0] : [items, index - 1],
            Home: [items, 0],
            End: [items, items.length - 1],
          }
    const step = steps[event.key]
    const next = step?.[0][step[1]]
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  return (
    <div className={styles.wrapper} onKeyDown={onKeyDown}>
      <div className={styles.scroller}>
        {band ? (
          <span className={styles.band} style={{ left: band.left, width: band.width }} aria-hidden="true" />
        ) : null}
        <table
          ref={tableRef}
          role="table"
          className={styles.table}
          data-fixed={widths ? '' : undefined}
          data-linked={!!onRow || undefined}
        >
          <caption>{caption}</caption>
          <colgroup>
            {columns.map((column, index) => (
              <col
                key={column.key}
                style={{ width: widths && index > 0 ? String(widths[column.key]) + '%' : undefined }}
              />
            ))}
          </colgroup>
          <thead role="rowgroup">
            <tr role="row">
              {columns.map((column, index) => {
                const active = sort?.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    role="columnheader"
                    data-key={column.key}
                    data-primary={index === 0 || undefined}
                    data-sorted={active || undefined}
                    data-numeric={index > 0 || undefined}
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <button
                      className={styles.sortButton}
                      type="button"
                      data-nav="head"
                      onClick={() => sortBy(column)}
                      aria-label={'Ordenar por ' + column.label}
                    >
                      <span className={styles.sortInner}>
                        <span>{column.label}</span>
                        <SortGlyph
                          active={active}
                          descending={active && sort.direction === 'desc'}
                          reduced={reduced}
                        />
                      </span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {sortedRows.length ? (
              sortedRows.map((row) => (
                <motion.tr
                  key={row.id}
                  role="row"
                  layout={reduced ? false : 'position'}
                  layoutDependency={order}
                  transition={motionTokens.spring.smooth}
                  onClick={(event) => onRowClick(event, row.id)}
                >
                  <th
                    scope="row"
                    role="rowheader"
                    data-primary=""
                    data-sorted={sort?.key === 'label' || undefined}
                  >
                    {onRow ? (
                      <button
                        type="button"
                        data-nav="row"
                        className={styles.link}
                        onClick={() => onRow(row.id)}
                        aria-label={'Ver fonte de ' + row.label}
                      >
                        {row.label}
                      </button>
                    ) : (
                      row.label
                    )}
                  </th>
                  {headers.map((name, i) => (
                    <td
                      key={i}
                      role="cell"
                      data-sorted={sort?.key === String(i) || undefined}
                      data-numeric=""
                    >
                      <span aria-hidden="true" className={styles.detail}>
                        {name}
                      </span>
                      <span>{row.cells[i] || '—'}</span>
                    </td>
                  ))}
                </motion.tr>
              ))
            ) : (
              <tr role="row">
                <td role="cell" className={styles.empty} colSpan={columns.length}>
                  Sem dados para exibir.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className={styles.srOnly} role="status">
        {announcement}
      </p>
    </div>
  )
}
export default SortableDataTable
