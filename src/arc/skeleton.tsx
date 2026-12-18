// Arc UI standalone loading placeholder · https://uiarc.dev/r/skeleton.json
import type { CSSProperties } from 'react'
import styles from './skeleton.module.css'

export interface SkeletonProps {
  label?: string
  lines?: number
  avatar?: boolean
  className?: string
}

export function Skeleton({
  label = 'Carregando conteúdo',
  lines = 3,
  avatar = false,
  className,
}: SkeletonProps) {
  const count = Math.min(Math.max(Math.floor(lines), 1), 6)
  return (
    <div
      className={[styles.root, className].filter(Boolean).join(' ')}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      {avatar && <span className={styles.avatar} aria-hidden />}
      <span className={styles.lines} aria-hidden>
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className={styles.line}
            style={{ '--index': index + (avatar ? 1 : 0) } as CSSProperties}
          />
        ))}
      </span>
    </div>
  )
}

export default Skeleton
