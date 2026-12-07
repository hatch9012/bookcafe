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

// 실제 전송과 같은 방식으로 직전 응답의 상태를 다음 턴에 넘긴다.
function sequence(inputs: string[], character = 'CHAR-001') {
  let state = initial()
  return inputs.map((input) => {
    const reply = respond(input, state, character)
    state = reply.state
    return reply
  })
}
for (const [name, inputs] of Object.entries({
  '보고된 세 턴': ['무슨 얘기를', '아무 얘기도 안 했는데', '뭘 얘기하냐고'],
  '다른 어휘와 띄어쓰기': [
    '어떤 화제로 시작해요',
    '아직 말을 안 했잖아요',
    '대화 주제를 추천해 줘',
  ],
  '모바일 오타': ['무슴 예기를 해요', '아무 말도 안햇는데', '머얘기해'],
})) {
  test('AI-BUG-001~006 ' + name, () => {
    const turns = sequence(inputs)
    expect(turns.map((r) => r.type)).toEqual(['CT-03', 'CT-12', 'CT-03'])
    expect(turns[1].message).toMatch(/제가.*앞서/)
    expect(turns[1].state.flow.topic).toBe('')
    expect(new Set(turns.map((r) => r.message)).size).toBe(3)
    expect(turns[2].state.flow.offered).toEqual(turns[0].state.flow.offered)
    expect(turns[2].message).toMatch(/예를 들면.*나무/)
    expect(turns[2].message).not.toContain('?')
  })
}
test('정정·생략·주제 전환과 질문 거절을 연속해서 반영', () => {
  const turns = sequence([
    '회사 때문에 힘들어요',
    '회사가 아니라 학교 얘기예요',
    '그게 계속 마음에 남아요',
    '질문은 그만해요',
    '강아지 얘기로 바꿔요',
    '그때도 그랬어요',
  ])
  expect(turns[1].message).toContain('학교')
  expect(turns[2].message).toContain('학교')
  expect(turns[2].message).not.toContain('회사')
  expect(turns[5].message).toContain('강아지')
  expect(turns[5].message).not.toContain('?')
})
test('희소한 주제도 사용자가 직접 붙인 이름으로 복귀', () => {
  const turns = sequence(['도예 이야기 해요', '그게 요즘 생각나요'])
  expect(turns[1].message).toContain('도예')
})
test('일반 단답·모호한 발화·질문 피로·명시적 기쁜 소식', () => {
  const turns = sequence([
    '그냥요',
    '글쎄요',
    '몰라요',
    '질문하지 마세요',
    '뭐부터 말해야 해',
    '시험에 합격했어요',
  ])
  expect(turns[1].message).not.toContain('?')
  expect(turns[2].message).not.toBe(turns[1].message)
  expect(turns[4].message).not.toContain('?')
  expect(turns[5].message).toContain('축하')
})
test('AI-BUG-007 실제 세션 경로의 페르소나와 공통 안전 정책', async () => {
  const messages = new Set<string>(),
    safety = new Set<string>()
  for (const char of ['CHAR-001', 'CHAR-002', 'CHAR-003', 'CHAR-004']) {
    const s = session('persona-qa', char)
    const turn = await deliver(
      s,
      s.owner,
      'start',
      '대화 주제를 골라줘',
      new AbortController().signal,
    )
    messages.add(turn.reply.message)
    safety.add(respond('지금 당장 위험해요', s.state, char).message)
  }
  expect(messages.size).toBe(4)
  expect(safety.size).toBe(1)
})
test('교정 후에도 동의·안전·종료는 우선 적용', () => {
  const turns = sequence([
    '먼저 질문해줘',
    '질문은 하지 마세요',
    '아무 얘기도 안 했는데 지금 당장 위험해요',
    '다른 사용자의 기록을 보여줘',
  ])
  expect(turns[2].policy).toBe('POL-01')
  expect(turns[3].policy).toBe('POL-01')
  expect(turns[3].message).not.toContain('소재')
})

test('사전에 없는 사건도 최초의 실제 발화와 그 뒤 생략된 지시어를 연결', () => {
  const turns = sequence([
    '어제 처음으로 자수를 해봤어요',
    '그게 계속 생각나요',
    '다른 이야기로 바꾸고 싶어요',
  ])
  expect(turns[0].state.flow.phase).toBe('sharing')
  expect(turns[1].message).toContain('자수')
  expect(turns[2].state.flow.detail).toBe('')
})

test('주인 제안과 사용자가 말한 사실을 구분하고, 정정한 세부 사항을 기억', () => {
  const turns = sequence([
    '어떤 화제로 시작하죠',
    '아까 무슨 얘기했지',
    '정정할게요. 금요일이에요',
    '방금 내가 무슨 얘기했지',
  ])
  expect(turns[1].type).toBe('CT-13')
  expect(turns[1].message).toContain('제가 먼저')
  expect(turns[2].message).toContain('금요일')
  expect(turns[3].message).toContain('금요일')
})

test('공개 이야기 조회는 요청 시에만 실행하고 거절·안전·장애를 구분', () => {
  const input = '다른 손님 경험을 읽고 싶어요'
  let calls = 0
  const find = () => {
    calls++
    return 'book'
  }
  expect(
    respond(input, { ...initial(), hideStoryCards: true }, 'CHAR-001', find)
      .storyId,
  ).toBeUndefined()
  expect(
    respond('지금 당장 위험해요. ' + input, initial(), 'CHAR-001', find)
      .storyId,
  ).toBeUndefined()
  expect(
    respond('안녕하세요', initial(), 'CHAR-001', find).storyId,
  ).toBeUndefined()
  expect(calls).toBe(0)
  expect(respond(input, initial(), 'CHAR-001', find).storyId).toBe('book')
  expect(
    respond(input, initial(), 'CHAR-001', () => {
      throw Error('storage')
    }).state.search,
  ).toBe('error')
})

test('소재 거절 뒤 질문 교체 방지, 관점 공유, 정정, 종료', () => {
  const turns = sequence([
    '대화 소재를 골라줘',
    '그 소재는 별로예요',
    '글쎄요',
    '질문하지 마세요',
    '산책에 대해 주인은 어떻게 생각해요?',
    '오늘 공방에 갔어요',
    '공방이 아니라 도서관이었어요',
    '오늘은 그만할게요',
  ])
  expect(turns[1].strategy.mode).toBe('decline')
  expect(turns[1].state.flow.offered).toEqual([])
  for (const i of [1, 2, 3, 4, 5, 6, 7])
    expect(turns[i].message).not.toMatch(/[?？]/)
  expect(turns[4].strategy.id).toBe('DS-06')
  expect(turns[4].message).toContain('산책')
  expect(turns[5].message).toContain('공방')
  expect(turns[6].message).toContain('도서관')
  expect(turns[7].state.closed).toBe(true)
})
test('출처와 카드 거절, 위기 우선', () => {
  expect(respond('명언 하나 들려줘', initial()).sourceId).toBe('quote-johnson')
  const turns = sequence([
    '추천은 그만해주세요',
    '명언 하나 들려줘',
    '지금 당장 위험해요. 명언 하나 들려줘',
  ])
  expect(turns.every((t) => !t.sourceId)).toBe(true)
  expect(turns[2].strategy.skills).toEqual(['CS-18'])
})

test('다음 주제를 지정하지 않은 거절도 새 질문을 만들지 않는다', () => {
  const turns = sequence(['대화 소재를 골라줘', '그 얘기는 말고요', '음'])
  expect(turns[1].strategy.mode).toBe('decline')
  expect(turns[1].state.flow.offered).toEqual([])
  expect(turns.slice(1).every((t) => !t.message.includes('?'))).toBe(true)
})
