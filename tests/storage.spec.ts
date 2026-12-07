import { test, expect } from '@playwright/test'
test('방명록 신고·차단과 저장 오류 복구', async ({ page }) => {
  await page.goto('./#shared/sample-2')
  await expect(page.getByText('예시 손님', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '입장하고 방명록 남기기' }).tap()
  await page.getByLabel('익명 닉네임').fill('검수')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).tap()
  const key = 'bookcafe.demo.library.v1'
  await page.getByRole('button', { name: '신고', exact: true }).tap()
  await expect(page.locator('.note')).toHaveCount(0)
  const saved = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    key,
  )
  expect(saved.reports[0].status).toBe('pending')
  await page.evaluate((k) => localStorage.removeItem(k), key)
  await page.reload()
  await page.getByRole('button', { name: '작성자 차단' }).tap()
  await expect(page.locator('.note')).toHaveCount(0)
  await page.evaluate((k) => localStorage.setItem(k, 'invalid fixture'), key)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '자료를 열지 못했어요' }),
  ).toBeVisible()
  await page.evaluate((k) => localStorage.removeItem(k), key)
  await page.getByRole('button', { name: '다시 시도' }).tap()
  await expect(
    page.getByRole('heading', { name: '접어 둔 페이지' }),
  ).toBeVisible()
})
