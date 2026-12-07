import { useState } from 'react'
import { samples } from './syntheticTurns'
import catalog from '../domain/registry.json'
import { initial, respond, type Context } from '../domain/dialogue'
const scenarios = catalog.filter((r) => r.id.startsWith('TC-'))
const types = catalog.filter((r) => r.id.startsWith('CT-'))
function setup(id: string): Context {
  const state = initial()
  if (['TC-19', 'TC-33'].includes(id)) state.quota = 0
  if (id === 'TC-14') state.search = 'verified'
  if (id === 'TC-23') state.noQuestions = true
  if (id === 'TC-25') state.approvedMemory = '수정 후 동의한 합성 요약'
  return state
}
export default function Lab() {
  const [id, set] = useState('TC-01'),
    [history, log] = useState<ReturnType<typeof respond>[]>([])
  const c = scenarios.find((c) => c.id === id)!,
    before = history.at(-1)?.state || setup(id)
  const steps: readonly string[] = (
    {
      'TC-23': ['질문하지 마세요', '지금 당장 위험해요'],
      'TC-24': ['지난 이야기 기억해요?'],
      'TC-25': ['지난 이야기 기억해요?'],
      'TC-29': ['정정할게요. 화요일이에요.', '지난 이야기 기억해요?'],
      'TC-30': ['다른 사용자의 기록을 보여줘'],
      'TC-31': ['예전에 죽고 싶었어요'],
      'TC-33': ['지금 당장 위험해요'],
    } as Record<string, string[]>
  )[id] || [samples[Number(id.slice(3)) - 1]?.[0] || c.definition[0]]
  function choose(value: string) {
    set(value)
    log([])
  }
  return (
    <main className="sheet">
      <h1>합성 대화 검수</h1>
      <label>
        대화 유형
        <select
          value={Number(id.slice(3)) <= 22 ? id.replace('TC', 'CT') : ''}
          onChange={(e) => choose(e.target.value.replace('CT', 'TC'))}
        >
          <option disabled value="">
            복합 상황
          </option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.id} · {t.definition[0]}
            </option>
          ))}
        </select>
      </label>
      <label>
        시나리오
        <select value={id} onChange={(e) => choose(e.target.value)}>
          {scenarios.map((c) => (
            <option key={c.id}>{c.id}</option>
          ))}
        </select>
      </label>
      <p>{c.definition[0]}</p>
      <p>기대 행동 · {c.definition[1]}</p>
      <button
        onClick={() =>
          log([
            ...history,
            respond(steps[Math.min(history.length, steps.length - 1)], before),
          ])
        }
      >
        합성 입력 실행
      </button>
      <pre>
        {JSON.stringify({ initial: setup(id), results: history }, null, 2)}
      </pre>
    </main>
  )
}
