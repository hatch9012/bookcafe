import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Scene} from './scene/Scene'
import {books,conversations} from './features/content'
import {readLocal,writeLocal} from './features/storage'
import './ui.css'
import './art-ui.css'
import type {CSSProperties} from 'react'

const tabs = {home:'홈',shelf:'책장',story:'내 이야기',cafe:'마이카페'}
function route() {
  const [page,id] = location.hash.slice(1).split('/')
  if(page==='read' && books[Number(id)] && /^\d+$/.test(id)) return {page,book:books[Number(id)]}
  return {page:Object.hasOwn(tabs,page)||['talk','inbox'].includes(page)?page:'home',book:books[0]}
}
function App() {
  const [{page,book},setRoute] = useState(route)
  const [reply,setReply] = useState('')
  const [story,setStory] = useState(()=>readLocal('story'))
  const [still,setStill] = useState(()=>readLocal('still')==='true')
  const [notice,setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    function changed(){setRoute(route());setReply('');setNotice('')}
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[])
  useEffect(()=>{heading.current?.focus({preventScroll:true})},[page])
  const [ui,setUi] = useState('ui/rain/')
  const [reduced,setReduced] = useState(false)
  useEffect(()=>{
    const pref=matchMedia('(prefers-reduced-motion: reduce)')
    const changed=()=>setReduced(pref.matches)
    changed();pref.addEventListener('change',changed)
    fetch(import.meta.env.BASE_URL+'cafe.json').then(r=>r.json()).then(c=>setUi(c.ui)).catch(()=>{})
    return ()=>pref.removeEventListener('change',changed)
  },[])
  const artStyle=Object.fromEntries(['header','actions','nav'].map(name=>['--'+name,'url("'+import.meta.env.BASE_URL+ui+name+'.webp")'])) as CSSProperties
  const active = page==='read'?'shelf':page==='talk'?'home':page
  const title = page==='inbox'?'알림':page==='home'?'북카페':page==='talk'?'카페 주인':page==='read'?book.title:tabs[page as keyof typeof tabs]
  return <div className="app" style={artStyle}><header><a href="#home" aria-label="비 오는 책카페">비 오는 책카페</a><a href="#inbox" aria-label="알림">알림</a><a href="#cafe" aria-label="프로필">프로필</a></header>
    <main><Scene view={page} still={still||reduced}/><section className={'panel '+(page==='home'?'home-panel':'')} key={page}>
      <h1 tabIndex={-1} ref={heading}>{title}</h1>
      {page==='inbox' && <p>아직 도착한 알림이 없어요.</p>}
      {page==='home' && <div className="choices art"><a href="#talk"><span>주인과 이야기하기</span></a><a href="#shelf"><span>다른 손님의 책 읽기</span></a></div>}
      {page==='talk' && <><p aria-live="polite">{reply||'어서 오세요. 오늘은 어떤 마음으로 들르셨나요?'}</p><div className="choices">{conversations.map(c=><button key={c.prompt} onClick={()=>setReply(c.reply)}>{c.prompt}</button>)}<a href="#shelf">책장 둘러보기</a></div></>}
      {page==='shelf' && <div className="choices">{books.map((b,i)=><a key={b.title} href={'#read/'+i}>{b.title}<small>{b.author}</small></a>)}</div>}
      {page==='read' && <article><small>{book.author}</small>{book.text.map(t=><p key={t}>{t}</p>)}<a href="#shelf">책장으로</a></article>}
      {page==='story' && <><label htmlFor="story">오늘 남기고 싶은 문장</label><textarea id="story" value={story} onChange={e=>{setStory(e.target.value);setNotice('')}}/><button onClick={()=>setNotice(writeLocal('story',story)?'이 기기에 저장했어요.':'저장 공간을 사용할 수 없습니다.')}>저장</button></>}
      {page==='cafe' && <label className="setting"><input type="checkbox" checked={still} onChange={e=>{setStill(e.target.checked);if(!writeLocal('still',String(e.target.checked)))setNotice('현재 화면에만 적용했어요.')}}/>카페 움직임 줄이기</label>}
      {notice&&<p role="status">{notice}</p>}
    </section></main><nav className={page==='home'?'art':''} aria-label="하단 메뉴">{Object.entries(tabs).map(([key,label])=><a key={key} href={'#'+key} aria-current={active===key?'page':undefined}><span>{label}</span></a>)}</nav></div>
}
createRoot(document.getElementById('root')!).render(<App/>)
