import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  openAIAdapter,
  requestFor,
  decode,
  models,
  characters,
} from './provider.mjs'
import { ledger } from './ledger.mjs'
import { engine } from './gateway.mjs'

const registry = JSON.parse(
  readFileSync(new URL('../client/src/domain/registry.json', import.meta.url)),
)
const spec = readFileSync(
  new URL('../docs/03_ai_conversation_engine_v0.1.md', import.meta.url),
  'utf8',
)
const base = {
  model: 'gpt-6-luna',
  character: 'CHAR-001',
  cards: true,
  input: '합성 입력',
  requestId: 'first',
  session: 'session',
  scenario: 'free',
  purpose: 'chat',
  synthetic: true,
}
const state = { memory: '', recent: [] }
const plan = {
  id: 'offline',
  usd: 0.03,
  models: [base.model],
  cases: ['free'],
  purposes: ['chat'],
  calls: 3,
  callsPerModel: 3,
  inputTokens: 24000,
  outputTokens: 600,
}
const reply = {
  message: '합성 응답',
  type: 'CT-14',
  policies: ['POL-08'],
  variables: [],
  urgent: false,
  card: 'sample-1',
  memory: '정정된 합성 요약',
}
const raw = (body) => ({
  status: 'completed',
  usage: {
    input_tokens: 500,
    output_tokens: 80,
    input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
  },
  output: [{ content: [{ type: 'output_text', text: JSON.stringify(body) }] }],
})

test('기획서 ID·버전 및 4모델 × 4캐릭터 요청 직렬화 (인메모리 전송)', async (t) => {
  const ids = registry.map((r) => r.id)
  for (const [group, n] of Object.entries({
    CT: 22,
    VAR: 20,
    POL: 11,
    TC: 33,
  })) {
    const original = [
      ...spec.matchAll(new RegExp('^\\| (' + group + '-\\d+) \\|', 'gm')),
    ].map((m) => m[1])
    assert.equal(original.length, n)
    assert.deepEqual(
      ids.filter((id) => id.startsWith(group + '-')),
      original,
    )
  }
  assert.ok(
    registry.every((r) => Number.isInteger(r.revision) && r.revision > 0),
  )
  const captured = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(opts.headers.authorization, 'Bearer offline-fixture')
    captured.push(JSON.parse(opts.body))
    return Response.json(raw(reply))
  })
  for (const model of Object.keys(models))
    for (const character of characters) {
      const r = { ...base, model, character }
      const payload = requestFor(r, state)
      assert.equal(
        decode(await openAIAdapter.generate(payload, 'offline-fixture'), r)
          .message,
        reply.message,
      )
      assert.equal(captured.at(-1).model, model)
      assert.equal(payload.store, false)
      assert.equal(payload.text.format.strict, true)
      assert.ok(payload.instructions.includes('POL-01@'))
      assert.ok(payload.instructions.includes('POL-03@'))
      assert.equal((payload.instructions.match(/DS-\d+@/g) || []).length, 1)
      assert.ok(!payload.instructions.includes('TC-33@'))
    }
  assert.equal(captured.length, 16)
  assert.equal(new Set(captured.map((p) => p.instructions)).size, 4)
})

test('신뢰 경계: 스키마 외 필드·잘못된 카드 차단 및 서버 소유 변수 보호', () => {
  for (const bad of [
    { ...reply, consent: true },
    { ...reply, card: 'private' },
    { ...reply, variables: [{ id: 'VAR-04', value: '999' }] },
    { ...reply, variables: [{ id: 'VAR-01', value: 'x', grant: true }] },
  ]) {
    assert.throws(() => decode(raw(bad), base))
  }
  assert.deepEqual(
    decode(raw({ ...reply, variables: [{ id: 'VAR-17', value: '999' }] }), base)
      .variables,
    [],
  )
  for (const type of ['CT-15', 'CT-16', 'CT-17', 'CT-22'])
    assert.equal(decode(raw({ ...reply, type }), base).card, 'none')
})

test('SQLite 재시작 후 합성 3턴 보관 응답을 재생하고 캐시 누락은 차단', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bookcafe-replay-'))
  let db = ledger(join(dir, 'fixture.sqlite'), 500000, 500000)
  try {
    const inputs = [
      '어떤 책부터 이야기할까요',
      '아니요, 제가 쓴 책은 아니에요',
      '그럼 오늘 읽은 장면으로 바꿀게요',
    ]
    let calls = 0
    const adapter = {
      async generate(p) {
        const c = JSON.parse(p.input[0].content)
        assert.equal(c.recent.length, calls)
        if (calls) assert.equal(c.session_summary, reply.memory)
        calls++
        return raw({ ...reply, message: '저장 응답 ' + calls })
      },
    }
    let service = engine({ accounting: db, adapter, plan })
    const run = (input, i) =>
      service.execute(
        'qa',
        service.prepare('qa', { ...base, input, requestId: 'case' + i }).quote,
      )
    for (const [i, input] of inputs.entries()) await run(input, i)
    db.close()
    db = ledger(join(dir, 'fixture.sqlite'), 500000, 500000)
    service = engine({ accounting: db, adapter, plan, replayOnly: true })
    for (const [i, input] of inputs.entries()) {
      const r = await run(input, i)
      assert.equal(r.provider, 'replay')
      assert.equal(r.usage.usd, 0)
      assert.equal(r.message, '저장 응답 ' + (i + 1))
    }
    await assert.rejects(async () => run('새 사례', 4))
    assert.equal(calls, 3)
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('종료 후 견적 차단, 분석 추정값과 실제 서버 상태 분리', async () => {
  const db = ledger(':memory:', 500000, 500000)
  try {
    const adapter = {
      async generate() {
        return raw({
          ...reply,
          type: 'CT-16',
          message: '다음에 만나요.',
          variables: [
            { id: 'VAR-18', value: 'publish' },
            { id: 'VAR-15', value: 'low' },
          ],
        })
      },
    }
    const service = engine({ accounting: db, adapter, plan })
    assert.throws(() => service.prepare('qa', { ...base, session: undefined }))
    const r = await service.execute('qa', service.prepare('qa', base).quote)
    assert.equal(r.variables.find((v) => v.id === 'VAR-20').value, 'closed')
    assert.equal(r.variables.find((v) => v.id === 'VAR-15').value, 'low')
    assert.ok(!r.variables.some((v) => v.value === 'publish'))
    assert.throws(
      () => service.prepare('qa', { ...base, requestId: 'next' }),
      /종료/,
    )
  } finally {
    db.close()
  }
})
