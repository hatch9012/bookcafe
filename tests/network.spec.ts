import { test, expect } from '@playwright/test'
test('E2E-01/12 터치·원화 복구·오프라인 재전송', async ({
  page,
  context,
}, info) => {
  const session = await context.newCDPSession(page)
  let failed = false
  await page.route('**/catalog/quiet.webp*', async (route) => {
    if (!failed) {
      failed = true
      await route.abort()
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
    await route.continue()
  })
  await page.goto('./')
  await page.getByRole('button', { name: '원화 다시 불러오기' }).click()
  await expect(page.locator('.poster img').first()).toHaveJSProperty(
    'complete',
    true,
  )
  await expect
    .poll(() =>
      page
        .locator('.poster img')
        .first()
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0)
  const box = (await page.locator('.track').boundingBox())!,
    y = box.y + 80
  const touch = async (type: string, x: number) =>
    session.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart' | 'touchMove' | 'touchEnd',
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
  await touch('touchStart', box.width * 0.83)
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', box.width * (0.83 - i * 0.064))
    await page.waitForTimeout(20)
  }
  await touch('touchEnd', 0)
  await expect(
    page.getByRole('button', { name: '고요한 서재 선택' }),
  ).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '무료로 이야기 시작하기' }).click()
  await page.getByLabel('익명 닉네임').fill('합성')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).click()
  await page.getByRole('link', { name: '주인과 이야기하기' }).click()
  await context.setOffline(true)
  await page.getByLabel('내 메시지').fill('안녕하세요')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('오프라인')
  await context.setOffline(false)
  await page.getByRole('button', { name: '다시 전송' }).click()
  await expect(page.locator('.thread .own')).toHaveCount(1)
  const stats = await page.evaluate(async () => {
    const gaps: number[] = []
    let last = performance.now()
    for (let i = 0; i < 61; i++) {
      const timestamp = await new Promise<number>((resolve) =>
        requestAnimationFrame(resolve),
      )
      if (i) gaps.push(timestamp - last)
      last = timestamp
    }
    return {
      p95: gaps.sort((a, b) => a - b)[56],
      resources: performance.getEntriesByType('resource').length,
    }
  })
  console.log(info.project.name, JSON.stringify(stats))
})
