import { expect, it } from 'vitest'

/**
 * The welcome page is a connection list, not a sign-in form.
 *
 * `docs/design/desktop-connections.md` §5.7 is the load-bearing rule: no API key
 * field, no sign-in form, no model selection. Those belong to a host and to the
 * identity an operator configures for it; the shell's job is to say which host
 * this window will show.
 *
 * The list itself is shared with the manager (§5.9), so these tests hold the
 * welcome surface's own properties: which channels it exposes, and that nothing
 * credential-shaped survives behind it.
 */

const { WELCOME_IPC } = await import('../src/welcome-api.ts')

it('exposes no credential channel at all', async () => {
  // §5.7: the sign-in form is gone, so its channels are gone with it. A leftover
  // channel is a surface that still exists.
  const channels = Object.values(WELCOME_IPC) as string[]
  for (const gone of ['save-api-key', 'start', 'cancel', 'copy-link']) {
    expect(channels.some(channel => channel.includes(gone)), gone).toBe(false)
  }
})

it('offers the connection list and the actions the page is for', () => {
  const channels = Object.keys(WELCOME_IPC)
  expect(channels).toContain('list')
  expect(channels).toContain('choose')
  expect(channels).toContain('add')
})

/**
 * Read the contract file with its comments removed: a comment explaining what the
 * page no longer offers would otherwise fail a search for that word, and the rule
 * is about the surface, not about the prose describing the surface.
 *
 * @param relative - path from the test file to the source file.
 * @returns the file's code without block or line comments.
 */
async function codeOf(relative: string): Promise<string> {
  const fs = await import('node:fs/promises')
  const source = await fs.readFile(new URL(relative, import.meta.url), 'utf8')
  return source.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '')
}

it('declares no operation that takes a secret', async () => {
  // The file's type surface is the contract the preload implements; a function
  // named for a credential would be one the page could call.
  expect(await codeOf('../src/welcome-api.ts')).not.toMatch(/saveApiKey|startSignIn|cancelSignIn|copySignInLink/u)
})

it('gives the page no model or provider choice', async () => {
  expect(await codeOf('../src/welcome-api.ts')).not.toMatch(/\bmodel\b|\bprovider\b/iu)
})

it('keeps visible copy in the shell dictionaries and denies network access', async () => {
  // The shell HTML is the surface both the entry and the manager share. Text
  // sitting between tags would be copy no dictionary carries, so it would not
  // translate; the CSP is what stops the page reaching the network at all, and
  // it is checked here because nothing else in this suite reads the shell.
  const fs = await import('node:fs/promises')
  const html = await fs.readFile(new URL('../renderer/welcome.html', import.meta.url), 'utf8')
  expect([...html.matchAll(/>([^<]*\p{L}[^<]*)</gu)]).toEqual([])
  expect(html).toContain("default-src 'none'")
  expect(html).toContain("form-action 'none'")
})
