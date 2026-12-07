import { books as samples } from '../features/content'
import { measure } from './events'
export type Account = { id: string; nick: string }
export type Book = {
  id: string
  owner: string
  author: string
  title: string
  text: string
  topic: string
  public: boolean
  share: boolean
  revision: number
  sample: boolean
}
type Note = {
  id: string
  book: string
  owner: string
  author: string
  text: string
  at: number
}
type DB = {
  books: Book[]
  notes: Note[]
  reports: { by: string; note: string; status: 'pending' }[]
  blocked: { by: string; owner: string }[]
}
const dbKey = 'bookcafe.demo.library.v1'
const fixtures: Book[] = samples.map((s, i) => ({
  id: 'sample-' + (i + 1),
  owner: 'fixture-' + i,
  author: s.author,
  title: s.title,
  text: s.text.join('\n\n'),
  topic: i ? '기억' : '일상',
  public: true,
  share: true,
  revision: 1,
  sample: true,
}))
function db(): DB {
  const raw = localStorage.getItem(dbKey)
  const data: DB = raw
    ? JSON.parse(raw)
    : {
        books: [],
        notes: [
          {
            id: 'fixture-note',
            book: 'sample-2',
            owner: 'fixture-guest',
            author: '예시 손님',
            text: '기차표를 책갈피로 남긴 장면이 기억에 남아요.',
            at: 0,
          },
        ],
        blocked: [],
        reports: [],
      }
  if (
    ![data.books, data.notes, data.blocked, data.reports].every(Array.isArray)
  )
    throw Error('책장을 읽지 못했어요.')
  return data
}
export function account(): Account | null {
  const raw = sessionStorage.getItem('bookcafe.demo.login')
  return raw ? JSON.parse(raw) : null
}
export function signIn(nick: string, consent: boolean) {
  if (!consent || !nick.trim() || nick.trim().length > 20)
    throw Error('닉네임과 체험 동의를 확인해 주세요.')
  const id = localStorage.getItem('bookcafe.demo.device') || crypto.randomUUID()
  localStorage.setItem('bookcafe.demo.device', id)
  sessionStorage.setItem(
    'bookcafe.demo.login',
    JSON.stringify({ id, nick: nick.trim() }),
  )
}
export function signOut() {
  sessionStorage.removeItem('bookcafe.demo.login')
}
function member() {
  const user = account()
  if (!user) throw Error('체험 입장이 필요해요.')
  return user
}
function save(data: DB) {
  localStorage.setItem(dbKey, JSON.stringify(data))
}
export function shelf() {
  return [...fixtures, ...db().books.filter((b) => b.public)]
}
export function readBook(id: string, external = false) {
  return shelf().find((b) => b.id === id && (!external || b.share))
}
export function mine() {
  const user = member()
  return db().books.filter((b) => b.owner === user.id)
}
export function draft(text: string, consent: boolean) {
  const user = member()
  if (!consent || !text.trim()) throw Error('초안 생성 동의와 대화가 필요해요.')
  const book: Book = {
    id: crypto.randomUUID(),
    owner: user.id,
    author: user.nick,
    title: '제목 없는 원고',
    text,
    topic: '일상',
    public: false,
    share: false,
    sample: false,
    revision: 1,
  }
  const data = db()
  data.books.push(book)
  save(data)
  measure('book_draft_created', book.id)
  return book.id
}
export function revise(
  id: string,
  revision: number,
  patch: Pick<Book, 'title' | 'text' | 'topic'>,
  publish: boolean,
  allowShare: boolean,
) {
  const user = member(),
    data = db(),
    b = data.books.find((b) => b.id === id && b.owner === user.id)
  if (!b || b.revision !== revision)
    throw Error('원고가 변경됐어요. 다시 열어 주세요.')
  if (!patch.title.trim() || !patch.text.trim())
    throw Error('제목과 본문을 입력해 주세요.')
  Object.assign(b, {
    title: patch.title.trim(),
    text: patch.text.trim(),
    topic: patch.topic,
    public: publish,
    share: publish && allowShare,
    revision: revision + 1,
  })
  save(data)
  if (publish) measure('book_publish', id + '-' + b.revision)
}
export function removeBook(id: string) {
  const user = member(),
    data = db()
  if (!data.books.some((b) => b.id === id && b.owner === user.id))
    throw Error('삭제 권한이 없어요.')
  data.books = data.books.filter((b) => b.id !== id)
  data.notes = data.notes.filter((n) => n.book !== id)
  save(data)
}
export function notes(id: string) {
  if (!readBook(id)) return []
  const data = db(),
    by = account()?.id
  return data.notes.filter(
    (n) =>
      n.book === id &&
      !data.blocked.some((b) => b.by === by && b.owner === n.owner) &&
      !data.reports.some((r) => r.by === by && r.note === n.id),
  )
}
export function post(id: string, text: string) {
  const user = member(),
    data = db()
  if (!readBook(id) || !text.trim() || text.length > 500)
    throw Error('공개된 책에 1~500자로 작성해 주세요.')
  if (data.notes.some((n) => n.owner === user.id && Date.now() - n.at < 3000))
    throw Error('잠시 뒤에 다시 남겨 주세요.')
  const note = {
    id: crypto.randomUUID(),
    book: id,
    owner: user.id,
    author: user.nick,
    text: text.trim(),
    at: Date.now(),
  }
  data.notes.push(note)
  save(data)
  measure('guestbook_submit', note.id)
}
export function moderate(id: string, action: 'delete' | 'report' | 'block') {
  const user = member(),
    data = db(),
    n = data.notes.find((n) => n.id === id)
  if (!n || !readBook(n.book)) throw Error('방명록을 확인할 수 없어요.')
  if (action === 'delete') {
    if (n.owner !== user.id) throw Error('삭제 권한이 없어요.')
    data.notes = data.notes.filter((o) => o.id !== id)
  } else if (action === 'block')
    data.blocked.push({ by: user.id, owner: n.owner })
  else data.reports.push({ by: user.id, note: id, status: 'pending' })
  save(data)
}
export function shareURL(id: string) {
  if (!readBook(id, true)) throw Error('공유 허용이 철회됐어요.')
  const url = new URL(location.href)
  url.search = ''
  url.hash = 'shared/' + id
  return url.href
}
