import { test, expect } from '@playwright/test'
test('선택·가입·대화·원고 동의·공유 철회', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('카페')
  await page.getByRole('button', { name: '다음 카페' }).tap()
  await expect(
    page.getByRole('button', { name: '온기 책방 선택' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(() =>
      page
        .locator('.track')
        .evaluate((el) =>
          Math.abs(
            el.children[1].getBoundingClientRect().left -
              el.getBoundingClientRect().left,
          ),
        ),
    )
    .toBeLessThan(3)
  await page.screenshot({ path: info.outputPath('entry.png') })
  await page.getByRole('button', { name: '무료로 이야기 시작하기' }).tap()
  await page.getByRole('button', { name: '취소하고 돌아가기' }).tap()
  await expect(
    page.getByRole('button', { name: '온기 책방 선택' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '무료로 이야기 시작하기' }).tap()
  await page.getByLabel('익명 닉네임').fill('테스트 독자')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장', exact: true }).tap()
  await expect(page.getByRole('heading', { name: '온기 책방' })).toBeVisible()
  await page.getByRole('link', { name: '주인과 이야기하기' }).tap()
  await page.getByLabel('내 메시지').fill('조언은 필요 없어요')
  await page.getByRole('button', { name: '전송', exact: true }).tap()
  await page.getByRole('button', { name: '전송 중지' }).tap()
  await expect(page.getByLabel('내 메시지')).toHaveValue('조언은 필요 없어요')
  await page.getByRole('button', { name: '다시 전송' }).tap()
  await expect(page.getByRole('log')).toContainText('곁에서 들을게요')
  await page.screenshot({ path: info.outputPath('chat.png') })
  await page.getByText('책으로 남기기', { exact: true }).tap()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '비공개 초안 만들기' }).tap()
  const edit = page.url()
  const id = edit.split('/').at(-1)
  await page.getByLabel('제목', { exact: true }).fill('창가에서')
  await expect(page.getByRole('button', { name: '책장에 공개' })).toBeDisabled()
  await page.getByRole('button', { name: '비공개 저장' }).tap()
  await page.goto('./#shared/' + id)
  await expect(page.getByRole('heading')).toContainText('열 수 없어요')
  await page.goto(edit)
  await page.getByLabel(/이 버전을/).check()
  await page.getByRole('button', { name: '책장에 공개' }).tap()
  await page.goto('./#shared/' + id)
  await expect(page.getByRole('heading')).toContainText('열 수 없어요')
  await page.goto(edit)
  await page.getByLabel(/이 버전을/).check()
  await page.getByLabel(/외부 링크/).check()
  await page.getByRole('button', { name: '책장에 공개' }).tap()
  await page.goto('./#shared/' + id)
  await expect(page.getByRole('heading', { name: '창가에서' })).toBeVisible()
  await page.goto(edit)
  await page.getByRole('button', { name: '공개·공유 철회' }).tap()
  await page.goto('./#shared/' + id)
  await expect(page.getByRole('heading')).toContainText('열 수 없어요')
  expect(errors).toEqual([])
})
test('직접 공유 열람·가입 복귀·방명록·빈 책장', async ({ page }, info) => {
  await page.goto('./#shared/sample-1')
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '비가 그친 자리' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '입장하고 방명록 남기기' }).tap()
  await page.getByLabel('익명 닉네임').fill('손님')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '체험 입장' }).tap()
  await page.getByLabel('방명록 내용').fill('읽고 갑니다.')
  await page.getByRole('button', { name: '방명록 남기기' }).tap()
  await expect(page.locator('.note')).toContainText('읽고 갑니다.')
  await page.getByRole('button', { name: '내 글 삭제' }).tap()
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path: info.outputPath('reader.png') })
  await page.getByRole('link', { name: '책장', exact: true }).tap()
  await page.getByLabel('책 검색').fill('없는 제목')
  await expect(page.getByRole('status')).toContainText('없어요')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
