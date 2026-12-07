import assert from 'node:assert/strict'
import { createServer } from 'vite'

// 새 서버의 로컬 상태만 검사한다. 키 유효성·계정 잔액 조회는 수행하지 않는다.
const server = await createServer({logLevel:'silent', server:{host:'127.0.0.1',port:0,open:false}})
try {
  await server.listen()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  const status = await (await fetch(origin+'/api/dialogue/status')).json()
  assert.equal(status.keyConfigured,true,'서버 프로세스에 등록된 키가 없습니다.')
  assert.equal(status.enabled,false,'등록 확인 중 유료 경로가 열렸습니다.')
  console.log('서버 재시작 검증 성공. 키 인식됨, 유료 호출 비활성.')
} finally { await server.close() }
