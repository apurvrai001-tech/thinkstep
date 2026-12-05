'use client'

import { useEffect, useState } from 'react'
import LessonWorkspace from '@/components/lesson/LessonWorkspace'
import Onboarding from '@/components/onboarding/Onboarding'
import { removeGeminiKey } from '@/lib/key-storage'
import type { CredentialMode } from '@/lib/provider-headers'

type CredentialSelection = {
  mode: CredentialMode
  key: string
  connected: boolean
}

export default function TutorWorkspace() {
  const [selection, setSelection] = useState<CredentialSelection | null>(null)
  const [startAtKey, setStartAtKey] = useState(false)

  useEffect(removeGeminiKey, [])

  function disconnect(replay: boolean) {
    removeGeminiKey()
    setSelection(null)
    setStartAtKey(!replay)
  }

  return selection ? (
    <LessonWorkspace
      credentialMode={selection.mode}
      apiKey={selection.key}
      verified={selection.connected}
      onDisconnectKey={() => disconnect(false)}
      onReplayOnboarding={() => disconnect(true)}
    />
  ) : (
    <Onboarding
      startAtKey={startAtKey}
      onComplete={(mode, key, connected) => setSelection({ mode, key, connected })}
    />
  )
}
