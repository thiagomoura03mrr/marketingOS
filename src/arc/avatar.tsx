// Adapted from Arc UI · https://uiarc.dev/r/avatar.json
import { motion } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'

export function Avatar({ name, online }: { name: string; online?: boolean }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
  const reduced = useReducedMotion()
  return (
    <span className="avatar" role="img" aria-label={name}>
      {initials}
      {online && (
        <motion.i
          className="dot"
          aria-hidden
          initial={reduced ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={motionTokens.spring.snappy}
        />
      )}
    </span>
  )
}
