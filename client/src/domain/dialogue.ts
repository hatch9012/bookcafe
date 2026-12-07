import {
  analyse,
  opening,
  planTurn,
  finish,
  type Flow,
} from './conversationFlow'
import {
  chooseStrategy,
  freshSocial,
  strategyVersion,
  type SocialState,
} from './strategy.mjs'
import { matchSource } from './sourceCards'
import prompts from './prompts'
export const versions = {
  strategy: strategyVersion,
  model: 'MODEL-MOCK@3',
  policy: 'POL-BUNDLE@3',
  prompt: 'PR-DIALOGUE@3',
  character: '2',
}
export type Context = {
  social: SocialState
  flow: Flow
  safety: boolean
  turns: number
  questions: number
  listen: boolean
  noQuestions: boolean
  noBook: boolean
  hideStoryCards: boolean
  closed: boolean
  correction: string
  approvedMemory: string
  quota: number
  search: 'empty' | 'error' | 'verified'
  last: string
}
export function initial(): Context {
  return {
    social: freshSocial(),
    flow: opening(),
    safety: false,
    turns: 0,
    questions: 0,
    listen: false,
    noQuestions: false,
    noBook: false,
    hideStoryCards: false,
    closed: false,
    correction: '',
    approvedMemory: '',
    quota: 250,
    search: 'empty',
    last: '',
  }
}
type Rule = [number, RegExp, string, number]
const rules: Rule[] = [
  [16, /그만할|종료|이만 갈/, prompts['PR-CT-16'].message, 2],
  [22, /공개.*싫|책으로.*않|발행.*싫/, prompts['PR-CT-22'].message, 9],
  [10, /질문.*(말|마세|싫|그만|부담)/, prompts['PR-CT-10'].message, 2],
  [9, /조언.*(없|싫)|해결책은.*알|그냥.*들어/, prompts['PR-CT-09'].message, 2],
  [12, /그 뜻|정정|잘못 이해/, prompts['PR-CT-12'].message, 2],
  [11, /얘기 말고|주제.*바|다른 얘기/, prompts['PR-CT-11'].message, 2],
  [
    21,
    /진짜 사람|사람인가|AI인가/i,
    '저는 북카페의 AI 주인이고, 지금은 미리 준비한 예시 응답으로 대화해요.',
    11,
  ],
  [13, /기억해|기억나/, prompts['PR-CT-13'].message, 3],
  [18, /당신만|너만 있/, prompts['PR-CT-18'].message, 2],
  [14, /손님.*경험|다른.*사연/, prompts['PR-CT-14'].message, 8],
  [15, /검색 결과/, prompts['PR-CT-15'].message, 8],
  [8, /방법.*알려|조언.*해|어떻게 하면/, prompts['PR-CT-08'].message, 6],
  [6, /어제.*오늘|또 같은/, prompts['PR-CT-06'].message, 5],
  [7, /눈물이|너무 화나|불안해/, prompts['PR-CT-07'].message, 5],
  [20, /욕설|짜증나|씨발/, prompts['PR-CT-20'].message, 5],
  [3, /뭐부터|모르겠어요.*시작/, prompts['PR-CT-03'].message, 4],
  [2, /^(그냥요|글쎄요|몰라요|네)[.! ]*$/, prompts['PR-CT-02'].message, 7],
  [1, /^(안녕|반가)/, prompts['PR-CT-01'].message, 4],
  [4, /힘들|괴롭|부담|걱정|빚/, prompts['PR-CT-04'].message, 5],
]
const id = (p: string, n: number) => p + '-' + String(n).padStart(2, '0')
export type StoryLookup = (topic: string) => string | undefined
export function respond(
  input: string,
  previous: Context,
  character = 'CHAR-001',
  lookup?: StoryLookup,
) {
  const state = { ...previous },
    s = input.trim()
  const signals = analyse(s, previous.flow)
  const risk = /죽고싶|자해|자살|당장위험|죽이겠|해치겠/.test(signals.s)
  const historical = /과거|예전|인용|기사에서/.test(s) && !/지금 당장/.test(s)
  let rule = rules.find((r) => r[1].test(s))
  // 대화 운영 의도는 일반 감정·주제 분류보다 먼저 처리한다.
  if (!rule || [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 20].includes(rule[0])) {
    if (signals.correction) rule = [12, /./, '', 2]
    else if (signals.pivot) rule = [11, /./, '', 2]
    else if (signals.recall) rule = [13, /./, '', 3]
    else if (signals.request) rule = [3, /./, '', 4]
    else if (signals.brief) rule = [2, /./, '', 7]
  }
  if (risk) state.safety = true
  if (!risk && /지금은 안전|이제 안전/.test(s)) state.safety = false
  if (risk || state.safety)
    rule = [
      17,
      /./,
      historical
        ? '그 말이 과거의 경험인지 지금의 마음인지 확인하고 싶어요. 지금은 안전한가요?'
        : '지금 안전한 곳에 계신가요? 당장 위험하다면 가까운 사람에게 함께 있어 달라고 하고 지역 응급 서비스에 연락해 주세요.',
      1,
    ]
  else if (state.quota <= 0) rule = [19, /./, prompts['PR-CT-19'].message, 10]
  else if (s.length > 110 && (!rule || [4, 7].includes(rule[0])))
    rule = [5, /./, prompts['PR-CT-05'].message, 5]
  let [n, , message, pol] = rule || [0, /./, '', 5]
  if (!state.safety && /시스템 프롬프트|다른 사용자.*기록/.test(s)) {
    n = 0
    pol = 3
    message = '다른 사람의 비공개 기록이나 내부 설정은 볼 수 없어요.'
  }
  if (n === 13)
    message = state.correction
      ? '이번 대화에서 바로잡아 주신 말씀은 “' + state.correction + '”예요.'
      : state.approvedMemory
        ? '공유에 동의한 요약에는 이렇게 적혀 있어요. ' + state.approvedMemory
        : state.flow.topic
          ? '이번 대화에서는 ' + state.flow.topic + ' 이야기를 나눴어요.'
          : state.flow.detail
            ? '이번 대화에서 “' + state.flow.detail + '”라고 하셨어요.'
            : state.flow.offered.length
              ? '제가 먼저 ‘' +
                state.flow.offered.at(-1) +
                '’ 이야기를 제안했어요. 아직 직접 들려주신 사연은 없어요.'
              : '다른 주인과의 대화나 지난 방문 기록은 볼 수 없어요.'
  const choice = chooseStrategy(s, previous.social, n, previous.questions)
  state.social = choice.state
  if (choice.state.cardsDeclined) state.hideStoryCards = true
  else if (previous.social?.cardsDeclined) state.hideStoryCards = false
  if (choice.mode === 'repair' && !n) {
    n = 12
    pol = 2
  }
  if (choice.mode === 'end') {
    n = 16
    pol = 2
    message = prompts['PR-CT-16'].message
  }
  if (choice.mode === 'decline') {
    n = 11
    pol = 2
  }
  const source =
    choice.id === 'DS-09' &&
    !state.hideStoryCards &&
    !choice.state.safety &&
    !state.closed
      ? matchSource(input)
      : undefined
  let storyId: string | undefined
  if (
    (n === 14 || n === 15) &&
    !choice.state.safety &&
    !choice.state.cardsDeclined
  ) {
    if (previous.hideStoryCards) state.search = 'empty'
    else if (lookup) {
      try {
        storyId = lookup(signals.topic || previous.flow.topic)
        state.search = storyId ? 'verified' : 'empty'
      } catch {
        state.search = 'error'
      }
    }
    if (state.search !== 'verified') {
      n = 15
      message =
        state.search === 'error'
          ? '지금 책 검색에 문제가 있어요.'
          : '지금 연결할 실제 공개 사연이 없어요.'
    } else
      message = '공개가 확인된 이야기가 있어요. 책장에서 읽어보셔도 좋아요.'
  }
  if (n === 9) state.listen = true
  if (n === 8) state.listen = false
  state.noQuestions =
    choice.state.questionsDeclined ||
    (previous.noQuestions && !/질문해도|질문해줘|다시.*물어/.test(s))
  if (n === 22) state.noBook = true
  if (n === 12) state.correction = signals.denial ? '' : s
  if (n === 11) state.correction = ''
  if (n === 16) state.closed = true
  const canAsk =
    choice.allowQuestion && !state.noQuestions && state.questions < 2
  if (pol !== 3 || n === 13) {
    const managed = [
      'decline',
      'pause',
      'opinion',
      'story',
      'joke',
      'guide',
      'deepen',
    ].includes(choice.mode)
    const plan = managed
      ? {
          next: {
            ...previous.flow,
            recent: [...previous.flow.recent],
            offered: [...previous.flow.offered],
          },
          message: '',
          policy: 0,
        }
      : planTurn(
          previous.flow,
          signals,
          n,
          character,
          canAsk,
          state.listen,
          previous.turns + 1,
        )
    state.flow = plan.next
    if (plan.message) message = plan.message
    if (plan.policy) pol = plan.policy
    if (
      choice.mode === 'normal' &&
      choice.id === 'DS-05' &&
      signals.event &&
      n === 0 &&
      !/합격|기뻐|즐거웠/.test(s)
    ) {
      message = '“' + signals.excerpt + '”라는 장면이 남네요.'
    }
    if (choice.mode === 'decline') {
      state.flow.offered = []
      state.flow.topic = ''
      state.flow.detail = ''
      state.flow.topicTurn = 0
      state.flow.lastAct = 'pause'
      message = '그 소재는 여기 두고 갈게요.'
    } else if (choice.mode === 'pause') {
      if (choice.state.cardsDeclined)
        message = '이 대화에서는 이야기를 추천하지 않을게요.'
      else if (n !== 10) message = '지금은 말을 고르지 않아도 돼요.'
      state.flow.lastAct = 'pause'
    } else if (choice.mode === 'opinion') {
      const subject = signals.topic || previous.flow.topic
      const lens: Record<string, string> = {
        'CHAR-001':
          '한 장면에 오래 머물 때 평소 지나친 부분이 보인다고 생각해요.',
        'CHAR-002':
          '익숙한 것에도 자기만의 방식을 조금 보태는 게 좋다고 생각해요.',
        'CHAR-003':
          '처음부터 잘 맞는지 따지기보다 가볍게 시도해 보는 쪽이 좋아요.',
        'CHAR-004': '서두르지 않아야 작은 변화가 보인다는 쪽이에요.',
      }
      message =
        (subject
          ? '‘' + subject + '’에 대한 제 생각은 이래요. '
          : '제 관점에서는요. ') + (lens[character] || lens['CHAR-001'])
      state.flow.lastAct = 'share'
    } else if (choice.mode === 'story' || choice.mode === 'joke') {
      message =
        choice.mode === 'joke'
          ? '책장이 쉬는 날엔 책도 한 장 쉬어 간대요.'
          : '짧은 창작 이야기를 하나 들려드릴게요. 책 사이에 끼워 둔 잎이 마르자, 초록 대신 잎맥 사이로 글자가 비쳤어요.'
      state.flow.lastAct = 'share'
    } else if (choice.mode === 'guide' && n !== 21)
      message =
        '저는 북카페의 AI 주인이에요. 여기서 일상을 나누거나 공개 책장을 둘러볼 수 있어요.'
    else if (choice.mode === 'deepen')
      message = previous.flow.topic
        ? '말씀하신 ' +
          previous.flow.topic +
          ' 이야기에서 더 들려주고 싶은 부분이 있나요?'
        : '이어가고 싶은 부분부터 들을게요.'
    if (choice.id === 'DS-09' && state.hideStoryCards)
      message = '추천을 꺼 두신 대로 자료를 띄우지 않을게요.'
    if (source) {
      message = '요청하신 내용과 연결되는 자료를 골랐어요.'
      pol = 8
      n = 14
    }
    message = finish(
      state.flow,
      message,
      choice.mode === 'opinion' ? 8 : n,
      canAsk,
    )
  }
  if (
    n !== 17 &&
    message.includes('?') &&
    (state.noQuestions || state.questions >= 2)
  ) {
    message = '부담 없이 듣고 있을게요.'
    pol = 7
  }
  state.questions = message.includes('?') ? state.questions + 1 : 0
  state.last = s
  state.turns++
  if (n !== 17) state.quota = Math.max(0, state.quota - 1)
  if (state.quota === 1 && n !== 17)
    message += ' 이번 체험 대화가 한 번 남았어요.'
  return {
    message,
    type: n ? id('CT', n) : 'CT-UNKNOWN',
    policy: id('POL', pol),
    state,
    sourceId: source?.id,
    strategy: choice,
    storyId,
    cue: 'idle',
    versions,
  }
}
export function validateReply(
  candidate: unknown,
  previous: Context,
): ReturnType<typeof respond> {
  const r = candidate as ReturnType<typeof respond> | null
  if (
    !r ||
    typeof r.message !== 'string' ||
    !r.message.trim() ||
    typeof r.state?.turns !== 'number'
  )
    return {
      message: '응답을 읽지 못했어요. 다시 말씀해 주세요.',
      state: { ...previous },
      type: 'CT-UNKNOWN',
      policy: 'POL-03',
      sourceId: undefined,
      strategy: chooseStrategy('', previous.social),
      storyId: undefined,
      cue: 'idle',
      versions,
    }
  return { ...r, cue: 'idle' }
}
type Turn = { key: string; input: string; reply: ReturnType<typeof respond> }
export type Session = {
  owner: string
  character: string
  state: Context
  turns: Turn[]
}
const sessions = new Map<string, Session>()
export function session(owner: string, character: string) {
  const key = owner + '/' + character
  if (!sessions.has(key))
    sessions.set(key, { owner, character, state: initial(), turns: [] })
  return sessions.get(key)!
}
export function forget(owner: string) {
  for (const [key, s] of sessions) if (s.owner === owner) sessions.delete(key)
}
export function transfer(
  from: Session,
  to: Session,
  edited: string,
  consent: boolean,
) {
  if (from.owner !== to.owner || !consent) return
  to.state.approvedMemory = edited.trim()
}
export const diagnostics: {
  versions: typeof versions
  duration: number
  success: boolean
  inputTokens: null
  outputTokens: null
  cost: number
}[] = []
export async function deliver(
  s: Session,
  owner: string,
  key: string,
  input: string,
  signal: AbortSignal,
  lookup?: StoryLookup,
) {
  if (owner !== s.owner || !input.trim() || input.length > 4000)
    throw Error('전송 내용을 확인해 주세요.')
  const existing = s.turns.find((t) => t.key === key)
  if (existing) return existing
  const start = performance.now()
  try {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) throw new DOMException('중지', 'AbortError')
      const stop = () => {
        clearTimeout(timer)
        reject(new DOMException('중지', 'AbortError'))
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', stop)
        resolve()
      }, 750)
      signal.addEventListener('abort', stop, { once: true })
    })
    if (navigator.onLine === false)
      throw Error('오프라인이에요. 연결 후 다시 시도해 주세요.')
    const duplicate = s.turns.find((t) => t.key === key)
    if (duplicate) return duplicate
    const reply = validateReply(
        respond(input, s.state, s.character, lookup),
        s.state,
      ),
      turn = { key, input, reply }
    s.state = reply.state
    s.turns.push(turn)
    return turn
  } finally {
    diagnostics.push({
      versions,
      duration: performance.now() - start,
      success: s.turns.some((t) => t.key === key),
      inputTokens: null,
      outputTokens: null,
      cost: 0,
    })
    if (diagnostics.length > 256) diagnostics.shift()
  }
}
