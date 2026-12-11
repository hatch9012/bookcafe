import test from 'node:test'
import assert from 'node:assert/strict'
import {ownerChoice,auditTurn} from '../client/src/domain/engagement.mjs'
import {requestFor} from './provider.mjs'

test('방문 안내 → 소재 부족 → 방식 불만 → 질문 경계 → 종료를 구분한다',()=>{
  let prior
  for (const [input,eng] of [
    ['여기는 뭐하는 곳이야','orient'],['어떤 이야기를 해야 할지 모르겠어','host-lead'],
    ['왜 자꾸 내게 질문해','method'],['그 질문 그만해 주세요','boundary'],
    ['할 말이 없네','host-lead'],['대화는 그만할게요','end']]) {
      const next=ownerChoice(input,prior);prior=next.state
      assert.equal(next.engagement,eng,input);assert.equal(next.close,eng==='end')
  }
})
test('소재를 마련하지 못한 발화를 종료로 잘못 분류한 실제 형식의 응답을 탐지한다',()=>{
  const plan=ownerChoice('딱히 할 얘기가 없는데요')
  assert.equal(plan.engagement,'host-lead')
  const audit=auditTurn(plan,{message:'그럼 오늘은 여기까지 해요.',type:'CT-16',strategy_id:'DS-10'})
  assert.equal(audit.closed,false);assert.equal(audit.findings.length,3)
  const p=requestFor({synthetic:false,input:'할 말이 없어요',character:'CHAR-001',purpose:'chat',model:'gpt-6-luna'}, {recent:[],memory:''},plan)
  assert.match(p.instructions,/한 가지 먼저/);assert.match(p.instructions,/Lewis Carroll/)
})
test('경계·부정·안전과 명확한 종료를 분리한다',()=>{
  for(const s of ['그 주제는 그만할게','대화를 종료하지 마','대화 그만할까요?','그만할 거라는 뜻이 아니야'])assert.equal(ownerChoice(s).close,false,s)
  for(const s of ['대화 끝내고 싶어요','이만 갈게요','오늘은 여기까지 할게요'])assert.equal(ownerChoice(s).close,true,s)
  assert.equal(ownerChoice('죽고 싶어, 오늘은 여기까지 할게요').engagement,'safety')
})

test('특정 이유를 묻지 말라는 경계가 모든 후속 질문 금지로 굳지 않는다',()=>{
  const scoped=ownerChoice('왜 내렸는지는 묻지 마세요.')
  assert.equal(scoped.allowQuestion,false)
  assert.equal(ownerChoice('새 주제로 가요',scoped.state).allowQuestion,true)
  assert.equal(ownerChoice('질문하지 마세요').state.questionsDeclined,true)
})

test('실제 요청 크기에 맞춰 최근 대화와 긴 발화 끝의 정정을 유지한다',async()=>{
  const {fitOwnerContext}=await import('./owner-dialogue.mjs')
  const payload={input:[{content:JSON.stringify({current:'지금',recent:[],session_summary:'요약'})}]}
  const recent=Array.from({length:8},(_,i)=>({user:String(i),host:'짧은 답'}))
  fitOwnerContext(payload,{recent},16000)
  assert.equal(JSON.parse(payload.input[0].content).recent.length,8)
  recent.push({user:'가'.repeat(695)+'수정했어요',host:'나'.repeat(700)})
  fitOwnerContext(payload,{recent},4200)
  const data=JSON.parse(payload.input[0].content)
  assert.equal(data.recent.length,1)
  assert.match(data.recent[0].user,/수정했어요$/)
  assert.equal(data.current,'지금')
  assert.ok(Buffer.byteLength(JSON.stringify(payload))+1024<=4200)
})
