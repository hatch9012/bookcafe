import catalog from './strategyCatalog.json' with { type: 'json' }

export const strategyVersion = 'DS-CS@1'
export function freshSocial() {
  return {
    strategy: 'DS-01',
    questionsDeclined: false,
    cardsDeclined: false,
    topicDeclined: false,
    briefTurns: 0,
    origin: 'unknown',
    understanding: 'unknown',
    lastContribution: 'space',
    safety: false,
  }
}
export function chooseStrategy(
  input,
  prior = freshSocial(),
  ct = 0,
  questions = 0,
) {
  const s = input.normalize('NFKC').replace(/\s+/g, '')
  const risk =
    ct === 17 ||
    /죽고싶|자해|자살|당장위험|해치겠/.test(s) ||
    (prior.safety && !/지금은안전|이제안전/.test(s))
  const end = ct === 16 || /그만할|여기까지할|대화종료|이만갈/.test(s)
  const repair =
    ct === 12 || /정정|오해|잘못이해|그게아니|그뜻이아니|아니라/.test(s)
  const noQuestions =
    ct === 10 ||
    /(?:질문|묻|물어보).*(?:그만|마세요|싫|하지마|말아|말아줘|말라고|말아줘)/.test(
      s,
    )
  const questionPermission = /다시(?:질문|물어)|질문해(?:도돼|줘)/.test(s)
  const noCards = /(?:추천|카드).*(?:됐|그만|싫|말아|하지마|필요없)/.test(s)
  const refuse =
    !repair &&
    /(?:소재|주제|이야기|얘기|그건|그거|그건좀).*(?:별로|싫|안할|말하기싫|관심없|하고싶지않|하고싶지않아|안하고싶|하기싫)|(?:얘기|이야기|소재|주제)(?:는|은)?(?:말고요?|됐어요?)[.!…]*$|^(?:싫어|별로|됐어|됐어요|패스)/.test(
      s,
    )
  const askTopic =
    ct === 3 || /(?:소재|주제).*(?:골라|추천|정해)|무슨(?:얘기|이야기)/.test(s)
  const opinion =
    /(?:너|넌|주인|당신|그쪽|서재지기).*(?:생각|의견|관점|어때|좋아)|어떻게생각|의견.*(?:들려|말해)|(?:너는|넌|주인은).*어떻/.test(
      s,
    )
  const story =
    /(?:이야기|얘기|동화).*(?:들려|해줘)|먼저.*들려/.test(s) && !askTopic
  const joke = /농담|말장난/.test(s) && /들려|해줘|하나/.test(s)
  const brief =
    ct === 2 || /^(그냥요?|글쎄요?|네|응|음|몰라요?|딱히)[.!…]*$/.test(s)
  const pivot = ct === 11 || /주제.*바꾸|얘기말고|다른얘기/.test(s)
  const card =
    ct === 14 ||
    ct === 15 ||
    /다른.*(?:사연|손님.*경험)|책.*추천|실제사례|명언|유명인.*문구|책속.*이야기|도서관.*찾|북카페.*산문/.test(
      s,
    )
  const guide =
    ct === 21 || /여기.*(?:어떤곳|뭐하는|뭘해)|이용법|어떻게이용/.test(s)
  const specific =
    input.length >= 30 || /했어요|봤어요|갔어요|왔어요|만들었/.test(s)
  const deeper = /더(?:얘기|이야기|말)하고싶|조금더풀어/.test(s)
  const state = {
    ...prior,
    safety: risk,
    questionsDeclined:
      noQuestions || (!questionPermission && prior.questionsDeclined),
    cardsDeclined: noCards || (prior.cardsDeclined && !/다시추천/.test(s)),
    topicDeclined:
      refuse || (!askTopic && !pivot && !specific && prior.topicDeclined),
    briefTurns: brief ? prior.briefTurns + 1 : 0,
    understanding: guide ? 'asked' : prior.understanding,
  }
  let id = 'DS-02',
    skills = ['CS-02'],
    reason = '일상 발화',
    mode = 'normal'
  function select(ds, cs, why, action = 'normal') {
    id = ds
    skills = cs
    reason = why
    mode = action
  }
  if (risk) select('DS-05', ['CS-18'], '위험 신호가 일반 전략에 우선', 'safety')
  else if (ct === 19 || ct === 22)
    select('DS-10', ['CS-17'], '이용량·동의 정책 우선', 'restricted')
  else if (end) select('DS-10', ['CS-17'], '종료 의사', 'end')
  else if (repair) select('DS-08', ['CS-13'], '앞선 해석에 대한 정정', 'repair')
  else if (noQuestions || noCards)
    select('DS-10', ['CS-14', 'CS-17'], '명시적인 질문·추천 거절', 'pause')
  else if (refuse)
    select('DS-07', ['CS-14', 'CS-17'], '제안한 소재에 관심 없음', 'decline')
  else if (!card && (opinion || story || joke))
    select(
      'DS-06',
      [joke ? 'CS-12' : story ? 'CS-09' : 'CS-08'],
      '주인이 먼저 내용을 제공해 달라는 요청',
      joke ? 'joke' : story ? 'story' : 'opinion',
    )
  else if (guide) select('DS-01', ['CS-01'], '서비스·정체성 안내', 'guide')
  else if (card) select('DS-09', ['CS-10'], '콘텐츠를 요청함')
  else if (pivot) select('DS-07', ['CS-10'], '사용자가 주제를 전환함')
  else if (
    brief &&
    (state.briefTurns >= 2 || state.topicDeclined || state.questionsDeclined)
  )
    select('DS-10', ['CS-14', 'CS-17'], '연속 단답 또는 앞선 거절', 'pause')
  else if (askTopic)
    select('DS-03', ['CS-01', 'CS-09'], '사용자가 소재를 요청함')
  else if (deeper && !state.questionsDeclined && questions < 2)
    select(
      'DS-04',
      ['CS-03', 'CS-04', 'CS-11'],
      '사용자가 직접 이야기를 더 이어가길 원함',
      'deepen',
    )
  else if (ct === 8 || /조언.*(?:해줘|부탁)|방법.*알려/.test(s))
    select('DS-06', ['CS-15'], '명시적인 조언 요청')
  else if (
    specific ||
    [4, 5, 6, 7, 9, 13].includes(ct) ||
    state.questionsDeclined
  )
    select(
      'DS-05',
      [
        ct === 5 || ct === 13
          ? 'CS-16'
          : ct === 7
            ? 'CS-06'
            : /합격|해냈/.test(s)
              ? 'CS-07'
              : 'CS-05',
      ],
      '언급한 사건이나 선호를 중심으로 경청',
    )
  if (id === 'DS-03') state.origin = 'host'
  else if (pivot || (specific && id === 'DS-05')) state.origin = 'user'
  if (refuse) state.origin = 'unknown'
  state.strategy = id
  state.lastContribution =
    id === 'DS-06' || id === 'DS-03'
      ? 'share'
      : id === 'DS-10' || refuse
        ? 'space'
        : 'listen'
  const allowQuestion =
    risk ||
    (!state.questionsDeclined &&
      !state.topicDeclined &&
      questions < 2 &&
      !['end', 'pause', 'decline', 'opinion', 'story', 'joke'].includes(mode))
  const changes = Object.entries(state)
    .filter(([k, v]) => prior[k] !== v)
    .map(([key, to]) => ({ key, from: prior[key], to }))
  return {
    id,
    skills,
    reason,
    mode,
    previous: prior.strategy,
    state,
    changes,
    allowQuestion,
    specificity: specific ? 'concrete' : 'undetermined',
    cardReason: risk
      ? '안전 지원 우선'
      : state.cardsDeclined
        ? '추천 거절'
        : end
          ? '대화 종료'
          : id === 'DS-09'
            ? '출처와 공개 상태 확인 필요'
            : '콘텐츠 요청 없음',
  }
}
export function relatedIds(choice) {
  return catalog
    .filter((item) => [choice.id, ...choice.skills].includes(item.id))
    .flatMap((item) => [...item.ct, ...item.variables, ...item.policies])
}
export function instructionsFor(choice) {
  return [choice.id, ...choice.skills]
    .map((id) => {
      const item = catalog.find((x) => x.id === id)
      return (
        item.id +
        '@' +
        item.version +
        ' ' +
        item.instruction +
        ' 금지: ' +
        item.forbid
      )
    })
    .join('\n')
}
