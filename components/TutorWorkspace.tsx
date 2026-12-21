/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
'use client'

import { useEffect, useState } from 'react'
import LessonWorkspace from '@/components/lesson/LessonWorkspace'
import Onboarding from '@/components/onboarding/Onboarding'
import { removeGeminiKey } from '@/lib/key-storage'

export default function TutorWorkspace({ demo = false, hostedDemo = false, liveAvailable = false }: { demo?: boolean; hostedDemo?: boolean; liveAvailable?: boolean }) {
  const [lessonOpen, setLessonOpen] = useState(false)

  const [selected, onSelect] = useState(demo ? 'bundled' : 'kokoro')
  const voiceChoice = { selected, onSelect, demo }

  useEffect(() => { if (!demo) removeGeminiKey() }, [demo])

  return lessonOpen
    ? <LessonWorkspace voiceChoice={voiceChoice} demo={demo} hostedDemo={hostedDemo} onReplayOnboarding={() => setLessonOpen(false)} />
    : <Onboarding voiceChoice={voiceChoice} demo={demo} liveAvailable={liveAvailable} onComplete={() => setLessonOpen(true)} />
}
