'use client'

import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'

interface ScrollRevealProps {
  children: string
  className?: string
  delay?: number
}

export function ScrollReveal({ children, className, delay = 0 }: ScrollRevealProps) {
  const shouldReduceMotion = useReducedMotion()

  if (shouldReduceMotion) {
    return <span className={className}>{children}</span>
  }

  const words = children.split(" ")

  return (
    <span className={className} style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
      {words.map((word, i) => (
        <span key={i} style={{ display: 'inline-block', marginRight: '0.25em' }}>
          <motion.span
            style={{ display: "inline-block" }}
            // Keep headings readable before hydration and on slow connections.
            initial={false}
            whileInView={{ y: [4, 0] }}
            viewport={{ once: true, margin: '-10%' }}
            transition={{
              duration: 0.5,
              ease: [0.33, 1, 0.68, 1], // easeOutCubic
              delay: delay + i * 0.05
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  )
}
