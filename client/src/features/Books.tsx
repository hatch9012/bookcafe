import { useEffect, useState } from 'react'
import {
  account,
  mine,
  shelf,
  readBook,
  revise,
  removeBook,
  notes,
  moderate,
  post,
  shareURL,
} from '../domain/library'
import { measure } from '../domain/events'
import { readLocal, writeLocal } from './storage'
export function Shelf() {
  const [q, query] = useState(''),
    [topic, filter] = useState('전체')
  const list = shelf().filter(
    (b) =>
      (topic === '전체' || b.topic === topic) &&
      (b.title + ' ' + b.text).includes(q.trim()),
  )
  return (
    <main className="sheet">
      <h1>공개 책장</h1>
      <p>네 카페가 함께 읽는 책장이에요. 예시 책은 체험용으로 쓴 산문입니다.</p>
      <div className="filters">
        <label>
          책 검색
          <input
            type="search"
            value={q}
            onChange={(e) => query(e.target.value)}
            placeholder="제목이나 본문"
          />
        </label>
        <label>
          주제
          <select value={topic} onChange={(e) => filter(e.target.value)}>
            {['전체', '일상', '기억', '관계', '일'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      {list.map((b) => (
        <a className="book" key={b.id} href={'#read/' + b.id}>
          <small>
            {b.sample ? '예시 산문' : '이 기기의 공개 원고'} · {b.topic}
          </small>
          <h2>{b.title}</h2>
          <span>{b.author}</span>
        </a>
      ))}
      {!list.length && <p role="status">조건에 맞는 책이 없어요.</p>}
    </main>
  )
}
export function Stories() {
  const [memo, setMemo] = useState(() => readLocal('story')),
    [message, setMessage] = useState('')
  return (
    <main className="sheet">
      <h1>내 이야기</h1>
      <h2>내 원고</h2>
      {mine().length === 0 && (
        <p>대화를 마치고 원하는 문장을 초안으로 남겨 보세요.</p>
      )}
      {mine().map((b) => (
        <a className="book" key={b.id} href={'#edit/' + b.id}>
          {b.title} · {b.public ? '공개' : '비공개'}
        </a>
      ))}
      <label>
        오늘 남기고 싶은 문장
        <textarea value={memo} onChange={(e) => setMemo(e.target.value)} />
      </label>
      <button
        onClick={() =>
          setMessage(
            writeLocal('story', memo)
              ? '이 기기에 저장했어요.'
              : '저장 공간을 확인해 주세요.',
          )
        }
      >
        저장
      </button>
      <p role="status">{message}</p>
    </main>
  )
}
export function Editor({ id }: { id: string }) {
  const book = mine().find((b) => b.id === id)
  const [base, setBase] = useState(book),
    [title, setTitle] = useState(book?.title || ''),
    [body, setBody] = useState(book?.text || ''),
    [topic, setTopic] = useState(book?.topic || '일상'),
    [pub, setPub] = useState(false),
    [share, setShare] = useState(book?.share || false),
    [preview, show] = useState(false),
    [err, error] = useState(''),
    [deleting, setDeleting] = useState(false)
  if (!base || !book)
    return (
      <main className="sheet">
        <h1>열 수 없는 원고</h1>
        <a href="#story">내 이야기</a>
      </main>
    )
  function save(publish: boolean) {
    try {
      if (publish && !pub) throw Error('이 버전의 공개에 동의해 주세요.')
      revise(
        id,
        base!.revision,
        { title, text: body, topic },
        publish,
        publish && share,
      )
      setBase(mine().find((b) => b.id === id))
      setPub(false)
      error(publish ? '이 기기의 책장에 공개했어요.' : '비공개로 저장했어요.')
    } catch (e) {
      error(String(e))
    }
  }
  return (
    <main className="sheet">
      <h1>원고 편집</h1>
      <p>
        {book.public ? '공개 중' : '비공개 초안'} · {book.revision}판 · 이
        브라우저 체험용
      </p>
      <label>
        제목
        <input
          maxLength={100}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setPub(false)
          }}
        />
      </label>
      <label>
        본문
        <textarea
          rows={7}
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            setPub(false)
          }}
        />
      </label>
      <label>
        주제
        <select
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value)
            setPub(false)
          }}
        >
          {['일상', '기억', '관계', '일'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button onClick={() => show(!preview)}>원고 미리보기</button>
      {preview && (
        <article>
          <h2>{title}</h2>
          <p className="prose">{body}</p>
        </article>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={pub}
          onChange={(e) => setPub(e.target.checked)}
        />
        제목과 본문을 확인했으며 이 버전을 책장에 공개합니다.
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={share}
          onChange={(e) => setShare(e.target.checked)}
        />
        외부 링크 공유를 별도로 허용합니다.
      </label>
      <button className="primary" disabled={!pub} onClick={() => save(true)}>
        책장에 공개
      </button>
      <button onClick={() => save(false)}>
        {book.public ? '공개·공유 철회' : '비공개 저장'}
      </button>
      {book.public && <a href={'#read/' + id}>공개본 읽기</a>}
      <button onClick={() => setDeleting(true)}>원고 삭제</button>
      {deleting && (
        <div>
          <p>원고와 방명록을 삭제할까요?</p>
          <button
            onClick={() => {
              try {
                removeBook(id)
                location.hash = 'story'
              } catch (e) {
                error(String(e))
              }
            }}
          >
            삭제 확인
          </button>
          <button onClick={() => setDeleting(false)}>취소</button>
        </div>
      )}
      <p role="status">{err}</p>
    </main>
  )
}
export function Reader({
  id,
  external,
  login,
}: {
  id: string
  external: boolean
  login: () => void
}) {
  const book = readBook(id, external),
    user = account(),
    [text, set] = useState(''),
    [status, notice] = useState(''),
    [, refresh] = useState(0)
  useEffect(() => {
    if (book) {
      measure('book_read')
      if (external) measure('shared_link_visit')
    }
  }, [id, external, !!book])
  if (!book)
    return (
      <main className="sheet">
        <h1>책을 열 수 없어요</h1>
        <p>공개 또는 공유가 철회됐거나 이 브라우저에 없는 책입니다.</p>
        <a href="#shelf">책장으로</a>
      </main>
    )
  function update(action: () => void) {
    try {
      action()
      notice('반영했어요.')
      refresh((n) => n + 1)
    } catch (e) {
      notice(String(e))
    }
  }
  async function share(copy: boolean) {
    try {
      const url = shareURL(id)
      measure('share_click')
      if (!copy && navigator.share) {
        await navigator.share({ title: '마음의 서재', url })
      } else {
        await navigator.clipboard.writeText(url)
        notice('링크를 복사했어요.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        notice('공유하지 못했어요. 주소 또는 브라우저 권한을 확인해 주세요.')
    }
  }
  return (
    <main className="sheet">
      <a href="#shelf">← 책장</a>
      <small>
        {book.sample ? '체험용 예시 산문' : '이 기기의 공개 원고'} ·{' '}
        {book.topic}
      </small>
      <h1>{book.title}</h1>
      <p>{book.author}</p>
      <article className="prose">{book.text}</article>
      {book.share && (
        <div>
          <p>
            {book.sample
              ? '공유 링크로 누구나 이 예시를 읽을 수 있어요.'
              : '작성 원고는 현재 브라우저에만 저장돼요. 다른 기기에서는 열리지 않아요.'}
          </p>
          <button onClick={() => share(true)}>링크 복사</button>
          {!!navigator.share && (
            <button onClick={() => share(false)}>기기로 공유</button>
          )}
        </div>
      )}
      <h2>방명록</h2>
      {notes(id).map((n) => (
        <div className="note" key={n.id}>
          <small>{n.author}</small>
          <p>{n.text}</p>
          {user &&
            (user.id === n.owner ? (
              <button onClick={() => update(() => moderate(n.id, 'delete'))}>
                내 글 삭제
              </button>
            ) : (
              <>
                <button onClick={() => update(() => moderate(n.id, 'report'))}>
                  신고
                </button>
                <button onClick={() => update(() => moderate(n.id, 'block'))}>
                  작성자 차단
                </button>
              </>
            ))}
        </div>
      ))}
      {!notes(id).length && <p>아직 표시할 방명록이 없어요.</p>}
      {user ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            update(() => {
              post(id, text)
              set('')
            })
          }}
        >
          <label>
            방명록 내용
            <textarea
              value={text}
              maxLength={500}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button disabled={!text.trim()}>방명록 남기기</button>
        </form>
      ) : (
        <button onClick={login}>입장하고 방명록 남기기</button>
      )}
      <p role="status">{status}</p>
    </main>
  )
}
