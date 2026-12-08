import {createInterface} from 'node:readline'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { canUsePaid } from './gateway.mjs'
import { ledger } from './ledger.mjs'
import { ownerPlan, ownerServer } from './owner-service.mjs'
const env = process.env
let publicOrigin = null
const dir = join(homedir(), '.bookcafe-private')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const db = ledger(join(dir, 'usage-v03.sqlite'), 5e6, 5e6)
const server = ownerServer({
  password: env.BOOKCAFE_REVIEW_PASSWORD,
  origin: () => publicOrigin,
  accounting: db,
  key: env.OPENAI_API_KEY,
  approved: env.BOOKCAFE_OWNER_STAGE === ownerPlan.id && canUsePaid(env),
})
server.requestTimeout = 15000
server.on('close', () => db.close())
server.listen(0, '127.0.0.1', () => {
  const backend = 'http://127.0.0.1:' + server.address().port
  const tunnel = spawn(env.BOOKCAFE_CLOUDFLARED, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', backend], {
    stdio: ['ignore','ignore','pipe'], windowsHide: true,
    env: {SystemRoot: env.SystemRoot, TEMP: env.TEMP, USERPROFILE: env.USERPROFILE, LOCALAPPDATA: env.LOCALAPPDATA}
  })
  const lines = createInterface({input:tunnel.stderr})
  lines.on('line', line => {
    const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)
    if (!publicOrigin && match) {
      publicOrigin = match[0]
      console.log(publicOrigin)
    }
    if (/ ERR /.test(line)) console.error(line.replace(/https?:\/\/\S+/g, '[address]'))
  })
  tunnel.on('error', () => {console.error('Cloudflare Tunnel 실행 실패');server.close()})
  tunnel.on('exit', () => server.close())
  process.once('exit', () => tunnel.kill())
  process.once('SIGINT', () => {tunnel.kill();server.close()})
})
