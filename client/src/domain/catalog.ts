export const release = '0.2.1'
export const cafes = [
  {
    id: 'CAFE-001',
    name: '고요한 서재',
    image: 'quiet',
    character: 'CHAR-001',
    owner: '서재지기',
    place: '오래된 서가와 낮은 조명',
    voice: '어서 오세요. 오늘 하루에서 떠오르는 장면이 있나요?',
  },
  {
    id: 'CAFE-002',
    name: '온기 책방',
    image: 'warm',
    character: 'CHAR-002',
    owner: '책방지기',
    place: '볕이 내려앉은 창가 자리',
    voice:
      '반가워요. 따뜻한 차 한 잔 곁에 두듯, 마음에 있는 이야기를 놓아 보세요.',
  },
  {
    id: 'CAFE-003',
    name: '바다의 페이지',
    image: 'sea',
    character: 'CHAR-003',
    owner: '페이지지기',
    place: '젊은 주인이 맞이하는 열람실',
    voice: '잘 오셨어요. 지금 어떤 이야기부터 해볼까요?',
  },
  {
    id: 'CAFE-004',
    name: '숲속의 쉼표',
    image: 'forest',
    character: 'CHAR-004',
    owner: '숲지기',
    place: '푸른 잎이 비치는 조용한 방',
    voice: '편한 자리에 앉으세요. 천천히 이야기해도 좋아요.',
  },
].map((c, i) => ({
  ...c,
  revision: 1,
  artId: 'ART-' + c.image,
  bannerId: 'BANNER-' + c.image,
  motionId: 'MOTION-STILL',
  personaId: 'PR-CHAR-00' + (i + 1),
}))
export type Cafe = (typeof cafes)[number]
export function illustration(c: Cafe) {
  return import.meta.env.BASE_URL + 'catalog/' + c.image + '.webp'
}
export const featureRevision = Object.fromEntries(
  'BASE-001 UX-001 UX-002 AUTH-001 CAFE-001 CAFE-002 CAFE-003 CAFE-004 AI-001 AI-002 AI-003 BOOK-001 BOOK-002 VIRAL-001 DATA-001 QA-001'
    .split(' ')
    .map((id) => [id, id.startsWith('AI-') ? 2 : 1]),
)
