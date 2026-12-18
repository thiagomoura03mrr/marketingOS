// Adapted from Arc UI · https://uiarc.dev/r/search-field.json
import {
  forwardRef,
  useId,
  useImperativeHandle,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Search, X } from 'lucide-react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './search-field.module.css'

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: string
  value: string
  onValueChange: (value: string) => void
  shortcut?: ReactNode
  clearLabel?: string
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { label, value, onValueChange, id, className, shortcut, clearLabel = 'Limpar busca', ...props },
  ref,
) {
  const generated = useId()
  const controlId = id ?? generated
  const reduced = useReducedMotion()
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inputRef.current!, [])

  // The clear button unmounts after use. Return focus to the field.
  function clear() {
    onValueChange('')
    inputRef.current?.focus()
  }
  const hidden = reduced
    ? { opacity: 0 }
    : {
        opacity: 0,
        scale: 0.8,
        filter: `blur(${motionTokens.blur.subtle}px)`,
      }
  const instant = { duration: reduced ? 0 : motionTokens.duration.instant, ease: motionTokens.ease.standard }

  return (
    <div
      className={['field', styles.shell, className].filter(Boolean).join(' ')}
      data-filled={value ? 'true' : undefined}
    >
      <label htmlFor={controlId}>
        <span className="sr-only">{label}</span>
        <Search size={15} aria-hidden />
      </label>
      <input
        {...props}
        ref={inputRef}
        id={controlId}
        type="text"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
      <span className={styles.clearSlot}>
        {shortcut && (
          <span className={styles.shortcut} aria-hidden>
            {shortcut}
          </span>
        )}
        <AnimatePresence initial={false}>
          {value && !props.readOnly && (
            <motion.button
              key="clear"
              type="button"
              className="icon-btn"
              disabled={props.disabled}
              aria-label={clearLabel}
              onClick={clear}
              initial={hidden}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ ...hidden, transition: instant }}
              whileTap={reduced ? undefined : { scale: 0.96, transition: instant }}
              transition={
                reduced
                  ? { duration: 0 }
                  : {
                      ...motionTokens.spring.snappy,
                      opacity: { duration: motionTokens.duration.fast },
                      filter: { duration: motionTokens.duration.fast },
                    }
              }
            >
              <X size={15} aria-hidden />
            </motion.button>
          )}
        </AnimatePresence>
      </span>
    </div>
  )
})
