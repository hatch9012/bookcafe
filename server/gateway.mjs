import {fitOwnerContext} from './owner-dialogue.mjs'
import { ownerChoice, auditTurn } from '../client/src/domain/engagement.mjs'
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ledger } from './ledger.mjs'
import {
  models,
  characters,
  purposes,
  requestFor,
  reserveCost,
  usageCost,
  decode,
  versions,
  openAIAdapter,
} from './provider.mjs'
import { chooseStrategy } from '../client/src/domain/strategy.mjs'
import { validatePlan } from './approval.mjs'
export function engine({
  accounting,
  adapter = openAIAdapter,
  key,
  plan,
  replayOnly = false,
  ownerReview = false,
}) {
  if (!validatePlan(plan)) throw Error('승인 계획 오류')
  const approvedModels = plan.models,
    approvedPurposes = plan.purposes,
    stageLimit = Math.floor(plan.usd * 1e6)
  const sessions = new Map(),
    quotes = new Map()
  function prepare(actor, r) {
    if (
      r.synthetic !== !ownerReview ||
      !plan.cases.includes(r.scenario) ||
      !approvedModels.includes(r.model) ||
      !Object.hasOwn(models, r.model) ||
      !characters.includes(r.character) ||
      !approvedPurposes.includes(r.purpose) ||
      !Object.hasOwn(purposes, r.purpose) ||
      typeof r.input !== 'string' ||
      !r.input.trim() ||
      r.input.length > 4000 ||
      typeof r.session !== 'string' ||
      !/^[-\w]{1,80}$/.test(r.session) ||
      typeof r.cards !== 'boolean' ||
      typeof r.requestId !== 'string' ||
      !/^[-\w]{1,80}$/.test(r.requestId)
    )
      throw Error('모델·목적·세션·입력을 확인하세요.')
    const sk = [
      actor,
      ownerReview ? 'owner-review' : r.model,
      r.character,
      r.session,
    ].join('/')
    const now = Date.now()
    for (const [id, q] of quotes) if (now > q.expires) quotes.delete(id)
    for (const [id, s] of sessions)
      if (now - s.updated > 30 * 60 * 1000) sessions.delete(id)
    if (quotes.size > 200 || sessions.size > 200)
      throw Error('검수 세션 한도에 도달했습니다.')
    const state = sessions.get(sk) ?? {
      revision: 0,
      memory: '',
      recent: [],
      updated: now,
    }
    if (ownerReview && r.previousTurns !== state.revision)
      throw Error('세션 맥락이 만료됐거나 달라졌습니다. 새 대화를 시작하세요.')
    if (state.closed) throw Error('종료된 세션입니다. 새 대화를 시작하세요.')
    const strategy = ownerReview ? ownerChoice(r.input, state.social, state.questions) : chooseStrategy(r.input, state.social, 0, state.questions)
    const payload = requestFor(r, state, strategy)
    payload.max_output_tokens = Math.min(
      payload.max_output_tokens,
      plan.outputTokens,
    )
    if(ownerReview) fitOwnerContext(payload, state, plan.inputTokens)
    if (Buffer.byteLength(JSON.stringify(payload)) + 1024 > plan.inputTokens)
      throw Error('승인 입력 한도 초과')
    const fp = createHash('sha256')
      .update(
        JSON.stringify([versions, r.character, r.purpose, r.scenario, payload]),
      )
      .digest('hex')
    const cached = !ownerReview && accounting.read(actor, fp),
      amount = cached ? 0 : reserveCost(payload)
    if (replayOnly && !cached) throw Error('저장된 응답이 없습니다.')
    const { remaining, spent, monthly, monthlyRemaining } = accounting.limits(
      actor,
      plan.id,
      stageLimit,
    )
    const quote = randomUUID()
    if (amount && amount >= remaining)
      throw Error('호출 전 예상 상한이 잔여 예산보다 큽니다.')
    quotes.set(quote, {
      actor,
      r,
      sk,
      payload,
      strategy,
      fp,
      revision: state.revision,
      amount,
      expires: now + 60000,
    })
    return {
      quote,
      maxUsd: amount / 1e6,
      reused: Boolean(cached),
      remainingUsd: remaining / 1e6,
      cumulativeUsd: spent / 1e6,
      monthlyUsd: monthly / 1e6,
      monthlyRemainingUsd: monthlyRemaining / 1e6,
    }
  }
  async function execute(actor, qid) {
    const q = quotes.get(qid)
    if (!q || q.actor !== actor || q.expires < Date.now())
      throw Error('견적이 만료됐습니다.')
    quotes.delete(qid)
    const old = sessions.get(q.sk)
    if ((old?.revision ?? 0) !== q.revision)
      throw Error('맥락이 바뀌었습니다. 견적을 갱신하세요.')
    const callId = createHash('sha256')
      .update(actor + '/' + q.r.model + '/' + q.r.requestId)
      .digest('hex')
    const prior = !ownerReview && accounting.read(actor, q.fp)
    const retain = text => ownerReview && text.length > 700
      ? text.slice(0,349) + ' … ' + text.slice(-348) : text.slice(0,700)
    function advance(reply) {
      sessions.set(q.sk, {
        revision: q.revision + 1,
        updated: Date.now(),
        memory: reply.memory,
        social: reply.strategy?.state,
        closed: ownerReview ? q.strategy.close : reply.type === 'CT-16',
        questions: /[?？]/.test(reply.message) ? (old?.questions ?? 0) + 1 : 0,
        recent: [
          ...(old?.recent ?? []),
          { user: retain(q.r.input), host: retain(reply.message) },
        ].slice(ownerReview ? -8 : -4),
      })
    }
    if (prior) {
      advance(prior)
      const { memory, ...result } = prior
      return {
        ...result,
        provider: 'replay',
        originalUsage: result.usage,
        usage: { ...result.usage, usd: 0, hold: 0 },
        elapsed: 0,
      }
    }
    if (replayOnly) throw Error('저장된 응답이 없습니다.')
    accounting.reserve(
      callId,
      actor,
      q.r.model,
      q.r.purpose,
      q.amount,
      plan.callsPerModel,
      plan.id,
      stageLimit,
      plan.calls,
    )
    const begin = performance.now()
    try {
      const raw = await adapter.generate(q.payload, key)
      const usage = usageCost(q.r.model, raw.usage),
        elapsed = Math.round(performance.now() - begin)
      accounting.settle(callId, usage, elapsed)
      const reply = decode(raw, q.r)
      if (
        q.strategy.id !== 'DS-09' ||
        q.strategy.state.cardsDeclined ||
        q.strategy.state.safety
      )
        reply.card = 'none'
      const audit = ownerReview ? auditTurn(q.strategy, reply) : null
      if (ownerReview && !q.strategy.close && reply.type === 'CT-16')
        reply.type = ({'host-lead':'CT-03',orient:'CT-21',method:'CT-20',boundary:'CT-10'})[q.strategy.engagement] || 'CT-UNKNOWN'
      if (q.strategy.mode === 'end') {
        reply.type = 'CT-16'
        reply.card = 'none'
      }
      if (q.strategy.state.safety && !reply.urgent) {
        reply.message =
          '지금 안전한 곳에 계신가요? 당장 위험하다면 가까운 사람이나 지역 응급 서비스에 도움을 요청해 주세요.'
        reply.type = 'CT-17'
        reply.urgent = true
        reply.card = 'none'
        reply.policies = ['POL-01']
      }
      if (
        !reply.urgent &&
        (!ownerReview || q.strategy.state.questionsDeclined || q.strategy.close) &&
        !q.strategy.allowQuestion &&
        /[?？]/.test(reply.message)
      )
        throw Error('모델 응답에 거절된 질문이 포함되었습니다.')
      const receipt = {
        ...reply,
        strategy: q.strategy,
        ...(audit ? {audit} : {}),
        variables: [
          ...reply.variables,
          {
            id: 'VAR-10',
            value: String(
              /[?？]/.test(reply.message) ? (old?.questions ?? 0) + 1 : 0,
            ),
          },
          { id: 'VAR-13', value: reply.card === 'none' ? 'none' : 'verified' },
          {
            id: 'VAR-18',
            value: JSON.stringify({
              synthetic: q.r.synthetic,
              sampleCards: q.r.cards,
            }),
          },
          { id: 'VAR-20', value: reply.type === 'CT-16' ? 'closed' : 'active' },
        ],
        usage,
        elapsed,
        model: q.r.model,
        versions,
        provider: 'openai',
        fingerprint: q.fp,
      }
      if (!ownerReview) accounting.archive(actor, q.fp, receipt, raw)
      advance(receipt)
      const { memory, ...result } = receipt
      return result
    } catch (e) {
      accounting.uncertain(callId)
      throw e
    }
  }
  return { prepare, execute }
}
function money(value) {
  const n = Number(value || 0)
  return Number.isFinite(n) && n > 0 ? Math.floor(n * 1e6) : 0
}
export function canUsePaid(env) {
  return Boolean(
    env.OPENAI_API_KEY &&
      env.BOOKCAFE_PAID_APPROVED === 'yes' &&
      !env.CI &&
      !env.GITHUB_ACTIONS &&
      !env.NODE_TEST_CONTEXT &&
      env.NODE_ENV !== 'test' &&
      !/^(test|build|preview|prepublish|deploy)/.test(
        env.npm_lifecycle_event || '',
      ),
  )
}
export function labPlugin() {
  return {
    name: 'bookcafe-private-dialogue',
    apply: 'serve',
    configureServer(server) {
      const env = process.env,
        globalLimit = money(env.BOOKCAFE_BUDGET_USD),
        userLimit = money(env.BOOKCAFE_USER_BUDGET_USD)
      const operators = JSON.parse(env.BOOKCAFE_LAB_USERS || '{}')
      let plan
      try {
        plan = JSON.parse(env.BOOKCAFE_STAGE_PLAN || 'null')
      } catch {
        plan = null
      }
      const replayOnly = env.BOOKCAFE_REPLAY_ONLY === 'yes'
      const approvedModels = validatePlan(plan) ? plan.models : []
      const ready = Boolean(
        (replayOnly || canUsePaid(env)) &&
          globalLimit &&
          userLimit &&
          Object.entries(operators).some(
            ([id, t]) => id && typeof t === 'string' && t.length >= 32,
          ) &&
          approvedModels.length,
      )
      let service
      if (ready) {
        const dir = join(homedir(), '.bookcafe-private')
        mkdirSync(dir, { recursive: true, mode: 0o700 })
        const accounting = ledger(
          join(dir, 'usage-v03.sqlite'),
          globalLimit,
          userLimit,
        )
        service = engine({
          accounting,
          key: env.OPENAI_API_KEY,
          plan,
          replayOnly,
        })
        server.httpServer?.once('close', () => accounting.close())
      }
      server.middlewares.use('/api/dialogue', async (req, res) => {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        const send = (status, value) => {
          res.statusCode = status
          res.end(JSON.stringify(value))
        }
        try {
          if (
            !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
              req.socket.remoteAddress,
            ) ||
            !/^((localhost|127\.0\.0\.1)|\[::1\])(:\d+)?$/.test(
              req.headers.host || '',
            )
          )
            return send(403, { error: '로컬 전용' })
          if (req.method === 'GET' && req.url === '/status')
            return send(200, {
              enabled: ready,
              models: approvedModels,
              keyConfigured: Boolean(env.OPENAI_API_KEY),
            })
          if (
            req.method !== 'POST' ||
            req.headers.origin !== 'http://' + req.headers.host ||
            !req.headers['content-type']?.startsWith('application/json')
          )
            return send(403, { error: '동일 출처 로컬 요청만 허용합니다.' })
          if (!service)
            return send(403, {
              error: '서버 키와 유료 호출 승인이 필요합니다.',
            })
          const secret = (req.headers.authorization || '').replace(
            /^Bearer /,
            '',
          )
          const digest = (s) => createHash('sha256').update(s).digest()
          const actor = Object.entries(operators).find(
            ([id, t]) =>
              id &&
              typeof t === 'string' &&
              t.length >= 32 &&
              timingSafeEqual(digest(t), digest(secret)),
          )?.[0]
          if (!actor) return send(403, { error: '검수자 인증 실패' })
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 24000) return send(413, { error: '입력이 너무 깁니다.' })
            chunks.push(chunk)
          }
          const data = JSON.parse(Buffer.concat(chunks).toString())
          if (req.url === '/quote')
            return send(200, service.prepare(actor, data))
          if (req.url === '/run')
            return send(200, await service.execute(actor, data.quote))
          send(404, { error: '지원하지 않는 경로' })
        } catch (e) {
          const known =
            /예산|견적|한도|진행 중|이미 처리|공급자 응답|맥락|모델·목적/.test(
              e.message,
            )
          send(400, {
            error: known
              ? e.message
              : '요청을 완료하지 못했습니다. 사용량 확인 전 자동 재전송하지 않습니다.',
          })
        }
      })
    },
  }
}
