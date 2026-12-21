/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
'use client'

import Image from 'next/image'
import { useState } from 'react'

export default function NomiPortrait({ sizes, fit = 'cover' }: { sizes: string; fit?: 'cover' | 'contain' }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <Image src="/nomi-tutor.png" alt="Nomi, your learning companion" fill
      priority unoptimized sizes={sizes} className={fit === 'contain' ? 'object-contain object-center' : 'object-cover object-center'}
      onError={() => setFailed(true)} />
  )
}
