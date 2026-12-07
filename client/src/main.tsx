import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import { cafes } from './domain/catalog'
import { account, signOut } from './domain/library'
import { forget } from './domain/dialogue'
import { measure } from './domain/events'
import { readLocal, writeLocal } from './features/storage'
import { Entry, Auth } from './features/Entry'
import { CafeImage } from './features/CafeImage'
import { Chat } from './features/Chat'
import { Editor, Reader, Shelf, Stories } from './features/Books'
import './service.css'
import {operator} from './features/labAdapter'
const Live=import.meta.env.DEV?lazy(()=>import('./features/LiveChat').then(m=>({default:m.LiveChat}))):null
const Lab = import.meta.env.DEV ? lazy(() => import('./features/Lab')) : null
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="sheet">
        <h1>자료를 열지 못했어요</h1>
        <p>브라우저의 저장 공간 설정을 확인하고 다시 시도해 주세요.</p>
        <button onClick={() => this.setState({ failed: false })}>
          다시 시도
        </button>
        <a href="#entry">입구로</a>
      </main>
    ) : (
      this.props.children
    )
  }
}
const current = () => location.hash.slice(1) || 'entry'
const nav = (p: string) => {
  location.hash = p
}
function App() {
  const [route, setRoute] = useState(current),
    [, redraw] = useState(0)
  const [cafe, select] = useState(
    () => cafes.find((c) => c.id === readLocal('cafe')) || cafes[0],
  )
  const [travel, setTravel] = useState('')
  useEffect(() => {
    if (!travel) return
    const timer = setTimeout(() => {
      nav(travel)
      setTravel('')
    }, 360)
    return () => clearTimeout(timer)
  }, [travel])
  const [still, motion] = useState(() => readLocal('still') === 'true')
  useEffect(() => {
    const changed = () => {
      setRoute(current())
      window.scrollTo(0, 0)
    }
    const sync = () => redraw((n) => n + 1)
    window.addEventListener('hashchange', changed)
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    if (readLocal('visited')) measure('return_visit')
    writeLocal('visited', '1')
    return () => {
      window.removeEventListener('hashchange', changed)
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  const [page, param] = route.split('/'),
    user = account()
  useEffect(() => {
    if (page === 'entry') measure('entry_view')
  }, [page])
  const requires = ['home', 'talk', 'story', 'edit', 'cafe'].includes(page)
  function login(next: string) {
    nav('auth/' + encodeURIComponent(next))
  }
  let target = route
  if (page === 'auth') {
    try {
      target = decodeURIComponent(param || 'home')
    } catch {
      target = 'home'
    }
  }
  const auth = page === 'auth' || (requires && !user)
  const plain = page === 'entry' || auth
  let content
  if (auth)
    content = (
      <Auth
        finish={() => {
          if (page === 'auth') nav(target)
          else redraw((n) => n + 1)
        }}
        cancel={() => nav(/^(shared|read)\//.test(target) ? target : 'entry')}
      />
    )
  else if (page === 'entry')
    content = (
      <Entry
        cafe={cafe}
        select={(c) => {
          select(c)
          writeLocal('cafe', c.id)
          measure('cafe_select')
        }}
        enter={() => (user ? nav('home') : login('home'))}
      />
    )
  else if (page === 'home')
    content = (
      <main
        className={'room ' + travel}
        onClick={(e) => {
          const a = (e.target as HTMLElement).closest('a')
          if (
            !a ||
            still ||
            matchMedia('(prefers-reduced-motion:reduce)').matches
          )
            return
          e.preventDefault()
          setTravel(a.hash.slice(1))
        }}
      >
        <div className="roomart">
          <CafeImage cafe={cafe} />
        </div>
        <div className="roomcopy">
          <small>{cafe.place}</small>
          <h1>{cafe.name}</h1>
          <p>{cafe.voice}</p>
          <a className="primary" href="#talk">
            주인과 이야기하기
          </a>
          <a className="secondary" href="#shelf">
            다른 손님의 책 읽기
          </a>
        </div>
      </main>
    )
  else if (page === 'talk') content = Live&&operator.model?<Suspense fallback={'준비 중…'}><Live cafe={cafe}/></Suspense>:<Chat cafe={cafe} />
  else if (page === 'shelf') content = <Shelf />
  else if (page === 'story') content = <Stories />
  else if (page === 'shared' || page === 'read')
    content = (
      <Reader
        id={
          page === 'read' && /^[01]$/.test(param)
            ? 'sample-' + (Number(param) + 1)
            : param
        }
        external={page === 'shared'}
        login={() => login(route)}
      />
    )
  else if (page === 'edit') content = <Editor id={param} />
  else if (page === 'cafe')
    content = (
      <main className="sheet">
        <h1>마이카페</h1>
        <p>
          {user!.nick} · {cafe.name}
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={still}
            onChange={(e) => {
              motion(e.target.checked)
              writeLocal('still', String(e.target.checked))
            }}
          />
          카페 움직임 줄이기
        </label>
        <a href="#entry">다른 카페 고르기</a>
        <button
          onClick={() => {
            forget(user!.id);operator.token='';operator.model=''
            signOut()
            nav('entry')
          }}
        >
          체험 종료
        </button>
      </main>
    )
  else if (page === 'lab' && Lab)
    content = (
      <Suspense fallback="불러오는 중…">
        <Lab />
      </Suspense>
    )
  else
    content = (
      <main className="sheet">
        <h1>페이지를 찾을 수 없어요</h1>
        <a href="#entry">입구로</a>
      </main>
    )
  return (
    <div className={'shell ' + (still ? 'still' : '')}>
      {!plain && (
        <header className="mast">
          <a href="#entry">마음의 서재</a>
          <span>{cafe.name}</span>
        </header>
      )}
      <Boundary key={route}>{content}</Boundary>
      {!plain && (
        <nav>
          {Object.entries({
            home: '홈',
            shelf: '책장',
            story: '내 이야기',
            cafe: '마이카페',
          }).map(([key, label]) => (
            <a
              key={key}
              href={'#' + key}
              aria-current={
                key === page ||
                (key === 'shelf' && ['read', 'shared'].includes(page))
                  ? 'page'
                  : undefined
              }
            >
              {label}
            </a>
          ))}
        </nav>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <App />
  </Boundary>,
)
