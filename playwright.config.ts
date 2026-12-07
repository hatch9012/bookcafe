import { defineConfig, devices } from '@playwright/test'
const baseURL = process.env.CAFE_URL || 'http://127.0.0.1:4173/bookcafe/site/'
export default defineConfig({
  testDir: 'tests',
  workers: 2,
  use: { baseURL },
  projects: [
    { name: 'domain', testMatch: 'dialogue.spec.ts' },
    {
      name: 'long-chat',
      testMatch: ['soak.spec.ts', 'network.spec.ts'],
      use: { ...devices['Pixel 7'], deviceScaleFactor: 1 },
    },
    ...[
      [320, 568, 'webkit'],
      [375, 667, 'webkit'],
      [390, 844, 'webkit'],
      [430, 932, 'chromium'],
    ].map(([width, height, engine]) => ({
      name: String(width) + '-' + engine,
      testIgnore: ['dialogue.spec.ts', 'soak.spec.ts', 'network.spec.ts'],
      use: {
        ...devices[engine === 'webkit' ? 'iPhone 13' : 'Pixel 7'],
        browserName: engine as 'webkit' | 'chromium',
        viewport: { width: Number(width), height: Number(height) },
        deviceScaleFactor: 1,
      },
    })),
  ],
  webServer: process.env.CAFE_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: baseURL,
      },
})
