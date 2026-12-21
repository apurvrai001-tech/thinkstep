/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const workspace = await mkdtemp(join(tmpdir(), 'thinkstep-demo-'))

async function copy(source, destination = source) {
  const target = join(workspace, destination)
  await mkdir(dirname(target), { recursive: true })
  await cp(join(root, source), target, { recursive: true })
}

try {
  await copy('work/demo/app', 'app')
  await copy('work/demo/next.config.ts', 'next.config.ts')
  for (const path of [
    'app/layout.tsx', 'components/TutorWorkspace.tsx', 'components/onboarding', 'lib/key-storage.ts', 'components/brand', 'components/lesson',
    'lib/browser-id.ts', 'lib/board', 'lib/tutoring', 'lib/voice', 'types', 'public/favicon.svg', 'public/nomi-tutor.png',
    'work/demo/narration', 'public/nomi-audio', 'public/nomi-engine', 'work/demo/assessment.ts', 'work/demo/fixtures.json', 'work/demo/service.ts',
    'package.json', 'tsconfig.json', 'postcss.config.mjs',
  ]) await copy(path)

  if (process.argv.includes('--voice')) {
    await mkdir(join(workspace, 'app/voice'), { recursive: true })
    await writeFile(join(workspace, 'app/voice/page.tsx'), `import TutorWorkspace from '@/components/TutorWorkspace'
export default function VoiceAcceptance() { return <><aside className="pointer-events-none fixed right-1 top-1 z-50 max-w-[270px] rounded bg-night-950 px-2 py-1 text-[10px] text-cream">Mock Demo · local voice acceptance. Fixture responses only; no Gemini connection.</aside><TutorWorkspace /></> }
`)
    console.log('Local dynamic voice acceptance · http://127.0.0.1:3199/voice · fixtures only, no Gemini')
  }

  const styles = await readFile(join(root, 'app/globals.css'), 'utf8')
  await writeFile(join(workspace, 'app/globals.css'), styles.replace(/^@import url\([^\n]*\);\r?\n/gm, ''))
  await symlink(join(root, 'node_modules'), join(workspace, 'node_modules'), 'dir')

  console.log('ThinkStep Mock Demo · http://127.0.0.1:3199')
  const next = spawn(process.execPath, [
    join(workspace, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '3199',
  ], {
    cwd: workspace,
    // The isolated directory and environment contain no inherited app credentials.
    env: { PATH: process.env.PATH, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: 'inherit',
  })
  const stop = () => next.kill('SIGTERM')
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    process.exitCode = await new Promise((resolve, reject) => {
      next.once('error', reject)
      next.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1)))
    })
  } finally {
    process.removeListener('SIGINT', stop)
    process.removeListener('SIGTERM', stop)
  }
} finally {
  await rm(workspace, { recursive: true, force: true })
}
