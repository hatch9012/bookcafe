import { createServer } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
// 이 검수는 공급자 네트워크를 사용하지 않는다.
process.env.BOOKCAFE_PAID_APPROVED = 'no'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4193, strictPort: true },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const address = 'http://127.0.0.1:4193/bookcafe/site/#lab'
  await page.goto(address)
  await page.getByRole('heading', { name: '대화 엔진 검수실' }).waitFor()
  assert.equal(await page.getByLabel('시나리오').locator('option').count(), 34)
  const gate = await page.request.post(
    'http://127.0.0.1:4193/api/dialogue/run',
    {
      data: { quote: 'missing' },
      headers: { Origin: 'http://127.0.0.1:4193' },
    },
  )
  assert.equal(gate.status(), 403)
  for (const n of [10, 30, 50, 100, 200]) {
    await page.getByRole('button', { name: '새 대화' }).click()
    await page.getByLabel('모델별 턴 수').selectOption(String(n))
    await page
      .getByLabel('검수 메시지')
      .fill(
        '비 오는 날 도자기 공방에 갔어요\n유약은 아직 안 골랐는데 벌써 끝났다고요?\n아니, 친구 선물 얘기부터 할게요',
      )
    await page.getByRole('button', { name: '비교 실행' }).click()
    await page
      .getByRole('heading', { name: 'mock · ' + n + '턴', exact: true })
      .waitFor()
    await page.getByRole('button', { name: '새 대화' }).waitFor()
  }
  await page.getByRole('button', { name: '비교 결과 저장' }).click()
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('bookcafe.qa.metrics.v3')),
  )
  assert.equal(JSON.parse(saved[0]).groups[0].turns, 200)
  assert.ok(!saved[0].includes('유약'))
  await page.getByRole('button', { name: '새 대화' }).click()
  await page.getByLabel('모델별 턴 수').selectOption('1')
  await page
    .getByLabel('검수 메시지')
    .fill('도자기 수업에서 첫 컵을 만들었어요')
  await page.getByRole('button', { name: '비교 실행' }).click()
  await page.getByRole('heading', { name: 'mock · 1턴' }).waitFor()
  await mkdir('test-results/lab-v03', { recursive: true })
  await page
    .getByRole('heading', { name: 'mock · 1턴' })
    .evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: 'test-results/lab-v03/conversation.png' })
  await page.getByRole('button', { name: '첫 방문 10턴 불러오기' }).click()
  await page.getByRole('button', { name: '비교 실행' }).click()
  await page
    .getByRole('heading', { name: 'mock · 10턴', exact: true })
    .waitFor()
  const transcript = await page.locator('article').allInnerTexts()
  assert.ok(transcript.some((v) => v.includes('DS-08')))
  assert.ok(transcript.some((v) => v.includes('CS-08')))
  const { writeFile } = await import('node:fs/promises')
  await writeFile(
    'test-results/lab-v03/first-visit.txt',
    transcript.join('\n\n'),
  )
  await page
    .locator('article')
    .nth(4)
    .evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: 'test-results/lab-v03/strategy.png' })
  await page
    .getByRole('button', { name: '같은 입력으로 네 주인 비교 · 무료' })
    .click()
  assert.equal(await page.locator('article').count(), 40)
  // 브라우저에서 모델 비교 및 일반 대화 화면의 서버 계약만 검사한다.
  await page.route('**/api/dialogue/status', (r) =>
    r.fulfill({
      json: { enabled: true, models: ['gpt-6-luna', 'gpt-5.4-mini'] },
    }),
  )
  const requests = new Map()
  await page.route('**/api/dialogue/quote', (r) => {
    const id = String(requests.size + 1)
    requests.set(id, r.request().postDataJSON())
    return r.fulfill({ json: { quote: id, maxUsd: 0.003, remainingUsd: 0.5 } })
  })
  await page.route('**/api/dialogue/run', (r) => {
    const req = requests.get(r.request().postDataJSON().quote)
    return r.fulfill({
      json: {
        message: '계약 테스트 회신',
        memory: '',
        type: 'CT-03',
        policies: ['POL-04'],
        variables: [],
        card: 'sample-1',
        urgent: false,
        model: req.model,
        versions: { prompt: 'fixture' },
        usage: { input: 100, cached: 20, output: 20, usd: 0.00002, hold: 20 },
        provider: 'fixture',
        elapsed: 5,
      },
    })
  })
  await page.reload()
  await page.getByLabel('gpt-6-luna', { exact: true }).check()
  await page.getByLabel('gpt-5.4-mini', { exact: true }).check()
  await page.getByLabel('검수자 접속 토큰').fill('synthetic-local-test-token')
  await page.getByLabel('검수 메시지').fill('검수용 카드가 있나요?')
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '비교 실행' }).click()
  await page.getByRole('heading', { name: 'gpt-5.4-mini · 1턴' }).waitFor()
  await page.getByLabel('gpt-5.4-mini', { exact: true }).uncheck()
  await page.getByRole('button', { name: '선택 모델로 카페 대화 검수' }).click()
  await page.getByLabel('익명 닉네임').fill('합성')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await page
    .getByLabel('합성 검수 메시지')
    .fill('어제와 오늘의 산책을 비교해 보고 싶어요')
  await page.getByRole('button', { name: '호출 견적 확인' }).click()
  await page.getByRole('button', { name: '견적 확인 후 전송' }).click()
  await page.getByRole('log').getByText('계약 테스트 회신').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS: Lab 5개 길이, 자유 입력, 지표 저장, 비활성 게이트, 비교·일반 대화 계약. 실모델 호출 0.',
  )
} finally {
  await browser.close()
  await server.close()
}
