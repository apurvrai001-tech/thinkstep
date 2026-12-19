import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'

// Disable real configuration irrespective of the local dotenv file.
const child = spawn(process.execPath, ['work/owner-acceptance.mjs'], {
  env: { ...process.env, THINKSTEP_OWNER_ACCEPTANCE: '1', THINKSTEP_FRESH_QUOTA_CONFIRMED: '0',
    GEMINI_API_KEY: 'synthetic-never-dispatch' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
try {
  await Promise.race([
    new Promise((resolve, reject) => {
      child.stdout.on('data', bytes => { if (String(bytes).includes('Owner acceptance:')) resolve() })
      child.on('exit', code => reject(Error('Runner exited ' + code)))
    }),
    new Promise((_, reject) => setTimeout(() => reject(Error('Startup timeout')), 15000).unref()),
  ])
  const base = 'http://127.0.0.1:3304'
  assert.equal((await fetch(base + '/live')).status, 200)
  const response = await fetch(base + '/api/tutor/start', {
    method: 'POST', headers: { origin: base, 'content-type': 'application/json', 'x-thinkstep-owner-proof': 'forged' },
    body: JSON.stringify({ apiVersion: 2 }),
  })
  assert.equal(response.status, 503)
  assert.equal((await response.json()).error.code, 'configuration')
  const badHost = await new Promise((resolve, reject) => {
    const req = request(base + '/live', { headers: { host: 'untrusted.example' } }, res => {
      res.resume()
      resolve(res.statusCode)
    })
    req.on('error', reject)
    req.end()
  })
  assert.equal(badHost, 403)
  assert.equal((await fetch(base + '/api/tutor/start', {
    method: 'POST', headers: { origin: 'https://untrusted.example', 'content-type': 'application/json' }, body: '{}',
  })).status, 403)
  console.log('PASS localhost entry, same-origin unconfigured start, invalid host and cross-origin rejection')
} finally {
  if (child.exitCode === null) {
    child.kill('SIGTERM')
    await once(child, 'exit')
  }
}
