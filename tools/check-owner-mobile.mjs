import { chromium, webkit, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { ledger } from '../server/ledger.mjs'
import { ownerPlan, ownerServer } from '../server/owner-service.mjs'

const origin = 'http://127.0.0.1:4198'
const db = ledger(':memory:', 5e6, 5e6)
const requests = []
const adapter = {
  async generate(payload) {
    requests.push(payload)
    const reply = {
      message: '합성 응답입니다.',
      type: 'CT-02',
      policies: ['POL-02'],
      variables: [],
      memory: '합성 기억',
      urgent: false,
      card: 'none',
      strategy_id: 'DS-02',
      skill_ids: ['CS-02'],
    }
    return {
      status: 'completed',
      output: [
        { content: [{ type: 'output_text', text: JSON.stringify(reply) }] },
      ],
      usage: {
        input_tokens: 200,
        output_tokens: 40,
        input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
      },
    }
  },
}
const server = ownerServer({
  origin,
  password: 'fixture-secret',
  approved: true,
  adapter,
  accounting: db,
  plan: { ...ownerPlan, models: ['gpt-6-luna', 'gpt-5.4-mini'] },
})
await new Promise((resolve, reject) =>
  server.once('error', reject).listen(4198, '127.0.0.1', resolve),
)
try {
  for (const [name, engine, width] of [
    ['webkit', webkit, 375],
    ['chromium', chromium, 430],
  ]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({
        viewport: { width, height: 812 },
        httpCredentials: { username: 'review', password: 'fixture-secret', origin },
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('dialog', (d) => d.accept())
      const before = requests.length
      await page.goto(origin)
      await page.reload()
      await page.selectOption('#character', 'CHAR-002')
      await page.fill('#input', '오늘 함께 읽은 책')
      await page.click('#submit')
      await expect(page.locator('#quoteText')).toContainText('예약 상한')
      expect(requests.length).toBe(before)
      await page.click('#submit')
      await expect(page.locator('#chat')).toContainText('합성 응답입니다.')
      await page.selectOption('#model', 'gpt-5.4-mini')
      await page.click('#carry')
      await page.fill('#input', '그 책의 다음 장')
      await page.click('#submit')
      await expect(page.locator('#quoteText')).toContainText('예약 상한')
      await page.click('#submit')
      await expect(page.locator('.turn')).toHaveCount(2)
      expect(JSON.stringify(requests.at(-1).input)).toContain(
        '오늘 함께 읽은 책',
      )
      await page.getByText('검수 의견', { exact: true }).last().click()
      await page.getByLabel('문제 응답 표시').last().check()
      await page
        .getByLabel('검수 의견', { exact: true })
        .last()
        .fill('흐름 검수')
      await expect(page.locator('#summary')).toContainText('문제 표시 1개')
      await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:undefined, configurable:true}))
      await page.click('#copy')
      await expect(page.locator('#report')).toBeVisible()
      expect(await page.inputValue('#report')).toContain('검수 의견: 흐름 검수')
      expect(await page.inputValue('#report')).toContain('사용자: 오늘 함께 읽은 책')
      const downloaded = page.waitForEvent('download')
      await page.click('#export')
      expect((await downloaded).suggestedFilename()).toContain(
        'bookcafe-review',
      )
      await page.reload()
      await page.click('#load')
      await page.locator('#history button').click()
      await expect(page.locator('#input')).toBeDisabled()
      await expect(
        page.getByLabel('검수 의견', { exact: true }).last(),
      ).toHaveValue('흐름 검수')
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      mkdirSync('test-results', { recursive: true })
      expect(errors).toEqual([])
      await page.selectOption('#model', 'gpt-6-luna')
      await page.click('#fresh')
      await expect(page.locator('.turn')).toHaveCount(0)
      expect(requests.length).toBe(before + 2)
      expect(errors).toEqual([])
      await page.screenshot({
        path: 'test-results/owner-' + name + '.png',
        fullPage: true,
        caret: 'initial',
      })
      console.log(name + ' ' + width + 'px PASS')
    } finally {
      await browser.close()
    }
  }
} finally {
  server.close()
  db.close()
}
