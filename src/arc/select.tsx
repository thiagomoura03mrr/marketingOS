// Adapted from Arc UI · https://uiarc.dev/r/select.json
// The native control handles the picker, keyboard and option groups. Arc animates its visible value.
import { forwardRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './select.module.css'

type Option = { value: string; label: string; shortLabel?: string; disabled?: boolean }
type OptionGroup = { id: string; label: string; options: Option[] }

export interface SelectProps {
  label: string
  value: string
  onValueChange: (next: string) => void
  options: (Option | OptionGroup)[]
  placeholder?: string
  className?: string
  disabled?: boolean
  leading?: ReactNode
  inline?: boolean
  animateOnMount?: boolean
}
/** The shown value rolls in the direction of the list: a later option rises from below, an earlier one drops from above. */
const valueRoll: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    y: `${direction * 0.35}em`,
    filter: `blur(${motionTokens.blur.soft}px)`,
  }),
  center: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] },
  },
  exit: (direction: number) => ({
    opacity: 0,
    y: `${direction * -0.3}em`,
    filter: `blur(${motionTokens.blur.subtle}px)`,
    transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] },
  }),
}
/** Reduced motion keeps a short crossfade; the resting state matches valueRoll so server and client markup agree. */
const valueFade: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: motionTokens.duration.instant } },
  exit: { opacity: 0, transition: { duration: motionTokens.duration.instant } },
}

function option({ value, label, disabled }: Option) {
  return (
    <option key={value} value={value} disabled={disabled}>
      {label}
    </option>
  )
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    label,
    value,
    onValueChange,
    options,
    placeholder,
    className,
    disabled,
    leading,
    inline,
    animateOnMount = false,
  },
  ref,
) {
  const reduceMotion = useReducedMotion()
  const choices = options.flatMap((item) => ('options' in item ? item.options : [item]))
  const index = choices.findIndex((item) => item.value === value)
  const current = choices[index]
  const shown = current?.shortLabel ?? current?.label ?? placeholder
  const [previousIndex, setPreviousIndex] = useState(index)
  const [direction, setDirection] = useState(1)
  if (previousIndex !== index) {
    setPreviousIndex(index)
    setDirection(index > previousIndex ? 1 : -1)
  }

  return (
    <span
      className={[styles.trigger, inline ? styles.inline : 'field', className].filter(Boolean).join(' ')}
      data-disabled={disabled || undefined}
    >
      {leading}
      <span className={styles.valueText} aria-hidden="true">
        <AnimatePresence initial={animateOnMount && !reduceMotion} custom={direction}>
          <motion.span
            key={value}
            data-placeholder={!current || undefined}
            custom={direction}
            variants={reduceMotion ? valueFade : valueRoll}
            initial="enter"
            animate="center"
            exit="exit"
          >
            {shown}
          </motion.span>
        </AnimatePresence>
      </span>
      <ChevronDown className={styles.chevron} size={inline ? 13 : 14} aria-hidden="true" />
      <select
        ref={ref}
        aria-label={label}
        className={styles.control}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((item) =>
          'options' in item ? (
            <optgroup key={item.id} label={item.label}>
              {item.options.map(option)}
            </optgroup>
          ) : (
            option(item)
          ),
        )}
      </select>
    </span>
  )
})
