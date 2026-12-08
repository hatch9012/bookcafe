import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { engine } from './gateway.mjs'
import { models, versions, ownerPrompt } from './provider.mjs'

// 단계 ID는 재시작·새 대화·기기 변경 시에도 유지한다.
export const ownerPlan = Object.freeze({
  id: 'owner-luna-first',
  usd: 0.5,
  models: ['gpt-6-luna'],
  cases: ['free'],
  purposes: ['chat'],
  calls: 100,
  callsPerModel: 100,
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
  const service = approved
    ? engine({ accounting, key, adapter, plan, ownerReview: true })
    : null
  function status() {
    const totals = accounting.limits(actor, plan.id, Math.floor(plan.usd * 1e6))
    return {
      enabled: !!service,
      models: Object.keys(models),
      allowed: plan.models,
      versions: { ...versions, prompt: ownerPrompt },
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
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    )
    if (req.socket.remoteAddress !== '127.0.0.1' ||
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
          versions: { ...result.versions, prompt: ownerPrompt },
        },
        status: status(),
      })
    } catch (e) {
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
