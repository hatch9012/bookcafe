import { test, expect } from '@playwright/test'
test('대화 소재 요청 → 빈 맥락 정정 → 재질문', async ({ page }, info) => {
  const errors: string[] = [],
    externalRequests: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('./#talk')
  await page.getByLabel('익명 닉네임').fill('대화 검수')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await expect(page.getByText(/LLM 미연결/)).toBeVisible()
  page.on('request', (r) => {
    if (['fetch', 'xhr', 'websocket'].includes(r.resourceType()))
      externalRequests.push(r.url())
  })
  for (const [input, expected] of [
    ['무슨 얘기를', '장면'],
    ['아무 얘기도 안 했는데', '앞서갔네요'],
    ['뭘 얘기하냐고', '나무 한 그루'],
  ]) {
    await page.getByLabel('내 메시지').fill(input)
    await page.getByRole('button', { name: '전송', exact: true }).click()
    await expect(
      page.locator('.thread div > p:last-child').last(),
    ).toContainText(expected)
  }
  await page.screenshot({ path: info.outputPath('conversation.png') })
  expect(externalRequests).toEqual([])
  expect(errors).toEqual([])
})

test('TC-14/26 공개 이야기 추천 후 공개 철회', async ({ page }, info) => {
  await page.goto('./#talk')
  await page.getByLabel('익명 닉네임').fill('카드 검수')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await page.evaluate(() => {
    localStorage.setItem(
      'bookcafe.demo.library.v1',
      JSON.stringify({
        books: [
          {
            id: 'private',
            public: false,
            title: '비공개',
            owner: 'guest',
            topic: '산책',
            text: '',
          },
          {
            id: 'qa-public',
            public: true,
            title: '산책길 메모',
            owner: 'guest',
            topic: '산책',
            text: '어제 걸은 길',
            author: '합성 손님',
            share: false,
            revision: 1,
            sample: false,
          },
        ],
        notes: [],
        reports: [],
        blocked: [],
      }),
    )
  })
  await page
    .getByLabel('내 메시지')
    .fill('산책을 좋아하는 다른 손님의 경험이 궁금해요')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  const card = page.getByRole('link', { name: '추천된 공개 이야기 읽기' })
  await expect(card).toHaveAttribute('href', '#read/qa-public')
  await page.screenshot({ path: info.outputPath('public-card.png') })
  await page.evaluate(() => {
    const key = 'bookcafe.demo.library.v1'
    const db = JSON.parse(localStorage.getItem(key)!)
    db.books[1].public = false
    localStorage.setItem(key, JSON.stringify(db))
  })
  await card.click()
  await expect(
    page.getByRole('heading', { name: '책을 열 수 없어요' }),
  ).toBeVisible()
})

test('첫 방문 선택은 선택 사항이며 입력 수정·독서·카페 이동 가능', async ({
  page,
}, info) => {
  await page.goto('./#talk')
  await page.getByLabel('익명 닉네임').fill('첫 방문 검수')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await expect(page.getByLabel('처음 방문 안내')).toBeVisible()
  await page.screenshot({ path: info.outputPath('welcome.png') })
  await page.getByRole('button', { name: '주인 생각이 궁금해요' }).click()
  await expect(page.getByLabel('내 메시지')).toHaveValue('주인 생각이 궁금해요')
  await expect(page.locator('.thread .own')).toHaveCount(0)
  await page.getByLabel('내 메시지').fill('짧은 이야기 들려줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('log')).toContainText('창작')
  await page.getByRole('link', { name: '대화에서 나가기' }).click()
  await expect(page).toHaveURL(/#home$/)
})
