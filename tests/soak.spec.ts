import { expect, test } from '@playwright/test'
test('TC-29 모바일 대화 200턴과 기록 탐색', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('./#talk')
  await page.getByLabel('익명 닉네임').fill('합성 검수')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await expect(page.getByLabel('내 메시지')).toBeVisible()
  await page.clock.install()
  for (let i = 1; i <= 200; i++) {
    await page
      .getByLabel('내 메시지')
      .fill(i === 25 ? '정정할게요. 화요일이에요.' : '합성 대화 ' + i)
    await page
      .getByRole('button', { name: '전송', exact: true })
      .dispatchEvent('click')
    await page.clock.fastForward(800)
    if ([50, 100, 200].includes(i)) {
      await expect(page.locator('.thread .own').last()).toHaveText(
        '합성 대화 ' + i,
      )
      expect(await page.locator('.thread .own').count()).toBeLessThanOrEqual(40)
    }
  }
  await page
    .getByRole('button', { name: '이전 대화 더 보기' })
    .dispatchEvent('click')
  await expect(page.locator('.thread .own')).toHaveCount(80)
})
