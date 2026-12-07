import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cafes, type Cafe } from '../domain/catalog'
import { CafeImage } from './CafeImage'
import { signIn } from '../domain/library'
import { measure } from '../domain/events'
export function Entry({
  cafe,
  select,
  enter,
}: {
  cafe: Cafe
  select: (c: Cafe) => void
  enter: () => void
}) {
  const track = useRef<HTMLDivElement>(null),
    index = cafes.indexOf(cafe)
  function move(i: number, behavior: ScrollBehavior = 'smooth') {
    const el = track.current,
      card = el?.children[i] as HTMLElement
    if (el && card)
      el.scrollTo({
        left: card.offsetLeft - (el.children[0] as HTMLElement).offsetLeft,
        behavior: matchMedia('(prefers-reduced-motion:reduce)').matches
          ? 'instant'
          : behavior,
      })
  }
  useLayoutEffect(() => {
    move(index, 'instant')
  }, [])
  return (
    <>
      <header className="mast">
        <b>마음의 서재</b>
        <a href="#shelf">공개 책장 ↗</a>
      </header>
      <main className="entry">
        <h1>
          오늘은 어느 카페에
          <br />
          머물고 싶으세요?
        </h1>
        <div
          className="track"
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget,
              step =
                (el.children[1] as HTMLElement).offsetLeft -
                (el.children[0] as HTMLElement).offsetLeft
            const c =
              cafes[Math.min(3, Math.max(0, Math.round(el.scrollLeft / step)))]
            if (c !== cafe) select(c)
          }}
        >
          {cafes.map((c, i) => (
            <article className="poster" key={c.id} aria-label={c.name}>
              <CafeImage cafe={c} eager={i === 0 || i === index} />
              <div>
                <small>{c.place}</small>
                <h2>{c.name}</h2>
              </div>
            </article>
          ))}
        </div>
        <div className="pager">
          <button
            aria-label="이전 카페"
            disabled={!index}
            onClick={() => move(index - 1)}
          >
            ‹
          </button>
          <div>
            {cafes.map((c, i) => (
              <button
                aria-label={c.name + ' 선택'}
                aria-pressed={i === index}
                key={c.id}
                onClick={() => move(i)}
              >
                <i />
              </button>
            ))}
          </div>
          <button
            aria-label="다음 카페"
            disabled={index === 3}
            onClick={() => move(index + 1)}
          >
            ›
          </button>
        </div>
        <p>AI 주인과 마음을 나누고, 다른 손님의 이야기를 책으로 만나는 곳.</p>
        <button className="primary" onClick={enter}>
          무료로 이야기 시작하기
        </button>
        <a className="under" href="#shelf">
          가입 없이 공개 책 읽기
        </a>
      </main>
    </>
  )
}
export function Auth({
  finish,
  cancel,
}: {
  finish: () => void
  cancel: () => void
}) {
  const [nick, set] = useState(''),
    [agree, consent] = useState(false),
    [err, error] = useState('')
  useEffect(() => {
    measure('auth_start')
  }, [])
  return (
    <main className="sheet">
      <h1>서재 입장</h1>
      <p>
        카카오·Google 로그인은 준비 중이에요. 여기서는 이 브라우저의 체험
        프로필로 입장해요.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            signIn(nick, agree)
            measure('auth_success')
            finish()
          } catch {
            measure('auth_fail')
            error(
              '입장 정보를 저장하지 못했어요. 브라우저 저장 공간과 닉네임을 확인해 주세요.',
            )
          }
        }}
      >
        <label>
          익명 닉네임
          <input
            required
            maxLength={20}
            value={nick}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label className="check">
          <input
            required
            type="checkbox"
            checked={agree}
            onChange={(e) => consent(e.target.checked)}
          />
          체험 조건에 동의합니다. 닉네임과 원고·방명록은 이 브라우저에
          저장됩니다. 실제 개인정보는 입력하지 마세요.
        </label>
        <button className="primary">체험 입장</button>
      </form>
      <button onClick={cancel}>취소하고 돌아가기</button>
      {err && <p role="alert">{err}</p>}
      <a href="#shelf">비회원으로 책 읽기</a>
    </main>
  )
}
