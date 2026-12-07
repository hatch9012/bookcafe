// 편집 검토를 거친 출처만 등록한다. 공개 철회 시 active를 끄면 과거 턴에서도 숨긴다.
const nasa = 'https://science.nasa.gov/people/katherine-johnson/'
export const sourceCards = [
  {
    id: 'case-johnson',
    kind: '실제 사례',
    tags: ['실제사례'],
    title: '계산을 한 번 더 확인한 사람',
    text: '1962년 존 글렌의 비행 전, 캐서린 존슨은 컴퓨터의 궤도 계산을 직접 확인했어요.',
    source: 'NASA · Katherine Johnson',
    url: nasa,
    active: true,
  },
  {
    id: 'quote-johnson',
    kind: '인물의 말',
    tags: ['명언', '유명인'],
    title: '캐서린 존슨의 말',
    text: '“Do your best. But like it!”',
    source: 'NASA · 캐서린 존슨 인터뷰 원문',
    url: nasa,
    active: true,
  },
  {
    id: 'book-alice',
    kind: '책 속 이야기',
    tags: ['책속', '책추천'],
    title: '앨리스와 흰 토끼',
    text: '무료해하던 앨리스 앞을 흰 토끼가 지나갑니다. 호기심이 이야기를 움직이는 첫 장면이에요.',
    source: 'Lewis Carroll · 1장 원문',
    url: 'https://www.gutenberg.org/files/11/11-h/11-h.htm',
    active: true,
  },
  {
    id: 'resource-library',
    kind: '생활 지원',
    tags: ['도서관'],
    title: '읽고 싶은 자료 찾기',
    text: '국립중앙도서관에서 자료를 검색할 수 있어요.',
    source: '국립중앙도서관',
    url: 'https://www.nl.go.kr/',
    active: true,
  },
  {
    id: 'cafe-prose',
    kind: '북카페 창작',
    tags: ['북카페', '산문'],
    title: '비가 그친 자리',
    text: '북카페가 준비한 짧은 창작 산문이에요.',
    source: '북카페 예시 책장',
    url: '#read/sample-1',
    active: true,
  },
]
export function sourceCard(id?: string) {
  return sourceCards.find((c) => c.id === id && c.active && c.source && c.url)
}
export function matchSource(input: string) {
  const s = input.replace(/\s+/g, '')
  return sourceCards.find(
    (c) => sourceCard(c.id) && c.tags.some((t) => s.includes(t)),
  )
}
