import { expect, it } from 'vitest'

/**
 * The window no longer loads the host page; a child view does.
 *
 * These assertions exist because the failure mode is silent: if navigation keeps
 * targeting the window, the app shows an empty shell with no error, and every
 * type still checks.
 *
 * See `docs/design/desktop-chrome.md` §1.1.
 */

it('navigates the host view, not the window', async () => {
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const source = readFileSync(join(import.meta.dirname, '..', 'src', 'main.ts'), 'utf8')

  // The navigation path must reach for the view's webContents.
  expect(source).toContain('hostView?.webContents')
  // And the view must be created with the window.
  expect(source).toContain('ensureHostView(window, appPreload)')
})

it('keeps exactly one place that creates the host view', async () => {
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const source = readFileSync(join(import.meta.dirname, '..', 'src', 'main.ts'), 'utf8')
  const creations = source.match(/createHostView\(/g) ?? []
  expect(creations).toHaveLength(1)
})
