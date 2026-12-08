import test from 'node:test'
import assert from 'node:assert/strict'
import { ledger } from './ledger.mjs'
import { ownerServer } from './owner-service.mjs'

test('개인 검수 인증·예산 잠금·수동 전송·재사용 차단', async (t) => {
  for (const approved of [false, true]) {
    const db = ledger(':memory:', 5e6, 5e6)
    let calls = 0
    const adapter = {
      async generate() {
        calls++
        const reply = {
          message: '검수용 응답입니다.',
          type: 'CT-16',
          policies: [],
          variables: [{id:'VAR-01',value:'uncertain'},{id:'VAR-01',value:'uncertain'}],
          memory: '',
          urgent: false,
          card: 'none',
          strategy_id: 'DS-02',
          skill_ids: [],
        }
        return {
          status: 'completed',
          output: [
            { content: [{ type: 'output_text', text: JSON.stringify(reply) }] },
          ],
          usage: {
            input_tokens: 200,
            output_tokens: 50,
            input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
          },
        }
      },
    }
    const origin = 'https://home.example.ts.net:8443'
    const server = ownerServer({
      password: 'fixture-secret',
      origin,
      accounting: db,
      approved,
      key: 'fixture',
      adapter,
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    t.after(() => {
      server.close()
      db.close()
    })
    const url = 'http://127.0.0.1:' + server.address().port
    const headers = {
      authorization: 'Basic ' + Buffer.from('review:fixture-secret').toString('base64'),
      origin,
      'content-type': 'application/json',
    }
    const post = (path, body, overrides = {}) =>
      fetch(url + path, {
        method: 'POST',
        headers: { ...headers, ...overrides },
        body: JSON.stringify(body),
      })
    for (const path of ['/', '/state', '/review.js', '/send']) {
      for (const headers of [{}, { 'tailscale-user-login': 'tester' }, { authorization: 'Basic invalid' }])
        assert.equal((await fetch(url + path, { headers })).status, 401)
    }
    assert.equal((await fetch(url + '/.env', { headers })).status, 404)
    const state = await (await fetch(url + '/state', { headers })).json()
    assert.equal(state.enabled, approved)
    const body = {
      model: 'gpt-6-luna',
      character: 'CHAR-001',
      session: 's',
      requestId: 'a',
      previousTurns: 0,
      input: '책을 읽었어요',
    }
    assert.equal(
      (await post('/quote', body, { origin: 'https://other.example' })).status,
      403,
    )
    if (!approved) {
      assert.equal(state.availableUsd, 0)
      assert.equal((await post('/quote', body)).status, 403)
      assert.equal((await post('/send', {})).status, 403)
      assert.equal(calls, 0)
      continue
    }
    assert.equal(
      (await post('/quote', { ...body, model: 'gpt-5.4-mini' })).status,
      400,
    )
    const quote = await (await post('/quote', body)).json()
    assert.ok(quote.maxUsd > 0, JSON.stringify(quote))
    assert.equal(calls, 0)
    const result = await (await post('/send', { quote: quote.quote })).json()
    assert.equal(result.result?.strategy_id, 'DS-02', JSON.stringify(result))
    assert.equal(result.status.usedCalls, 1)
    assert.equal(result.result.audit.reportedCT, 'CT-16')
    assert.equal(result.result.audit.closed, false)
    assert.equal((await post('/quote',{...body,input:'다음 이야기도 해줘',previousTurns:1,requestId:'b'})).status,200)
    assert.equal((await post('/send', { quote: quote.quote })).status, 400)
    assert.equal((await post('/quote', body)).status, 400)
    assert.equal(calls, 1)
    assert.ok(!db.read('private-owner', result.result.fingerprint))
  }
})
