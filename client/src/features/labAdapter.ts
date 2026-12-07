import { initial, respond, type Context } from '../domain/dialogue'
import pricing from '../domain/models.json'
export const candidates = ['mock', ...Object.keys(pricing.models)]
export type Purpose =
  | 'chat'
  | 'summary'
  | 'book'
  | 'card'
  | 'bookmark'
  | 'safety'
export type Request = {
  model: string
  character: string
  scenario: string
  synthetic: true
  input: string
  purpose: Purpose
  session: string
  cards: boolean
  requestId: string
}
import type { TurnChoice } from '../domain/strategy.mjs'
export type Result = {
  sourceId?: string
  strategy?: TurnChoice
  message: string
  type: string
  policies: string[]
  variables: { id: string; value: string }[]
  card: string
  urgent: boolean
  model: string
  versions: Record<string, string>
  elapsed: number
  usage: {
    input: number | null
    output: number | null
    cached: number | null
    usd: number
    hold: number
  }
  provider: string
  fingerprint?: string
}
export type Quote = { quote: string; maxUsd: number; remainingUsd: number }
export const operator = { token: '', model: '' }
const states = new Map<string, Context>()
export function resetMock() {
  states.clear()
}
async function post<T>(path: string, body: unknown): Promise<T> {
  if (!import.meta.env.DEV)
    throw Error('공개 검수 페이지는 무료 Mock만 제공합니다.')
  const res = await fetch('/api/dialogue/' + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + operator.token,
    },
    body: JSON.stringify(body),
  })
  const value = await res.json()
  if (!res.ok) throw Error(value.error || '서버 응답 오류')
  return value
}
export function estimate(request: Request) {
  return post<Quote>('quote', request)
}
export function execute(quote: string) {
  return post<Result>('run', { quote })
}
export function runMock(r: Request, seed?: Context): Result {
  if (r.purpose !== 'chat' && r.purpose !== 'safety')
    throw Error('이 작업은 실모델 연동 검수 항목입니다.')
  const key = r.session + '/' + r.character
  if (states.get(key)?.closed)
    throw Error('종료된 대화입니다. 새 대화로 시작해 주세요.')
  const before = performance.now(),
    reply = respond(r.input, states.get(key) ?? seed ?? initial(), r.character)
  states.set(key, reply.state)
  if (states.size > 50) states.delete(states.keys().next().value!)
  return {
    sourceId: reply.sourceId,
    strategy: reply.strategy,
    message: reply.message,
    type: reply.type,
    policies: [reply.policy],
    variables: [
      {
        id: 'VAR-01',
        value:
          reply.state.flow.phase === 'opening'
            ? 'smalltalk'
            : reply.state.flow.phase,
      },
      {
        id: 'VAR-02',
        value:
          (
            {
              'CT-08': 'advice',
              'CT-09': 'vent',
              'CT-14': 'information',
              'CT-01': 'casual',
            } as Record<string, string>
          )[reply.type] ?? 'unknown',
      },
      {
        id: 'VAR-06',
        value: JSON.stringify({
          detail: reply.state.flow.detail,
          turn: reply.state.flow.topicTurn,
        }),
      },
      {
        id: 'VAR-08',
        value: reply.state.listen
          ? 'listen'
          : reply.type === 'CT-08'
            ? 'advice'
            : 'unknown',
      },
      {
        id: 'VAR-09',
        value: reply.state.noQuestions ? 'fewer_questions' : 'default',
      },
      { id: 'VAR-11', value: String(reply.type === 'CT-11') },
      { id: 'VAR-12', value: reply.state.approvedMemory ? 'relevant' : 'none' },
      {
        id: 'VAR-13',
        value: reply.state.search === 'verified' ? 'verified' : 'none',
      },
      { id: 'VAR-14', value: reply.state.safety ? 'concern' : 'unknown' },
      { id: 'VAR-19', value: JSON.stringify(reply.state.flow.recent) },
      { id: 'VAR-20', value: reply.state.closed ? 'closed' : 'active' },
      { id: 'VAR-05', value: reply.state.flow.topic || 'unknown' },
      { id: 'VAR-10', value: String(reply.state.questions) },
      { id: 'VAR-17', value: String(reply.state.quota) },
    ],
    card: 'none',
    urgent: reply.type === 'CT-17',
    model: 'mock',
    versions: reply.versions,
    elapsed: Math.round(performance.now() - before),
    usage: { input: null, output: null, cached: null, usd: 0, hold: 0 },
    provider: 'mock',
  }
}
