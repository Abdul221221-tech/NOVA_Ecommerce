'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { usePathname } from 'next/navigation'

export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const shouldReduceMotion = useReducedMotion()

  if (shouldReduceMotion) {
    return <div key={pathname} className="flex flex-col flex-1">{children}</div>
  }

  return (
    <motion.div
      key={pathname}
      // Server-rendered content must never wait for hydration to become visible.
      initial={{ y: 8 }}
      animate={{ y: 0 }}
      exit={{ y: -8 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="flex flex-col flex-1"
    >
      {children}
    </motion.div>
  )
}
