import { useState } from 'react'
import type { Cafe } from '../domain/catalog'
import {
  estimate,
  execute,
  operator,
  type Quote,
  type Result,
} from './labAdapter'
export function LiveChat({ cafe }: { cafe: Cafe }) {
  const [session] = useState(() => crypto.randomUUID()),
    [input, setInput] = useState(''),
    [q, quote] = useState<Quote | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [cards, allow] = useState(false),
    [rows, add] = useState<{ input: string; result: Result }[]>([])
  async function send() {
    if (busy || !input.trim()) return
    setBusy(true)
    setNotice('')
    try {
      if (!q) {
        quote(
          await estimate({
            scenario: 'free',
            synthetic: true,
            model: operator.model,
            character: cafe.character,
            input,
            session,
            purpose: 'chat',
            cards,
            requestId: crypto.randomUUID(),
          }),
        )
        return
      }
      const result = await execute(q.quote)
      add([...rows, { input, result }])
      setInput('')
      quote(null)
    } catch (e) {
      setNotice(String(e))
      quote(null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="chat">
      <h1>{cafe.owner}와 대화</h1>
      <small>개발자 실모델 검수 · {operator.model}</small>
      <p>{cafe.voice}</p>
      <details>
        <summary>긴급 지원</summary>
        <a href="tel:119">한국 응급 구조 요청 · 119</a>
      </details>
      <div className="thread" role="log">
        {rows.map(({ input, result }, i) => (
          <div key={i}>
            <p className="own">{input}</p>
            <p>{result.message}</p>
            {result.urgent ? (
              <a href="tel:119">한국 응급 구조 요청</a>
            ) : (
              result.card !== 'none' && (
                <a href={'#read/' + result.card}>예시 이야기 카드 읽기</a>
              )
            )}
          </div>
        ))}
      </div>
      <label>
        합성 검수 메시지
        <textarea
          disabled={busy}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            quote(null)
          }}
        />
      </label>
      <label className="check">
        <input
          disabled={busy}
          type="checkbox"
          checked={cards}
          onChange={(e) => {
            allow(e.target.checked)
            quote(null)
          }}
        />
        관련 예시 카드 추천 허용
      </label>
      {q && (
        <p>
          이번 호출의 보수적 예약 상한 US${q.maxUsd.toFixed(5)}. 전송하면
          공급자에게 합성 대화가 전달됩니다.
        </p>
      )}
      <button disabled={busy || !input.trim()} onClick={send}>
        {q ? '견적 확인 후 전송' : '호출 견적 확인'}
      </button>
      <p role="status">{notice}</p>
      <a href="#lab">검수실로</a>
    </main>
  )
}
