import { useState } from 'react'
import { illustration, type Cafe } from '../domain/catalog'
export function CafeImage({
  cafe,
  eager = true,
}: {
  cafe: Cafe
  eager?: boolean
}) {
  const [failed, setFailed] = useState(false),
    [attempt, retry] = useState(0)
  return failed ? (
    <aside className="art-error" role="status">
      <p>카페 원화를 불러오지 못했어요.</p>
      <button
        onClick={() => {
          retry((n) => n + 1)
          setFailed(false)
        }}
      >
        원화 다시 불러오기
      </button>
    </aside>
  ) : (
    <img
      src={illustration(cafe) + (attempt ? '?retry=' + attempt : '')}
      loading={eager ? 'eager' : 'lazy'}
      alt={cafe.place}
      onError={() => setFailed(true)}
    />
  )
}
