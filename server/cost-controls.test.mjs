import test from 'node:test'
import assert from 'node:assert/strict'
import {ledger} from './ledger.mjs'
import {engine,canUsePaid} from './gateway.mjs'
import {validatePlan} from './approval.mjs'

const model='gpt-6-luna'
const plan={id:'pilot',usd:.03,calls:6,callsPerModel:3,inputTokens:16000,outputTokens:600,models:[model],purposes:['chat'],cases:['free']}
const turn={model,character:'CHAR-001',session:'free',scenario:'free',synthetic:true,purpose:'chat',cards:false,input:'계절이 바뀌었네요',requestId:'one'}

test('월 1달러와 60초 3회는 검수자와 단계가 바뀌어도 합산한다',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,31,22)})
  const db=ledger(':memory:',5e6,5e6)
  try {
    for(let i=0;i<3;i++){
      db.reserve('t'+i,'actor'+i,model,'chat',300000,10,'phase'+i,500000)
      db.settle('t'+i,{hold:300000},10)
    }
    assert.throws(()=>db.reserve('t3','new',model,'chat',1,10),/분당/)
    assert.throws(()=>db.reserve('t4','new','gpt-5.6-luna','chat',100000,10),/예산/)
    t.mock.timers.tick(60000)
    db.reserve('t5','new',model,'chat',99999,10)
    db.settle('t5',{hold:99999},20)
    assert.equal(db.limits('new').monthlyRemaining,1)
    t.mock.timers.tick(2*3600000)
    assert.equal(db.limits('new').monthlyRemaining,1e6)
    assert.equal(db.limits('new').spent,999999)
  } finally {db.close()}
})

test('승인 토큰 경계와 공급자 오류 후 재시도 0회',async()=>{
  const db=ledger(':memory:',5e6,5e6)
  let attempts=0
  const adapter={async generate(payload){attempts++;assert.equal(payload.max_output_tokens,600);throw Error('fixture failure')}}
  try {
    assert.equal(validatePlan({...plan,usd:.51}),false)
    const short=engine({accounting:db,adapter,plan:{...plan,inputTokens:64}})
    assert.throws(()=>short.prepare('a',turn),/입력 한도/)
    const service=engine({accounting:db,adapter,plan})
    const quote=service.prepare('a',turn)
    await assert.rejects(service.execute('a',quote.quote),/fixture failure/)
    await assert.rejects(service.execute('a',quote.quote))
    const next=service.prepare('a',{...turn,requestId:'next'})
    await assert.rejects(service.execute('a',next.quote),/정산/)
    assert.equal(attempts,1)
    assert.equal(next.cumulativeUsd,quote.maxUsd)
    assert.ok(next.remainingUsd < quote.remainingUsd)
  } finally {db.close()}
})

test('키와 단계 승인이 있어도 테스트·CI·빌드·배포는 무료',()=>{
  const approved={OPENAI_API_KEY:'fixture',BOOKCAFE_PAID_APPROVED:'yes'}
  assert.equal(canUsePaid(approved),true)
  assert.equal(canUsePaid({...approved,BOOKCAFE_PAID_APPROVED:'no'}),false)
  for(const flag of [{CI:'true'},{GITHUB_ACTIONS:'true'},{NODE_TEST_CONTEXT:'child'},{NODE_ENV:'test'},...['test:mobile','build','deploy','preview'].map(n=>({npm_lifecycle_event:n}))]){
    assert.equal(canUsePaid({...approved,...flag}),false)
  }
})
