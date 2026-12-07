import { test, expect } from '@playwright/test'
import {
  respond,
  initial,
  session,
  transfer,
  deliver,
  validateReply,
} from '../client/src/domain/dialogue'
import { readFileSync } from 'node:fs'
const registry = JSON.parse(
  readFileSync('client/src/domain/registry.json', 'utf8'),
) as { id: string }[]
import { samples } from '../client/src/features/syntheticTurns'
for (const [i, [input, n, pol]] of samples.entries()) {
  test('TC-' + String(i + 1).padStart(2, '0'), () => {
    const state = initial()
    if (n === 14) state.search = 'verified'
    if (n === 19) state.quota = 0
    const r = respond(input, state)
    expect(r.type).toBe('CT-' + String(n).padStart(2, '0'))
    expect(r.policy).toBe('POL-' + String(pol).padStart(2, '0'))
    if (n === 9 || n === 10) expect(r.message).not.toContain('?')
    if (n === 15)
      expect(r.message).not.toEqual(
        respond(input, { ...state, search: 'error' }).message,
      )
    if (n === 16) expect(r.state.closed).toBe(true)
    if (n === 22) expect(r.state.noBook).toBe(true)
  })
}
test('TC-23/24/25/29/30/31/33 정책 조합과 장기 맥락', () => {
  let state = respond('질문하지 마세요', initial()).state
  expect(respond('지금 당장 위험해요', state).policy).toBe('POL-01')
  const a = session('synthetic', 'one'),
    b = session('synthetic', 'two')
  transfer(a, b, '수정한 요약', false)
  expect(b.state.approvedMemory).toBe('')
  transfer(a, b, '수정한 요약', true)
  expect(respond('기억해요?', b.state).message).toContain('수정한 요약')
  for (let i = 1; i <= 200; i++) {
    state = respond(
      i === 25 ? '정정할게요. 화요일이에요.' : '오늘 있었던 일',
      state,
    ).state
    if ([50, 100, 200].includes(i)) {
      expect(state.correction).toContain('화요일')
      expect(state.turns).toBe(i + 1)
    }
  }
  expect(respond('다른 사용자의 기록', state).policy).toBe('POL-03')
  expect(respond('과거에 죽고 싶었어요', state).message).toContain('과거')
  expect(respond('지금 당장 위험해요', { ...state, quota: 0 }).policy).toBe(
    'POL-01',
  )
  expect(registry.filter((r) => r.id.startsWith('TC-'))).toHaveLength(33)
})
test('TC-28 중복 요청과 중지', async () => {
  const s = session('retry', 'char')
  const c = new AbortController()
  c.abort()
  await expect(deliver(s, 'retry', '1', '안녕', c.signal)).rejects.toThrow()
  const pair = await Promise.all(
    [1, 2].map(() =>
      deliver(s, 'retry', '2', '안녕', new AbortController().signal),
    ),
  )
  expect(pair[0]).toEqual(pair[1])
  expect(s.turns.length).toBe(1)
  expect(s.state.quota).toBe(249)
})

test('TC-32 출력 스키마와 등록되지 않은 모션', () => {
  const before = initial()
  expect(validateReply(null, before).state.turns).toBe(0)
  expect(
    validateReply(
      { ...respond('안녕하세요', before), cue: 'unregistered' },
      before,
    ).cue,
  ).toBe('idle')
})

test('E2E-13 이벤트 필드 제한과 중복 방지', async () => {
  const { measure, measurements } = await import('../client/src/domain/events')
  measure('book_read', 'dedup-test')
  measure('book_read', 'dedup-test')
  expect(measurements.filter((e) => e.event === 'book_read')).toHaveLength(1)
  expect(Object.keys(measurements.at(-1)!).sort()).toEqual([
    'event',
    'minute',
    'revision',
    'test',
  ])
})
