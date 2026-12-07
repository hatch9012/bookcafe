import { test, expect } from '@playwright/test'
test('네 카페 탐색과 모션 감소 환경', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  for (const name of [
    '온기 책방',
    '바다의 페이지',
    '숲속의 쉼표',
    '고요한 서재',
  ]) {
    const target = page.getByRole('button', { name: name + ' 선택' })
    await target.tap()
    await expect(target).toHaveAttribute('aria-pressed', 'true')
  }
  await page
    .locator('.track')
    .evaluate((el) =>
      el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }),
    )
  await expect(
    page.getByRole('button', { name: '숲속의 쉼표 선택' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(
    page.getByRole('button', { name: '숲속의 쉼표 선택' }),
  ).toHaveAttribute('aria-pressed', 'true')
  expect(
    await page
      .locator('.poster img')
      .last()
      .evaluate((el) => (el as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0)
})
