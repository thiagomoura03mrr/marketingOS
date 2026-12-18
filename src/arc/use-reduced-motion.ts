import { createContext, useContext } from 'react'
import { useReducedMotion as useSystemMotion } from 'motion/react'

export const ReducedMotion = createContext(false)
export default function useReducedMotion() {
  const local = useContext(ReducedMotion)
  const system = useSystemMotion()
  return local || !!system
}
