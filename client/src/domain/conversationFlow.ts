// 발화의 기능과 사용자가 직접 언급한 소재를 구분한다. 감정이나 사건을 추측해 채우지 않는다.
export type Flow = {
  topic: string
  topicTurn: number
  detail: string
  phase: 'opening' | 'sharing' | 'closing'
  recent: string[]
  offered: string[]
  lastAct: string
  uncertainTurns: number
}
export function opening(): Flow {
  return {
    topic: '',
    topicTurn: 0,
    detail: '',
    phase: 'opening',
    recent: [],
    offered: [],
    lastAct: 'greet',
    uncertainTurns: 0,
  }
}
export function normalize(input: string) {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/이야기|애기(?=를|하|부터|해)|예기|얘긔/g, '얘기')
    .replace(/무슨ㄴ|무슴|무슨느/g, '무슨')
    .replace(/무었|머라/g, (m) => (m === '무었' ? '무엇' : '뭐라'))
    .replace(/(.)\1{2,}/gu, '$1')
    .replace(/[\s.,!?~…ㅋㅎ]+/g, '')
}
const subjects = [
  ['회사', /회사|직장|상사|업무/],
  ['학교', /학교|수업|학업/],
  ['면접', /면접/],
  ['시험', /시험/],
  ['친구', /친구/],
  ['가족', /가족|부모님/],
  ['돈', /경제|생활비|빚/],
  ['강아지', /강아지|반려견/],
  ['고양이', /고양이/],
  ['커피', /커피/],
  ['책', /독서|소설|읽은책/],
  ['음악', /음악|노래/],
  ['산책', /산책/],
] as const
function subject(s: string, raw: string) {
  const known = subjects.find(([, pattern]) => pattern.test(s))?.[0]
  if (known) return known
  const label = raw.match(
    /(?:^|\s)([가-힣A-Za-z]{2,16})\s+(?:이야기|얘기|주제)/,
  )?.[1]
  return label &&
    !/^(무슨|어떤|다른|아무|그런|어느|그냥|다시|내가|그거|뭘|먼저)$/.test(label)
    ? label
    : ''
}
export function analyse(input: string, flow: Flow) {
  const s = normalize(input)
  const speech = /얘기|대화|주제|화제|말(?:을|해|하|할|부터)|꺼내|시작/.test(s)
  const ask =
    /무슨|뭐|뭘|어떤|무엇|머부터|어디서부터|어떻게|추천|골라|정해|모르|떠오르지/.test(
      s,
    )
  const denial =
    /(?:아직|아무|먼저|내가|저는|난).*(?:얘기|말|이야기).*(?:안했|안햇|않았|없었|한적없)|(?:말|얘기)(?:을|를|도)?(?:안했|안햇|한적없|하지않았)/.test(
      s,
    )
  const correction =
    denial ||
    /그뜻|정정|잘못이해|오해했|아니라|아니고|그게아니|말귀|동문서답|딴소리|안듣|못알아듣|그말이아니/.test(
      s,
    )
  const pivot = /말고|대신|주제를?바|얘기로?바|다른(?:얘기|주제)/.test(s)
  const tail = s.split(/아니라|아니고|말고|대신/).at(-1)!
  const detailFix =
    input
      .match(
        /(?:아니라|아니고|정정(?:할게요|합니다)?[.,:\s]+)\s*(.{2,80})/,
      )?.[1]
      ?.trim() || ''
  const recall =
    /(?:아까|방금|전에|어디까지|우리).*(?:말|얘기).*(?:했|하던|나눴)|(?:말|얘기).*(?:했더라|했었지)/.test(
      s,
    )
  const topic = subject(tail, input.split(/아니라|아니고|말고|대신/).at(-1)!)
  const request =
    (speech && ask && !/무슨일이|어떤일이/.test(s)) ||
    /^(?:머|멀)(?:얘기|말해)/.test(s) ||
    (/먼저/.test(s) && /물어|질문|꺼내/.test(s)) ||
    (['offer', 'repair-opening'].includes(flow.lastAct) &&
      /^(예를들면|가령|구체적으로|그러니까뭐|예시|뭔데|그게뭔|그게뭐)/.test(s))
  const brief =
    /^(네|응|음|어|몰라(?:요)?|글쎄(?:요)?|그냥(?:요)?|딱히|모르겠(?:어|어요)|ㅇㅇ)$/.test(
      s,
    )
  // 과거형 진술은 주제를 사전에서 못 찾더라도 사용자가 실제로 전한 일로 취급한다.
  const event =
    !correction &&
    !request &&
    !brief &&
    !/[?？]/.test(input) &&
    /(?:했|됐|었|았|갔|봤|왔|났|렸|졌|웠|샀|썼|읽었)(?:어요|어|습니다|다|네요|는데요|는데)$/.test(
      s,
    )
  return {
    s,
    topic,
    denial,
    correction,
    pivot,
    request,
    brief,
    event,
    detailFix,
    recall,
    excerpt: input.trim().slice(0, 80),
  }
}
type Starter = { topic: string; question: string; example: string }
const starter = (
  topic: string,
  question: string,
  example: string,
): Starter => ({ topic, question, example })
type Voice = { starts: Starter[]; repair: string; listen: string }
const voices: Record<string, Voice> = {
  'CHAR-001': {
    starts: [
      starter(
        '오늘 기억에 남은 장면',
        '오늘 본 것 중에 아직 기억나는 장면이 하나 있나요?',
        '오는 길에 나무 한 그루가 눈에 띄었어요',
      ),
      starter(
        '다시 펼치고 싶은 책',
        '다시 펼쳐 보고 싶은 책이 있으세요?',
        '어릴 때 읽던 동화책이 생각나요',
      ),
      starter(
        '오늘 들은 소리',
        '오늘 유난히 또렷하게 들린 소리가 있나요?',
        '아침에 빗소리가 들렸어요',
      ),
    ],
    repair: '제가 앞서갔네요.',
    listen: '그 대목에서 잠시 머물러도 좋아요.',
  },
  'CHAR-002': {
    starts: [
      starter(
        '오늘 맛본 음식',
        '오늘 먹은 것 중 다시 먹고 싶은 게 있나요?',
        '점심에 먹은 국이 맛있었어요',
      ),
      starter(
        '편하게 앉았던 자리',
        '오늘 어디에 앉았을 때 조금 편했나요?',
        '창가에 앉아서 잠깐 쉬었어요',
      ),
      starter(
        '반가운 인사',
        '최근에 반가웠던 인사가 있었나요?',
        '오랜만에 친구한테 연락이 왔어요',
      ),
    ],
    repair: '제가 너무 서둘렀어요.',
    listen: '그 얘기를 여기 놓아 두셔도 좋아요.',
  },
  'CHAR-003': {
    starts: [
      starter(
        '요즘 듣는 노래',
        '요즘 자주 듣게 되는 노래가 있어요?',
        '가는 길에 같은 노래를 두 번 들었어요',
      ),
      starter(
        '길에서 눈에 띈 것',
        '오늘 길에서 뭐가 눈에 띄었어요?',
        '골목에 새 가게가 생겼더라고요',
      ),
      starter(
        '가 보고 싶은 동네',
        '쉬는 날 가 보고 싶은 동네가 있어요?',
        '바닷가 동네를 걸어 보고 싶어요',
      ),
    ],
    repair: '제가 질문을 잘못 짚었어요.',
    listen: '그다음 얘기도 듣고 싶어요.',
  },
  'CHAR-004': {
    starts: [
      starter(
        '오늘 걸었던 길',
        '오늘 걸었던 길에서 기억나는 곳이 있나요?',
        '공원 옆 길로 돌아왔어요',
      ),
      starter(
        '창밖 풍경',
        '요즘 창밖으로 자주 보이는 게 있나요?',
        '창문 앞에 새가 자주 와요',
      ),
      starter(
        '쉬고 싶은 장소',
        '잠깐 앉아 쉴 수 있다면 어디가 좋으세요?',
        '벤치에서 바람을 쐬고 싶어요',
      ),
    ],
    repair: '제가 한 걸음 앞서갔네요.',
    listen: '서두르지 않고 곁에서 들을게요.',
  },
}
export type Signals = ReturnType<typeof analyse>
export function planTurn(
  flow: Flow,
  signals: Signals,
  n: number,
  character: string,
  canAsk: boolean,
  listen: boolean,
  turn: number,
) {
  const next = { ...flow, recent: [...flow.recent], offered: [...flow.offered] }
  const voice = voices[character] || voices['CHAR-001']
  const { topic, denial, request } = signals
  function offer() {
    const options = voice.starts.filter((t) => !next.offered.includes(t.topic))
    if (!options.length) {
      next.lastAct = 'pause'
      return '마땅히 끌리는 소재가 없으면 정하지 않아도 돼요. 한 단어를 적어 주시면 거기서 시작할게요.'
    }
    const choice = options[0]
    next.offered.push(choice.topic)
    next.lastAct = 'offer'
    return canAsk
      ? '제가 먼저 하나 물어볼게요. ' + choice.question
      : '‘' + choice.topic + '’ 같은 가벼운 일부터 시작해도 돼요.'
  }
  let message = ''
  let policy = 0
  if (n === 12) {
    next.lastAct = 'repair'
    next.detail = ''
    next.topic = ''
    next.topicTurn = 0
    if (denial) {
      next.topic = ''
      next.detail = ''
      next.topicTurn = 0
      next.phase = 'opening'
      const pending = voice.starts.find((t) => t.topic === next.offered.at(-1))
      message =
        voice.repair +
        ' 아직 아무 이야기도 안 하셨어요. ' +
        (pending
          ? '제가 먼저 ‘' + pending.topic + '’ 이야기를 꺼냈어요.'
          : offer())
      next.lastAct = 'repair-opening'
    } else if (topic) {
      next.topic = topic
      next.detail = ''
      next.topicTurn = turn
      next.phase = 'sharing'
      message =
        voice.repair + ' 말씀하신 주제를 ‘' + topic + '’로 바로잡을게요.'
    } else if (signals.detailFix) {
      next.detail = signals.detailFix
      next.topicTurn = turn
      next.phase = 'sharing'
      message =
        voice.repair +
        ' “' +
        signals.detailFix +
        '”라고 바로잡아 주신 대로 이해할게요.'
    } else if (flow.lastAct === 'offer' || flow.lastAct === 'repair-opening') {
      message =
        voice.repair + ' 시작할 소재를 찾으시는 뜻으로 이해했어요. ' + offer()
    } else
      message =
        voice.repair +
        ' 제 해석은 거둘게요.' +
        (canAsk
          ? ' 어느 부분을 다시 짚으면 좋을까요?'
          : ' 바로잡아 주시는 내용부터 들을게요.')
  } else if (n === 11) {
    next.topic = topic
    next.detail = ''
    next.topicTurn = topic ? turn : 0
    next.phase = topic ? 'sharing' : 'opening'
    message = topic
      ? '좋아요. ' + topic + ' 얘기로 넘어가요.'
      : '좋아요. 다른 소재를 골라 볼게요. ' + offer()
    next.lastAct = 'switch'
  } else if (
    n === 3 ||
    n === 1 ||
    (n === 0 &&
      flow.phase === 'opening' &&
      !topic &&
      !signals.event &&
      signals.s.length <= 9)
  ) {
    next.uncertainTurns++
    const pending = voice.starts.find((t) => t.topic === next.offered.at(-1))
    if (
      request &&
      pending &&
      ['offer', 'repair-opening'].includes(flow.lastAct)
    ) {
      message =
        '예를 들면 “' +
        pending.example +
        '”처럼 한마디면 돼요. 다른 얘기로 시작하셔도 좋아요.'
      next.lastAct = 'example'
    } else
      message =
        listen && !request ? '제가 먼저 방향을 정하지 않을게요.' : offer()
    if (n === 1) message = '반가워요. ' + message
    policy = 4
  } else if (n === 2) {
    next.uncertainTurns++
    next.lastAct = 'brief'
    message =
      flow.uncertainTurns || listen || !canAsk
        ? '고르지 않아도 괜찮아요. 잠시 쉬어 가셔도 돼요.'
        : offer()
    policy = 7
  } else if (n === 0 || [4, 5, 6, 7].includes(n)) {
    if (topic) {
      next.topic = topic
      next.topicTurn = turn
      next.phase = 'sharing'
    }
    next.lastAct = 'listen'
    if (signals.event) {
      next.detail = signals.excerpt
      next.phase = 'sharing'
      next.topicTurn = turn
    }
    const anchor = next.topic
    const positive = /합격했|기뻤|기뻐|즐거웠|신났/.test(signals.s)
    if (n === 0 && positive) {
      message =
        (/합격했/.test(signals.s)
          ? '합격 소식을 들려주셨네요. 축하해요!'
          : '기분 좋은 순간이 있었군요.') +
        (canAsk && !listen
          ? ' 어떤 순간이 제일 기억에 남나요?'
          : ' 그 순간 이야기에 함께할게요.')
      next.phase = 'sharing'
    } else if (n === 0 && signals.event) {
      message =
        '“' +
        signals.excerpt +
        '”라고 하셨네요. ' +
        (canAsk && !listen ? '그때 기억에 남은 게 있나요?' : voice.listen)
    } else if (n === 0 && anchor) {
      message = topic
        ? '말씀하신 ' + topic + ' 이야기부터 들어볼게요.'
        : canAsk && !listen
          ? '앞에서 말씀하신 ' + anchor + ' 이야기와 이어지는 부분인가요?'
          : '앞서 나눈 ' + anchor + ' 이야기를 떠올리며 듣고 있어요.'
    } else if (n === 0 && next.detail) {
      message =
        '앞서 “' +
        next.detail +
        '”라고 하신 일' +
        (canAsk && !listen
          ? '과 이어지는 이야기인가요?'
          : '을 떠올리며 들을게요.')
    } else if (n === 0) {
      message =
        '어떤 뜻인지 제가 아직 잘 모르겠어요.' +
        (canAsk
          ? ' 한 단어만 더 알려 주실래요?'
          : ' 편한 표현으로 이어 주셔도 좋아요.')
    } else if (n === 4 && anchor) {
      message = anchor + ' 때문에 힘들다고 하셨군요.'
      if (!/힘들/.test(signals.s)) message = anchor + ' 이야기를 꺼내 주셨네요.'
      message += listen
        ? ' 지금은 해결책을 꺼내지 않고 들을게요.'
        : ' ' + voice.listen
    }
    if (n > 0) next.phase = 'sharing'
  } else {
    next.lastAct = n === 16 ? 'close' : 'policy'
    if (n === 16) next.phase = 'closing'
  }
  return { next, message, policy }
}
export function finish(
  flow: Flow,
  message: string,
  n: number,
  canAsk: boolean,
) {
  // 안전·권한 고지는 반복되어도 뜻을 바꾸지 않는다. 일반 응답은 직전 실제 답변을 비교한다.
  if (
    [0, 1, 2, 3, 4, 5, 6, 7, 11, 12].includes(n) &&
    flow.recent.includes(message)
  ) {
    const choices =
      flow.phase === 'opening'
        ? [
            '주제를 고르는 일은 잠시 미뤄도 돼요.',
            '한 단어나 짧은 인사만으로도 시작할 수 있어요.',
          ]
        : [
            flow.topic
              ? '아까 꺼낸 ' + flow.topic + ' 이야기에서 이어가도 좋아요.'
              : '더 보태고 싶은 부분이 있다면 들을게요.',
            canAsk
              ? '지금은 어느 부분에 조금 더 머물러 볼까요?'
              : '말씀하고 싶은 만큼만 이어 주세요.',
            '잠깐 멈췄다가 이어가셔도 돼요.',
          ]
    message =
      choices.find((m) => !flow.recent.slice(-2).includes(m)) ||
      choices.find((m) => m !== flow.recent.at(-1)) ||
      choices[0]
  }
  flow.recent = [...flow.recent.slice(-3), message]
  return message
}
