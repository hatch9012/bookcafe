import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../client/src/domain/strategyCatalog.json' with { type: 'json' }
import registry from '../client/src/domain/registry.json' with { type: 'json' }
import {
  chooseStrategy,
  freshSocial,
  instructionsFor,
} from '../client/src/domain/strategy.mjs'
const ids = new Set(registry.map((r) => r.id))
test('전략·기술 개정과 기존 ID 연결 및 10개 전략 도달', () => {
  assert.equal(catalog.length, 28)
  assert.equal(new Set(catalog.map((x) => x.id)).size, 28)
  for (const v of catalog) {
    for (const key of [
      'version',
      'when',
      'transition',
      'forbid',
      'instruction',
    ])
      assert.ok(v[key])
    for (const id of [...v.ct, ...v.variables, ...v.policies, ...v.tests])
      assert.ok(ids.has(id))
  }
  const inputs = [
    '이용법',
    '안녕하세요',
    '소재를 골라줘',
    '더 이야기하고 싶어요',
    '오늘 학교에 갔어요',
    '주인 생각은 어때요?',
    '그 소재는 별로예요',
    '그게 아니에요',
    '명언 하나',
    '오늘은 그만할게요',
  ]
  for (const [i, input] of inputs.entries()) {
    const c = chooseStrategy(input)
    assert.equal(c.id, 'DS-' + String(i + 1).padStart(2, '0'), input)
    assert.equal(instructionsFor(c).split('\n').length, 1 + c.skills.length)
  }
  const no = chooseStrategy('질문하지 마세요', freshSocial(), 10)
  assert.equal(chooseStrategy('오늘 돌아왔어요', no.state).allowQuestion, false)
  assert.deepEqual(chooseStrategy('지금 당장 위험해요', no.state).skills, [
    'CS-18',
  ])
})
