import 'server-only'
import { clientFromTrustedPeer } from './keys'

export function ownerRunnerConfigured() {
  return process.env.VERCEL !== '1' &&
    process.env.THINKSTEP_ADMISSION_PROXY === 'owner-loopback' &&
    /^[a-f0-9]{64}$/.test(process.env.THINKSTEP_OWNER_RUNNER_PROOF ?? '')
}

export function clientFromOwnerRunner(request: Request) {
  if (!ownerRunnerConfigured() ||
      request.headers.get('x-thinkstep-owner-proof') !== process.env.THINKSTEP_OWNER_RUNNER_PROOF) return null
  return clientFromTrustedPeer(request.headers.get('x-thinkstep-owner-peer'))
}
