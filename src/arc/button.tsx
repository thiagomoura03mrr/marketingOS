// Adapted from Arc UI · https://uiarc.dev/r/button.json
import useReducedMotion from './use-reduced-motion'
import { forwardRef, useCallback, useRef } from 'react'
import type { ButtonHTMLAttributes, RefObject } from 'react'
import { motion } from 'motion/react'
import type { Variants } from 'motion/react'
import { LoaderCircle } from 'lucide-react'
import { motionTokens } from './motion-tokens'
export interface ButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onDrag' | 'onDragEnd' | 'onDragStart' | 'onAnimationStart'
> {
  loading?: boolean
}

/** Icon buttons press a little deeper, wide buttons a little less, so every size reads as the same push. */
const pressVariants: Variants = {
  pressed: (button: RefObject<HTMLButtonElement | null>) => {
    const width = button.current?.offsetWidth ?? 0
    return {
      scale: width > 220 ? 0.985 : width && width <= 48 ? 0.96 : 0.97,
      transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] },
    }
  },
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className = 'btn', loading = false, disabled, children, onClick, ...props },
  ref,
) {
  const reduceMotion = useReducedMotion() ?? false
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const setRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      buttonRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )
  // A trigger that anchors a menu, popover, or dialog keeps its rect still while pressed, so the layer never measures a scaled anchor.
  // Radix triggers (asChild) pass aria-haspopup or data-state through; the stylesheet repeats the guard.
  const popup = props['aria-haspopup']
  const anchorsLayer =
    (popup !== undefined && popup !== false && popup !== 'false') ||
    props.role === 'combobox' ||
    (props as Record<string, unknown>)['data-state'] !== undefined
  const inert = disabled || loading || props['aria-disabled'] === true || props['aria-disabled'] === 'true'
  return (
    <motion.button
      type="button"
      ref={setRefs}
      tabIndex={props.tabIndex ?? 0}
      className={className}
      disabled={disabled}
      aria-busy={loading || undefined}
      custom={buttonRef}
      variants={pressVariants}
      whileTap={reduceMotion || anchorsLayer || inert ? undefined : 'pressed'}
      transition={motionTokens.spring.snappy}
      {...props}
      // Loading keeps the button focusable (a disabled button would drop keyboard focus mid-action) and swallows presses instead.
      aria-disabled={loading || props['aria-disabled'] || undefined}
      onClick={loading ? (event) => event.preventDefault() : onClick}
    >
      {loading && <LoaderCircle className="btn-spinner" size={15} aria-hidden="true" />}
      {children}
    </motion.button>
  )
})
