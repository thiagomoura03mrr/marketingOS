/*! Bar chart · Arc UI · https://uiarc.dev/r/bar-chart.json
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
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  AnimatePresence,
  animate,
  cancelFrame,
  frame,
  motion,
  useInView,
  useMotionValue,
  usePresence,
  useTransform,
  type MotionValue,
  type Variants,
} from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './bar-chart.module.css'

// MarketingOS: show the original text of each value, including units and decimal places.
// One nonnegative measure per figure. Comparing accounts has no meaningful daily average.
export type BarChartDatum = { key: string; label: string; value: number; display: string }
export type BarChartProps = {
  data: BarChartDatum[]
  label: string
  onSelect?: (index: number) => void
}

const { spring, duration, ease, blur, stagger } = motionTokens
/** Motion drops inherited velocity on time-defined springs, so values that retarget mid-flight run the same springs written as stiffness and damping. */
const physical = (
  { visualDuration, bounce }: { visualDuration: number; bounce: number },
  restDelta = 0.01,
) => {
  const root = (2 * Math.PI) / (visualDuration * 1.2)
  return {
    type: 'spring' as const,
    stiffness: root * root,
    damping: 2 * (1 - bounce) * root,
    restDelta,
    restSpeed: restDelta * 2,
  }
}
const settle = physical(spring.smooth)
const grow = physical(spring.morph)
const glide = physical(spring.snappy)
/** The zoom runs in fractions of the plot, so it rests far below a pixel. */
const zoom = physical(spring.smooth, 0.00001)
const collapse = physical({ visualDuration: duration.standard, bounce: 0 })
const fadeFast = { duration: duration.instant, ease: [...ease.standard] } as const
/** Starts animations on the next frame, so the render that caused them never swallows a spring's first frames. Returns a cleanup. */
function soon(start: () => { stop: () => void }) {
  let controls: { stop: () => void } | null = null
  const run = () => {
    controls = start()
  }
  frame.update(run)
  return () => {
    cancelFrame(run)
    controls?.stop()
  }
}

/** Room above the top gridline, the share of each slot a bar fills, its widest size, and the radius of its data end. */
const TOP = 12,
  FILL = 0.58,
  MAX_BAR = 42,
  RADIUS = 4
const grouped = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 12 })
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** Clean gridlines: the smallest step of 1, 2, 3, or 5 that covers the data in four rows or fewer, so shared steps survive a range change. */
function scaleFor(max: number) {
  const safe = max || 1
  const magnitude = 10 ** Math.floor(Math.log10(safe / 4))
  for (const factor of [1, 2, 3, 5, 10]) {
    const step = factor * magnitude,
      rows = Math.ceil(safe / step)
    if (rows <= 4)
      return { top: rows * step, ticks: Array.from({ length: rows + 1 }, (_, row) => row * step) }
  }
  return { top: safe, ticks: [0, safe] }
}

/** A column that grows from a square baseline to a softly rounded data end. */
function barPath(x: number, w: number, h: number, base: number) {
  if (w <= 0 || h <= 0.01) return `M${x.toFixed(2)} ${base}H${(x + Math.max(w, 0)).toFixed(2)}Z`
  const r = Math.min(RADIUS, w / 2, h),
    top = base - h,
    f = (value: number) => value.toFixed(2)
  return `M${f(x)} ${base}V${f(top + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(top)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(top + r)}V${base}Z`
}

/** Slots count back from the latest bar, so the newest day stays pinned right while a longer range zooms out to the left. */
function usePlace(place: number, reduced: boolean) {
  const value = useMotionValue(place)
  useEffect(() => {
    if (value.get() === place) return
    if (reduced) {
      value.jump(place)
      return
    }
    return soon(() => animate(value, place, settle))
  }, [place, reduced, value])
  return value
}

type Frame = { width: MotionValue<number>; unit: MotionValue<number> }
const centerOf = ({ width, unit }: Frame, place: number) =>
  width.get() - (place + 0.5) * width.get() * unit.get()

function Bar({
  id,
  place,
  value,
  delay,
  shown,
  active,
  frame,
  scale,
  height,
  reduced,
}: {
  id: string
  place: number
  value: number
  delay: number
  shown: boolean
  active: boolean
  frame: Frame
  scale: MotionValue<number>
  height: number
  reduced: boolean
}) {
  const [isPresent, safeToRemove] = usePresence()
  const amount = useMotionValue(0)
  const slot = usePlace(place, reduced)
  const [firstDelay] = useState(delay)
  const grown = useRef(false)
  const remove = useRef(safeToRemove)
  useEffect(() => {
    remove.current = safeToRemove
  }, [safeToRemove])

  // A bar grows once it is seen, each a beat after its neighbour; later values settle without a delay.
  useEffect(() => {
    if (!isPresent) return
    if (reduced) {
      amount.jump(value)
      grown.current = true
      return
    }
    if (!shown) return
    const first = !grown.current
    grown.current = true
    return soon(() => animate(amount, value, first ? { ...grow, delay: firstDelay } : settle))
  }, [amount, firstDelay, isPresent, reduced, shown, value])

  // A leaving bar sinks into the baseline, faster than a bar grows, while the zoom carries it out of the plot.
  useEffect(() => {
    if (isPresent) return
    if (reduced) {
      remove.current?.()
      return
    }
    return soon(() => animate(amount, 0, { ...collapse, onComplete: () => remove.current?.() }))
  }, [amount, isPresent, reduced])

  const d = useTransform(() => {
    const w = frame.width.get() * frame.unit.get(),
      size = Math.min(w * FILL, MAX_BAR),
      center = centerOf(frame, slot.get())
    return barPath(center - size / 2, size, (amount.get() / scale.get()) * (height - TOP), height)
  })
  return <motion.path className={styles.bar} data-key={id} data-active={active || undefined} d={d} />
}

/** A value on the axis: its gridline and label ride the scale, so a taller range slides them down while new rows fade in above. */
function useRowY(value: number, scale: MotionValue<number>, height: number) {
  return useTransform(() => Math.round(height - (value / scale.get()) * (height - TOP)) + 0.5)
}

function Gridline({ value, scale, height }: { value: number; scale: MotionValue<number>; height: number }) {
  const y = useRowY(value, scale, height)
  if (value === 0) return null
  return (
    <motion.line
      className={styles.grid}
      x1={0}
      x2="100%"
      y1={y}
      y2={y}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: fadeFast }}
      transition={{ duration: duration.standard, ease: [...ease.standard] }}
    />
  )
}

function TickLabel({ value, scale, height }: { value: number; scale: MotionValue<number>; height: number }) {
  const y = useRowY(value, scale, height)
  return (
    <motion.span
      className={styles.tick}
      style={{ y }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: fadeFast }}
      transition={{ duration: duration.standard, ease: [...ease.standard] }}
    >
      <span className={styles.tickText}>{grouped.format(value)}</span>
    </motion.span>
  )
}

/** Changed text rises from a soft blur in the direction it moved, and leaves a little faster than it arrives. */
const rise: Variants = {
  hidden: (direction: number) => ({ opacity: 0, y: `${0.3 * direction}em`, filter: `blur(${blur.soft}px)` }),
  shown: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: duration.standard, ease: [...ease.enter] },
  },
  gone: (direction: number) => ({
    opacity: 0,
    y: `${-0.3 * direction}em`,
    filter: `blur(${blur.subtle}px)`,
    transition: { duration: duration.instant, ease: [...ease.standard] },
  }),
}
const fade: Variants = {
  hidden: { opacity: 0, y: 0, filter: 'blur(0px)' },
  shown: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: duration.fast } },
  gone: { opacity: 0, y: 0, filter: 'blur(0px)', transition: { duration: duration.instant } },
}

/** A number rolls digit by digit, keyed by place from the right, so unchanged digits hold still. Its width springs to fit, so the unit beside it glides instead of jumping. */
function Roll({ text, direction, reduced }: { text: string; direction: number; reduced: boolean }) {
  const sizer = useRef<HTMLSpanElement>(null)
  const width = useMotionValue<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const node = sizer.current
    if (!node || typeof ResizeObserver === 'undefined') return
    let measured: string | null = null
    // Only a new value springs; a late web font or a resize jumps straight to fit.
    const observer = new ResizeObserver(() => {
      const next = node.offsetWidth
      if (measured !== null && measured !== node.textContent && !reduced) animate(width, next, grow)
      else width.jump(next)
      measured = node.textContent
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [reduced, width])
  const chars = [...text]
  const variants = reduced ? fade : rise
  return (
    <motion.span className={styles.roll} style={{ width }}>
      <span ref={sizer} className={styles.sizer} aria-hidden="true">
        {text}
      </span>
      <span className={styles.digits}>
        <AnimatePresence mode="popLayout" initial={false} custom={direction} anchorX="right">
          {chars.map((char, index) => (
            <motion.span
              key={`p${chars.length - index}`}
              className={styles.digit}
              custom={direction}
              variants={variants}
              initial="hidden"
              animate="shown"
              exit="gone"
            >
              <AnimatePresence mode="popLayout" initial={false} custom={direction} anchorX="right">
                <motion.span
                  key={char}
                  className={styles.digit}
                  custom={direction}
                  variants={variants}
                  initial="hidden"
                  animate="shown"
                  exit="gone"
                >
                  {char}
                </motion.span>
              </AnimatePresence>
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </motion.span>
  )
}

function Readout({ item, reduced }: { item: BarChartDatum; reduced: boolean }) {
  const [trend, setTrend] = useState({ value: item.value, direction: 1 })
  if (!Object.is(item.value, trend.value))
    setTrend({ value: item.value, direction: item.value > trend.value ? 1 : -1 })
  return (
    <span className={styles.axisLabel}>
      <span className={styles.category}>{item.label}</span>
      <span className={styles.value} data-value={item.display}>
        <Roll text={item.display} direction={trend.direction} reduced={reduced} />
      </span>
    </span>
  )
}

export function BarChart({ data, label, onSelect }: BarChartProps) {
  const height = 144
  const hasData = data.length > 0
  const reduced = useReducedMotion()
  const figure = useRef<HTMLElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const inView = useInView(figure, { once: true, amount: 0.15 })
  const titleId = useId()
  const count = Math.max(data.length, 1),
    last = data.length - 1
  const peak = data.reduce((max, item) => Math.max(max, item.value), 0)
  const { top, ticks } = useMemo(() => scaleFor(peak), [peak])
  const signature = JSON.stringify(data.map((item) => [item.key, item.display]))

  // Bars that join an existing chart grow outward from the ones that stayed; the first reveal runs left to right.
  const [known, setKnown] = useState(() => ({
    signature,
    keys: new Set(data.map((item) => item.key)),
    fresh: new Map<string, number>(),
    changes: 0,
  }))
  const [active, setActive] = useState<number | null>(null)
  if (known.signature !== signature) {
    const incoming = data
      .map((item, index) => ({ key: item.key, place: last - index }))
      .filter((item) => !known.keys.has(item.key))
      .sort((a, b) => a.place - b.place)
    const step = Math.min(stagger.item, 0.32 / Math.max(1, incoming.length))
    setKnown({
      signature,
      keys: new Set(data.map((item) => item.key)),
      fresh: new Map(incoming.map((item, rank) => [item.key, rank * step])),
      changes: known.changes + 1,
    })
    setActive(null)
  }
  const revealStep = Math.min(stagger.item, 0.36 / count)
  const index = active === null || last < 0 ? null : Math.min(active, last)
  const scrubbing = index !== null && last >= 0
  const width = useMotionValue(0)
  const unitShare = useMotionValue(1 / count)
  const scale = useMotionValue(top)
  const cursor = useMotionValue(0)
  const frame = useMemo(() => ({ width, unit: unitShare }), [width, unitShare])

  useLayoutEffect(() => {
    const node = plot.current
    if (!node) return
    const read = () => width.set(node.clientWidth)
    read()
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [width, hasData])

  // Zoom and rescale together when the selected metric changes.
  useEffect(() => {
    if (reduced) {
      unitShare.jump(1 / count)
      scale.jump(top)
      return
    }
    return soon(() => {
      const controls = [animate(unitShare, 1 / count, zoom), animate(scale, top, settle)]
      return { stop: () => controls.forEach((control) => control.stop()) }
    })
  }, [count, reduced, scale, top, unitShare])
  // The cursor appears on the first scrubbed bar and glides between the ones after it.
  const wasScrubbing = useRef(false)
  useEffect(() => {
    if (index === null) {
      wasScrubbing.current = false
      return
    }
    const place = last - index
    if (reduced || !wasScrubbing.current) cursor.jump(place)
    wasScrubbing.current = true
    if (reduced) return
    const controls = animate(cursor, place, glide)
    return () => controls.stop()
  }, [cursor, index, last, reduced])

  const cursorX = useTransform(() => Math.round(centerOf(frame, cursor.get())) + 0.5)
  const pointAt = (clientX: number) => {
    const rect = plot.current?.getBoundingClientRect()
    if (!rect?.width) return last
    const place = Math.floor(((rect.right - clientX) / rect.width) * count)
    return clamp(last - place, 0, last)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && onSelect && last >= 0) {
      event.preventDefault()
      onSelect(index ?? last)
      return
    }
    if (event.key === 'Escape' && scrubbing) {
      event.preventDefault()
      setActive(null)
      return
    }
    const from = index ?? last + 1,
      page = Math.min(7, count)
    const next = (
      {
        ArrowLeft: from - 1,
        ArrowDown: from - 1,
        ArrowRight: index === null ? last : from + 1,
        ArrowUp: index === null ? last : from + 1,
        PageDown: from - page,
        PageUp: from + page,
        Home: 0,
        End: last,
      } as Record<string, number>
    )[event.key]
    if (next === undefined || last < 0) return
    event.preventDefault()
    const nextIndex = clamp(next, 0, last)
    setActive(nextIndex)
    const viewport = figure.current
    if (viewport && viewport.scrollWidth > viewport.clientWidth) {
      const step = (plot.current?.clientWidth ?? 0) / count
      viewport.scrollLeft = (nextIndex + 0.5) * step - viewport.clientWidth / 2
    }
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture?.(event.pointerId)
    setActive(pointAt(event.clientX))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || event.buttons) setActive(pointAt(event.clientX))
  }
  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') setActive(null)
  }

  const reading = data[index ?? last]
  const valueText = reading ? reading.label + ', ' + reading.display : 'Sem dados'
  const summary = data.map((item) => item.label + ', ' + item.display).join('. ')
  const shown = inView || reduced
  return (
    <figure ref={figure} className={styles.figure} aria-labelledby={titleId}>
      <figcaption id={titleId} className={styles.srOnly}>
        {label}
      </figcaption>
      {data.length ? (
        <div
          className={styles.chart}
          data-scrubbing={scrubbing || undefined}
          data-wide={count > 2 || undefined}
          style={{ minWidth: count * Math.max(74, ...data.map((item) => item.display.length * 9 + 6)) + 40 }}
        >
          <div ref={plot} className={styles.plot} style={{ height }}>
            <svg className={styles.svg} width="100%" height={height} role="img" aria-label={summary}>
              <AnimatePresence initial={false}>
                {ticks.map((value) => (
                  <Gridline key={value} value={value} scale={scale} height={height} />
                ))}
              </AnimatePresence>
              <motion.line
                className={styles.cursor}
                x1={cursorX}
                x2={cursorX}
                y1={TOP}
                y2={height}
                initial={false}
                animate={{ opacity: scrubbing ? 1 : 0 }}
                transition={reduced ? { duration: 0 } : fadeFast}
              />
              <AnimatePresence initial={false}>
                {data.map((item, at) => (
                  <Bar
                    key={item.key}
                    id={item.key}
                    place={last - at}
                    value={item.value}
                    delay={known.fresh.get(item.key) ?? at * revealStep}
                    shown={shown}
                    active={index === at}
                    frame={frame}
                    scale={scale}
                    height={height}
                    reduced={reduced}
                  />
                ))}
              </AnimatePresence>
              <line className={styles.baseline} x1={0} x2="100%" y1={height - 0.5} y2={height - 0.5} />
            </svg>
          </div>
          <div className={styles.gutter} aria-hidden="true">
            <AnimatePresence initial={false}>
              {ticks.map((value) => (
                <TickLabel key={value} value={value} scale={scale} height={height} />
              ))}
            </AnimatePresence>
          </div>
          <div
            className={styles.axis}
            style={{ gridTemplateColumns: 'repeat(' + count + ', minmax(0, 1fr))' }}
            aria-hidden="true"
          >
            {data.map((item) => (
              <Readout key={item.key} item={item} reduced={reduced} />
            ))}
          </div>
          {/* The scrubber lies over the plot: hover or drag across it, or focus it and use the arrow keys. Vertical swipes still scroll the page. */}
          <div
            className={styles.scrubber}
            role="slider"
            tabIndex={0}
            aria-label={label + ', explorar valores'}
            aria-description={
              onSelect
                ? 'Use as setas para comparar e Enter para consultar a fonte.'
                : 'Use as setas para comparar.'
            }
            data-linked={!!onSelect || undefined}
            onClick={
              onSelect ? (e) => onSelect(e.detail === 0 ? (index ?? last) : pointAt(e.clientX)) : undefined
            }
            aria-orientation="horizontal"
            aria-valuemin={1}
            aria-valuemax={Math.max(1, data.length)}
            aria-valuenow={(index ?? last) + 1}
            aria-valuetext={valueText}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={release}
            onPointerCancel={() => setActive(null)}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setActive(null)
            }}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible') && last >= 0)
                setActive((current) => current ?? last)
            }}
          />
        </div>
      ) : (
        <span>Sem dados para comparar.</span>
      )}
      <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {known.changes ? label + '. ' + summary : ''}
      </p>
    </figure>
  )
}

export default BarChart
