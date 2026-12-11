import { chooseStrategy } from './strategy.mjs'

export const engagementVersion = 'ENG@2'

// 대상(특정 질문·주제)과 행위(대화 전체 종료)를 구분한다. 모호한 경계는 열린 상태로 둔다.
export function ownerChoice(input, prior, questions = 0) {
  const base = chooseStrategy(input, prior, 0, questions)
  const s = input.normalize('NFKC').replace(/\s+/g, '').replace(/[.!~…]+$/g, '')
  const scoped = /질문|추천|(?:그|이|저|해당|가족|회사)(?:얘기|주제|이야기)/.test(s)
  const finalClause = s.split(/[,，;]|하지만|말고|대신/).at(-1)
  const farewell = /(?:^(?:이제|그럼|오늘은|여기서|우리|이만)*|(?:대화|채팅)(?:를|는|는이제|이제)?)((그만|끝|종료)(할게|할래|하자|내자|낼게|내줘|해줘|합니다|요)?(요)?|여기까지(할게|하자|할래)?요?|이만갈게요?|나갈게요?|갈게요?)$/.test(finalClause)
  const directStop = /(?:대화|채팅)(?:를|는|하고)?(?:더는|더이상|이제)?(?:하고싶지않|하기싫|끝내고싶|멈추고싶|그만하고싶|종료하고싶)(?:아|어|어요|아요|습니다)?$/.test(finalClause)
  const end = (farewell || directStop) && (!scoped || /(?:대화|채팅)(?:를|는)?(?:그만|끝|종료)/.test(finalClause)) && !/[?？]|하지마|않을|아니/.test(finalClause)
  const method = /(?:왜|계속|자꾸|맨날|또).*(?:질문|묻|물어|되물|똑같|반복)|(?:말투|대화방식|질문).*(?:불편|부담|반복|답답)/.test(s)
  const noTopic = /(?:소재|주제|할말|할얘기|할이야기|할말씀|할만한말).*(?:없|모르|생각안|떠오르지|안떠)|(?:뭘|뭐라|무슨|어떤).*(?:말|얘기|이야기).*(?:모르|해야|하지)|(?:소재|주제).*(?:골라|정해)/.test(s)
  let eng = 'open', reason = base.reason
  let {id,skills,mode,allowQuestion} = base
  function use(value,why,ds,cs,action) {
    eng=value; reason=why; id=ds; skills=cs; mode=action; allowQuestion=false
  }
  if(base.state.safety) eng='safety'
  else if(end) use('end','사용자가 대화 전체를 마치겠다고 표현','DS-10',['CS-17'],'end')
  else if(method) use('method','질문 반복 또는 진행 방식에 대한 불만','DS-08',['CS-13','CS-08'],'repair')
  else if(base.mode==='repair') eng='correction'
  else if(base.mode==='guide' || /(?:여기|북카페|서비스).*(?:뭘|뭐하|어떻게쓰|처음이라)/.test(s))
    use('orient','이용 목적이나 기능의 구체적인 예가 필요','DS-01',['CS-01','CS-09'],'guide')
  else if(base.state.questionsDeclined && /질문|물어|묻/.test(s) || base.mode==='decline' || base.mode==='pause' && scoped)
    use('boundary','해당 질문·추천·소재만 멈춤','DS-07',['CS-14','CS-08'],'decline')
  else if(noTopic || base.id==='DS-03' || base.state.briefTurns>=2)
    use('host-lead','소재 준비가 어렵거나 연속 단답. 주인이 먼저 내용을 제공','DS-03',['CS-08','CS-09'],'share')
  else if(base.mode==='end' || base.id==='DS-10')
    use('uncertain','대화 전체를 닫을 근거 부족','DS-02',['CS-02'],'normal')
  else if(base.id==='DS-06') eng='host-request'
  // 부드러운 대화 방식은 모델이 선택한다. 명시적 경계와 종료만 질문을 차단한다.
  const scopedQuestion = /(?:그|이|그런|개인적인)질문|(?:이유|왜|가족|직장|개인사).*(?:묻지|물어보지)/.test(s)
  const questionsDeclined = scopedQuestion ? Boolean(prior?.questionsDeclined) : base.state.questionsDeclined
  allowQuestion = base.state.safety || (!questionsDeclined && eng !== 'end' && !scopedQuestion)
  const state={...base.state,questionsDeclined,strategy:id,engagement:eng}
  if(['orient','host-lead','method','host-request'].includes(eng)) state.lastContribution='share'
  return {...base,id,skills,mode,allowQuestion,reason,state,engagement:eng,close:eng==='end',
    changes:[...base.changes.filter(c=>!['strategy','lastContribution','engagement'].includes(c.key)),
      ...['strategy','lastContribution','engagement'].filter(k=>prior?.[k]!==state[k]).map(key=>({key,from:prior?.[key],to:state[key]}))]}
}

export function auditTurn(choice, reply) {
  const findings=[]
  if(reply.type==='CT-16' && !choice.close) findings.push('명시적 종료 근거 없이 모델이 CT-16을 보고')
  if(reply.strategy_id && reply.strategy_id!==choice.id) findings.push('서버 제안과 모델 보고 DS가 다름')
  if(!choice.close && /(?:여기까지|이만마칠|대화를마치|다음에또|다음에만나)/.test(reply.message.replace(/\s+/g,''))) findings.push('본문에 마무리 표현이 있어 조기 종료 여부 검토')
  if(!choice.allowQuestion && /[?？]/.test(reply.message)) findings.push('질문을 쉬기로 한 턴에 본문 질문이 있음')
  if(['host-lead','orient','method'].includes(choice.engagement) && /편하게|아무때나|준비되면|언제든/.test(reply.message) && reply.message.length<55) findings.push('짧은 초대 문구 위주. 구체적인 기여 확인 필요')
  return {version:engagementVersion,engagement:choice.engagement,proposed:choice.id,reportedCT:reply.type,reportedDS:reply.strategy_id,
    closed:choice.close,reason:choice.close?choice.reason:'계속 대화 가능 · '+choice.reason,findings}
}

export function reviewExport(data) {
  if(!Array.isArray(data?.turns) || data.turns.length>1000) throw Error('검수 JSON 형식 오류')
  let prior, questions=0
  return data.turns.map(turn=>{
    if(typeof turn?.input!=='string'||typeof turn.message!=='string'||typeof turn.type!=='string')throw Error('대화 원문 누락')
    const choice=ownerChoice(turn.input,prior,questions)
    const audit=auditTurn(choice,{...turn,type:turn.audit?.reportedCT || turn.type})
    prior=choice.state
    questions=/[?？]/.test(turn.message)?questions+1:0
    return {input:turn.input,message:turn.message,audit}
  })
}
