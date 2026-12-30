// Docs screenshot capture for the providers guide. Manual by design: without
// CAPTURE_DOCS=1 every case skips, so CI never rewrites the guide images.
//
//   pnpm run build
//   CAPTURE_DOCS=1 pnpm exec vitest run --config vitest.web.config.ts \
//     apps/web/tests/capture-docs-screenshots.e2e.ts
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, it, onTestFailed } from 'vitest'
import { launchWebScaffold, type WebScaffold } from './scaffold.ts'
import { openSettings, saveFailureShot, ZH_BROWSER_LOCALE } from './support.ts'

const CAPTURE = process.env.CAPTURE_DOCS === '1'
const GUIDE = fileURLToPath(new URL('../../../docs/user/guide/', import.meta.url))

const LOCALES = {
  en: {
    welcomeKey: 'Add API Key',
    welcomeLater: 'Configure later',
    settings: 'Settings',
    models: 'Models',
    addProvider: 'Add model provider',
    modelsShot: 'providers-models-page.png',
    formShot: 'providers-custom-form.png',
  },
  zh: {
    welcomeKey: '添加 API Key',
    welcomeLater: '稍后配置',
    settings: '设置',
    models: '模型',
    addProvider: '添加模型提供商',
    modelsShot: 'providers-models-page.zh.png',
    formShot: 'providers-custom-form.zh.png',
  },
} as const

describe.skipIf(!CAPTURE)('docs screenshot capture', () => {
  let scaffold: WebScaffold | undefined

  beforeAll(async () => {
    scaffold = await launchWebScaffold({ deepSeekMissingCredential: true })
  })

  afterAll(async () => {
    await scaffold?.close()
  })

  for (const [locale, labels] of Object.entries(LOCALES)) {
    it(`captures the providers guide in ${locale}`, async () => {
      onTestFailed(() => saveFailureShot(page!, 'capture-' + locale))
      const browser = await chromium.launch()
      let page: import('playwright').Page | undefined
      try {
        page = await browser.newPage({
          viewport: { width: 1600, height: 850 },
          ...(locale === 'zh' ? { locale: ZH_BROWSER_LOCALE } : {}),
        })
        await page.goto(scaffold!.authenticatedUrl, { waitUntil: 'load' })

        // The missing-credential scaffold greets with the login step; wait for
        // it explicitly, then step past the credential card.
        const welcomeKey = page.getByRole('button', { name: labels.welcomeKey, exact: true })
        await welcomeKey.waitFor({ timeout: 30_000 })
        await welcomeKey.click()
        const later = page.getByRole('button', { name: labels.welcomeLater, exact: true })
        await later.waitFor({ timeout: 25_000 })
        await later.click()
        await later.waitFor({ state: 'detached', timeout: 15_000 })

        await openSettings(page, locale as 'en' | 'zh')
        const settings = page.getByRole('dialog', { name: labels.settings })
        await settings.waitFor({ timeout: 15_000 })
        await settings.getByRole('button', { name: labels.models, exact: true }).click()

        const add = settings.getByRole('button', { name: labels.addProvider })
        await add.waitFor({ timeout: 15_000 })
        await page.waitForTimeout(600) // let the models page settle before the shot
        await page.screenshot({ path: GUIDE + labels.modelsShot })

        await add.click()
        // The custom form is tall; give it a moment to lay out, then shoot the
        // dialog itself so the image keeps the guide's portrait proportions.
        await page.waitForTimeout(900)
        await settings.screenshot({ path: GUIDE + labels.formShot })
        await page.close()
      } finally {
        await browser.close()
      }
    })
  }
})
