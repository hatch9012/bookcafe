import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { canUsePaid } from './gateway.mjs'
import { ledger } from './ledger.mjs'
import { ownerServer } from './owner-service.mjs'
const env = process.env
if (
  !env.BOOKCAFE_OWNER_LOGIN ||
  !/^https:\/\/[a-z0-9.-]+\.ts\.net:8443$/.test(env.BOOKCAFE_OWNER_ORIGIN || '')
)
  throw Error('개인 HTTPS 접속 설정을 먼저 확인하세요.')
const dir = join(homedir(), '.bookcafe-private')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const db = ledger(join(dir, 'usage-v03.sqlite'), 5e6, 5e6)
const server = ownerServer({
  owner: env.BOOKCAFE_OWNER_LOGIN,
  origin: env.BOOKCAFE_OWNER_ORIGIN,
  accounting: db,
  key: env.OPENAI_API_KEY,
  approved: env.BOOKCAFE_OWNER_STAGE === 'owner-luna-first' && canUsePaid(env),
})
server.requestTimeout = 15000
server.on('close', () => db.close())
server.listen(4197, '127.0.0.1', () => {
  const tunnel = spawn(
    env.BOOKCAFE_TAILSCALE,
    ['serve', '--https=8443', 'http://127.0.0.1:4197'],
    {
      stdio: 'inherit',
      env: {
        SystemRoot: env.SystemRoot,
        PATH: env.PATH,
        LOCALAPPDATA: env.LOCALAPPDATA,
      },
    },
  )
  console.log('모바일 검수 주소 ' + env.BOOKCAFE_OWNER_ORIGIN)
  tunnel.on('error', () => server.close())
  tunnel.on('exit', () => server.close())
  process.once('exit', () => tunnel.kill())
  process.once('SIGINT', () => {
    tunnel.kill()
    server.close()
  })
})
