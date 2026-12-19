import { notFound } from 'next/navigation'
import TutorWorkspace from '@/components/TutorWorkspace'
import { liveTutorEnabled } from '@/lib/server/live-config'

export const dynamic = 'force-dynamic'

export default function LiveTutor() {
  if (!liveTutorEnabled()) notFound()
  return <TutorWorkspace />
}
