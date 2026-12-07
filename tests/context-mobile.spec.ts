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
