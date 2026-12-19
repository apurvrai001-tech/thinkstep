// Explicit owner-only launcher. Never arms or initializes Redis.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import next from 'next'

if (process.env.VERCEL || process.env.THINKSTEP_OWNER_ACCEPTANCE !== '1') {
  throw new Error('Explicit local owner authorization is required')
}
process.env.THINKSTEP_ADMISSION_PROXY = 'owner-loopback'
process.env.THINKSTEP_OWNER_RUNNER_PROOF = randomBytes(32).toString('hex')
process.env.THINKSTEP_LIVE_ENABLED = '1'
const hostname = '127.0.0.1'
const port = 3304
const host = hostname + ':' + port
const app = next({ dev: false, hostname, port })
await app.prepare()
const handle = app.getRequestHandler()
const server = createServer((req, res) => {
  delete req.headers['x-thinkstep-owner-proof']
  delete req.headers['x-thinkstep-owner-peer']
  if (req.socket.remoteAddress !== hostname || req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    res.writeHead(403).end()
    return
  }
  req.headers['x-thinkstep-owner-proof'] = process.env.THINKSTEP_OWNER_RUNNER_PROOF
  req.headers['x-thinkstep-owner-peer'] = req.socket.remoteAddress
  void handle(req, res)
})
server.listen(port, hostname, () => console.log('Owner acceptance: http://' + host + '/live'))
