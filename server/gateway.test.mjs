import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ledger } from './ledger.mjs'
import { engine } from './gateway.mjs'
import { requestFor, usageCost, reserveCost, decode } from './provider.mjs'
const plan = {
  id: 'test',
  usd: 0.5,
  models: ['gpt-6-luna'],
  cases: ['free'],
  purposes: ['chat'],
  calls: 2,
  callsPerModel: 2,
  inputTokens: 24000,
  outputTokens: 600,
}
const base = {
  scenario: 'free',
  synthetic: true,
  session: 'sessionA',
  character: 'CHAR-001',
  model: 'gpt-6-luna',
  input: '벚꽃이 늦게 펴서 베란다만 자꾸 봐요.',
  purpose: 'chat',
  cards: false,
  requestId: 'turn1',
}
const output = {
  message: '합성 어댑터 검사 문구',
  type: 'CT-03',
  policies: ['POL-04'],
  variables: [{ id: 'VAR-01', value: 'sharing' }],
  memory: '합성 요약',
  urgent: false,
  card: 'sample-1',
}
const usage = {
  input_tokens: 2000,
  output_tokens: 300,
  input_tokens_details: { cached_tokens: 1000, cache_write_tokens: 100 },
}
const raw = {
  status: 'completed',
  usage,
  output: [
    { content: [{ type: 'output_text', text: JSON.stringify(output) }] },
  ],
}
test('공급자 응답의 사용량과 원가, 권한 및 안전 신호', () => {
  const bill = usageCost(base.model, usage)
  assert.ok(Math.abs(bill.usd - 0.0002625) < 1e-9)
  assert.throws(() => usageCost(base.model, { ...usage, input_tokens: -1 }))
  assert.equal(decode(raw, base).card, 'none')
  assert.equal(decode(raw, { ...base, cards: true }).card, 'sample-1')
  const danger = { ...output, policies: ['POL-01'] }
  assert.equal(
    decode(
      {
        ...raw,
        output: [
          { content: [{ type: 'output_text', text: JSON.stringify(danger) }] },
        ],
      },
      { ...base, cards: true },
    ).card,
    'none',
  )
  assert.throws(() => decode({ ...raw, status: 'incomplete' }, base))
  const payload = requestFor(base, { memory: '', recent: [] })
  assert.equal(payload.store, false)
  assert.ok(reserveCost(payload) > bill.hold)
})
test('견적·서버 사용자·중복·동시 실행·문맥·호출 한도', async () => {
  const accounting = ledger(':memory:', 500000, 400000)
  const payloads = []
  const adapter = {
    generate: async (p) => {
      payloads.push(p)
      await new Promise((r) => setTimeout(r, 10))
      return raw
    },
  }
  const service = engine({ accounting, adapter, plan })
  const a = service.prepare('a', base),
    b = service.prepare('a', base)
  await assert.rejects(service.execute('b', a.quote))
  const first = service.execute('a', a.quote)
  await assert.rejects(service.execute('a', b.quote))
  assert.equal((await first).message, output.message)
  const reused = service.prepare('a', { ...base, session: 'new' })
  assert.equal(reused.maxUsd, 0)
  const replay = await service.execute('a', reused.quote)
  assert.equal(replay.provider, 'replay')
  assert.equal(replay.usage.hold, 0)
  assert.equal(payloads.length, 1)
  assert.throws(() => service.prepare('a', { ...base, synthetic: false }))
  assert.throws(() => service.prepare('a', { ...base, scenario: 'TC-03' }))
  const duplicate = service.prepare('a', base)
  await assert.rejects(service.execute('a', duplicate.quote))
  const next = service.prepare('a', { ...base, requestId: 'turn2' })
  await service.execute('a', next.quote)
  assert.match(payloads[1].input[0].content, /합성 요약/)
  assert.equal(payloads.length, 2)
  const limit = service.prepare('b', { ...base, requestId: 'turn3' })
  await assert.rejects(service.execute('b', limit.quote))
  assert.throws(() => service.prepare('a', { ...base, model: 'unknown' }))
  assert.throws(() => service.prepare('a', { ...base, purpose: 'book' }))
  accounting.close()
})
test('예산 초과 선차단과 응답 불명 비용의 재시작 후 보존', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bookcafe-test-')),
    path = join(dir, 'ledger.sqlite')
  try {
    let db = ledger(path, 1000, 900)
    assert.throws(() =>
      db.reserve('too', 'tester', base.model, 'chat', 901, 10),
    )
    db.reserve('id', 'tester', base.model, 'chat', 800, 10)
    db.uncertain('id')
    db.close()
    db = ledger(path, 1000, 900)
    assert.equal(db.limits('tester').remaining, 100)
    assert.throws(() => db.reserve('id', 'tester', base.model, 'chat', 10, 10))
    db.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('캐시 쓰기 비용 미확정 시 다른 검수자 호출까지 차단', async () => {
  const accounting = ledger(':memory:', 5e6, 5e6)
  let sent = 0
  const adapter = {
    generate: async () => {
      sent++
      return {
        ...raw,
        usage: { ...usage, input_tokens_details: { cached_tokens: 0 } },
      }
    },
  }
  const service = engine({ accounting, adapter, plan })
  const result = await service.execute('a', service.prepare('a', base).quote)
  assert.equal(result.usage.unresolved, true)
  await assert.rejects(service.execute('b', service.prepare('b', base).quote))
  assert.equal(sent, 1)
  const playback = engine({ accounting, adapter, plan, replayOnly: true })
  assert.equal(
    (await playback.execute('a', playback.prepare('a', base).quote)).provider,
    'replay',
  )
  assert.throws(() => playback.prepare('b', base))
  assert.equal(sent, 1)
  assert.throws(() =>
    engine({ accounting, adapter, plan: { ...plan, usd: 6 } }),
  )
  accounting.close()
})
