import { useEffect, useRef, useState } from 'react'
import { illustration, type Cafe } from '../domain/catalog'
import { deliver, session, initial } from '../domain/dialogue'
import { account, draft, shelf } from '../domain/library'
import { sourceCard } from '../domain/sourceCards'
import { measure } from '../domain/events'
export function Chat({ cafe }: { cafe: Cafe }) {
  const user = account()!,
    s = session(user.id, cafe.character)
  const [input, set] = useState(''),
    [busy, pending] = useState(false),
    [status, notice] = useState(''),
    [agree, consent] = useState(false)
  const [hideCards, setHideCards] = useState(s.state.hideStoryCards)
  const [shown, show] = useState(40)
  const controller = useRef<AbortController | null>(null),
    key = useRef(''),
    out = useRef<HTMLDivElement>(null)
  useEffect(() => {
    measure('chat_start')
    return () => controller.current?.abort()
  }, [])
  useEffect(() => {
    if (out.current && s.turns.length)
      out.current.scrollTop = out.current.scrollHeight
  }, [s.turns.length, busy])
  async function send() {
    if (controller.current || !input.trim()) return
    const abort = new AbortController()
    controller.current = abort
    pending(true)
    notice('')
    if (!key.current) key.current = crypto.randomUUID()
    try {
      await deliver(
        s,
        user.id,
        key.current,
        input.trim(),
        abort.signal,
        (topic) =>
          shelf().find(
            (book) =>
              book.public &&
              !book.sample &&
              book.owner !== user.id &&
              (!topic ||
                [book.topic, book.title, book.text].some((value) =>
                  value.includes(topic),
                )),
          )?.id,
      )
      key.current = ''
      setHideCards(s.state.hideStoryCards)
      set('')
    } catch (e) {
      notice(
        abort.signal.aborted
          ? '전송을 멈췄어요. 입력은 그대로 있어요.'
          : String(e),
      )
    } finally {
      pending(false)
      controller.current = null
    }
  }
  const safe = s.turns.at(-1)?.reply.type === 'CT-17'
  return (
    <main className="chat">
      <header className="chathead">
        <img alt={cafe.place} src={illustration(cafe)} />
        <div>
          <small>AI 주인 · 규칙 기반 체험 (LLM 미연결)</small>
          <h1>{cafe.owner}와 대화</h1>
        </div>
      </header>
      <div className="thread" ref={out} role="log">
        {!s.turns.length && (
          <section className="first-visit" aria-label="처음 방문 안내">
            <strong>어서 오세요. 잠시 쉬어 가세요.</strong>
            <p>
              저는 {cafe.name}의 AI 주인이에요. 일상을 나누거나 제가 들려주는
              짧은 이야기를 들을 수 있어요.
            </p>
            <small>
              체험 대화는 이 탭에서만 보이며 새로고침하면 지워져요. 책으로
              공개하려면 별도 동의가 필요해요.
            </small>
            <div>
              {[
                '오늘 있었던 일',
                '짧은 이야기 들려줘',
                '주인 생각이 궁금해요',
              ].map((topic) => (
                <button
                  key={topic}
                  onClick={() => {
                    set(topic)
                    document.getElementById('chat-input')?.focus()
                  }}
                >
                  {topic}
                </button>
              ))}
            </div>
            <a href="#shelf">책 읽기</a> · <a href="#entry">카페 둘러보기</a>
          </section>
        )}
        {s.turns.length > shown && (
          <button onClick={() => show((n) => n + 40)}>이전 대화 더 보기</button>
        )}
        {s.turns.slice(-shown).map((t) => (
          <div key={t.key}>
            <p className="own">{t.input}</p>
            <p>{t.reply.message}</p>
            {!safe &&
              !s.state.hideStoryCards &&
              sourceCard(t.reply.sourceId) && (
                <aside>
                  <p>{sourceCard(t.reply.sourceId)!.text}</p>
                  <a href={sourceCard(t.reply.sourceId)!.url} rel="noreferrer">
                    {sourceCard(t.reply.sourceId)!.source}
                  </a>
                </aside>
              )}
            {t.reply.storyId && !safe && !s.state.hideStoryCards && (
              <a href={'#read/' + encodeURIComponent(t.reply.storyId)}>
                추천된 공개 이야기 읽기
              </a>
            )}
          </div>
        ))}
        {busy && <p>답변을 준비하고 있어요…</p>}
      </div>
      {s.state.closed &&
        !safe &&
        s.state.flow.detail &&
        !s.state.noBook &&
        !s.state.hideStoryCards && (
          <details>
            <summary>오늘의 책갈피</summary>
            <p>내가 남긴 한 문장 · {s.state.flow.detail}</p>
          </details>
        )}
      {safe && (
        <a className="urgent" href="tel:119">
          한국 응급 구조 요청 · 119
        </a>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <label>
          내 메시지
          <textarea
            id="chat-input"
            maxLength={4000}
            rows={2}
            value={input}
            disabled={busy}
            onChange={(e) => {
              key.current = ''
              set(e.target.value)
            }}
          />
        </label>
        {busy ? (
          <button
            key="stop"
            type="button"
            onClick={(e) => {
              e.preventDefault()
              controller.current?.abort()
            }}
          >
            전송 중지
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            className="primary"
            disabled={!input.trim() || s.state.closed}
          >
            {status ? '다시 전송' : '전송'}
          </button>
        )}
      </form>
      <a href="#home">대화에서 나가기</a>
      {status && <p role="status">{status}</p>}
      <details>
        <summary>대화 관리</summary>
        <p>대화는 이 탭에만 남으며 새로고침하면 지워집니다.</p>
        <label className="check">
          <input
            type="checkbox"
            disabled={busy}
            checked={hideCards}
            onChange={(e) => {
              s.state.hideStoryCards = e.target.checked
              s.state.social.cardsDeclined = e.target.checked
              setHideCards(e.target.checked)
            }}
          />
          이 대화에서 이야기 추천 받지 않기
        </label>
        <button
          disabled={busy}
          onClick={() => {
            s.turns.length = 0
            s.state = initial()
            setHideCards(false)
            set('')
            notice('대화 기록을 지웠어요.')
          }}
        >
          대화 기록 지우기
        </button>
        <a href="tel:119">한국 응급 구조 요청 · 119</a>
        <a href="#home">카페로 돌아가기</a>
      </details>
      {!!s.turns.length && !safe && !s.state.noBook && (
        <details>
          <summary>책으로 남기기</summary>
          <label className="check">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => consent(e.target.checked)}
            />
            내가 쓴 문장을 이 기기에 비공개 초안으로 저장하는 데 동의합니다.
          </label>
          <button
            disabled={!agree || busy}
            onClick={() => {
              try {
                location.hash =
                  'edit/' +
                  draft(s.turns.map((t) => t.input).join('\n\n'), agree)
              } catch (e) {
                notice(String(e))
              }
            }}
          >
            비공개 초안 만들기
          </button>
        </details>
      )}
    </main>
  )
}
