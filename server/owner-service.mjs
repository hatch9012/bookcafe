import {ownerPersona} from './owner-dialogue.mjs'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { engine } from './gateway.mjs'
import { models, versions, ownerPrompt, ownerAlgorithm } from './provider.mjs'

// 단계 ID는 재시작·새 대화·기기 변경 시에도 유지한다.
export const ownerPlan = Object.freeze({
  id: 'owner-v04-review',
  usd: 0.01,
  models: ['gpt-6-luna'],
  cases: ['free'],
  purposes: ['chat'],
  calls: 4,
  callsPerModel: 4,
  inputTokens: 16000,
  outputTokens: 600,
})
const actor = 'private-owner'
const resources = new Map(
  [
    ['/', ['index.html', 'text/html']],
    ['/review.css', ['review.css', 'text/css']],
    ['/review.js', ['review.js', 'text/javascript']],
  ].map(([path, [file, mime]]) => [
    path,
    {
      mime,
      bytes: readFileSync(new URL('../owner-ui/' + file, import.meta.url)),
    },
  ]),
)
const mockBundle = buildSync({
  stdin: {
    contents: "export { initial, respond } from './dialogue.ts'; export {reviewExport} from './engagement.mjs'",
    resolveDir: fileURLToPath(new URL('../client/src/domain/', import.meta.url))
  },
  bundle: true, format: 'esm', platform: 'browser', write: false,
})
resources.set('/mock.js', { mime: 'text/javascript', bytes: mockBundle.outputFiles[0].contents })
export function ownerServer({
  password,
  origin,
  accounting,
  key,
  approved = false,
  adapter,
  plan = ownerPlan,
}) {
  if (!password) throw Error('검수자 인증 설정이 필요합니다.')
  const digest = value => createHash('sha256').update(value).digest()
  const expected = digest('Basic ' + Buffer.from('review:' + password).toString('base64'))
  const sessionToken = randomBytes(32).toString('hex')
  const loginPage = Buffer.from(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>북카페 검수자 로그인</title><main><h1>북카페 검수자 로그인</h1><form method="post" action="/login"><label>검수 비밀번호 <input type="password" name="password" required autocomplete="current-password" maxlength="128"></label> <button>로그인</button></form></main></html>`)
  const service = approved
    ? engine({ accounting, key, adapter, plan, ownerReview: true })
    : null
  function status() {
    const totals = accounting.limits(actor, plan.id, Math.floor(plan.usd * 1e6))
    return {
      enabled: !!service,
      models: Object.keys(models),
      allowed: plan.models,
      versions: { ...versions, prompt: ownerPrompt, algorithm: ownerAlgorithm, persona: ownerPersona },
      totalCalls: plan.calls,
      usedCalls: totals.stageCalls,
      usedUsd: totals.stageSpent / 1e6,
      availableUsd: service ? Math.max(0, totals.remaining) / 1e6 : 0,
      proposedUsd: plan.usd,
    }
  }
  return createServer(async (req, res) => {
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    )
    if (req.socket.remoteAddress !== '127.0.0.1') return send(403, {})
    if (req.url === '/login' && req.method === 'GET') {
      res.setHeader('Referrer-Policy', 'same-origin')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(loginPage)
    }
    if (req.url === '/login' && req.method === 'POST') {
      const allowedOrigin = typeof origin === 'function' ? origin() : origin
      if (!allowedOrigin || req.headers.origin !== allowedOrigin ||
          req.headers['content-type'] !== 'application/x-www-form-urlencoded') return send(403, {})
      let size = 0
      const chunks = []
      try {
        for await (const chunk of req) {
          size += chunk.length
          if (size > 512) return send(413, {})
          chunks.push(chunk)
        }
      } catch { return res.destroy() }
      const entered = new URLSearchParams(Buffer.concat(chunks).toString()).get('password') || ''
      if (!timingSafeEqual(digest(password), digest(entered.trim()))) {
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' })
        return res.end('<meta charset="utf-8"><p>비밀번호를 다시 확인해 주세요.</p><a href="/login">다시 입력</a>')
      }
      res.writeHead(303, {Location: '/', 'Set-Cookie': '__Host-review=' + sessionToken + '; Path=/; Secure; HttpOnly; SameSite=Strict'})
      return res.end()
    }
    const cookie = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith('__Host-review='))
    if (!timingSafeEqual(digest(cookie || ''), digest('__Host-review=' + sessionToken)) &&
        !timingSafeEqual(expected, digest(req.headers.authorization || ''))) {
      res.setHeader('WWW-Authenticate', 'Basic realm="Bookcafe review", charset="UTF-8"')
      return send(401, { error: '검수자 로그인이 필요합니다.' })
    }
    const page = resources.get(req.url)
    if (page && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': page.mime + '; charset=utf-8' })
      res.end(page.bytes)
      return
    }
    if (req.url === '/state' && req.method === 'GET') return send(200, status())
    if (!['/quote', '/send'].includes(req.url))
      return send(404, { error: '없는 경로입니다.' })
    if (
      req.method !== 'POST' ||
      req.headers.origin !== (typeof origin === 'function' ? origin() : origin) ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, { error: '동일 출처만 허용합니다.' })
    if (!service) return send(403, { error: '실모델 예산 승인 대기 중입니다.' })
    try {
      const chunks = []
      let size = 0
      for await (const part of req) {
        size += part.length
        if (size > 24000) return send(413, { error: '입력이 너무 깁니다.' })
        chunks.push(part)
      }
      const data = JSON.parse(Buffer.concat(chunks).toString())
      if (req.url === '/quote')
        return send(
          200,
          service.prepare(actor, {
            model: data.model,
            character: data.character,
            session: data.session,
            input: data.input,
            requestId: data.requestId,
            previousTurns: data.previousTurns,
            purpose: 'chat',
            cards: false,
            synthetic: false,
            scenario: 'free',
          }),
        )
      const result = await service.execute(actor, data.quote)
      return send(200, {
        result: {
          ...result,
          versions: { ...result.versions, prompt: ownerPrompt, algorithm: ownerAlgorithm, persona: ownerPersona },
        },
        status: status(),
      })
    } catch (e) {
      const deliveryErrors = {
        '모델 응답 미완료': '모델이 답변 작성을 끝내지 못했습니다. 자동 재전송하지 않았습니다.',
        '모델 결과 형식 오류': '모델이 응답했지만 답변 형식을 읽을 수 없었습니다. 자동 재전송하지 않았습니다.',
        '모델 응답에 거절된 질문이 포함되었습니다.': '모델이 거절하신 질문을 다시 포함해 답변을 표시하지 않았습니다.',
      }
      if (Object.hasOwn(deliveryErrors, e.message)) return send(422, {error: deliveryErrors[e.message]})
      const message =
        typeof e.message === 'string' &&
        /한도|예산|맥락|견적|진행 중|정산|중복|만료|이미 처리|모델·목적|종료된 세션/.test(
          e.message,
        )
          ? e.message
          : '응답을 확인할 수 없습니다. 자동 재전송하지 않습니다.'
      return send(400, { error: message })
    }
  })
}
