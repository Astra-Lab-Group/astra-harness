import { expect, it } from 'vitest'

/**
 * What the entry editor accepts.
 *
 * `docs/design/desktop-connections.md` §3.4 fixes the fields and which are
 * required: `id`, `kind`, `url`; everything else may be absent. §3.6 fixes that a
 * credential is a *reference* - `env:NAME` or `keyring:ENTRY` - and never a value,
 * because the desktop does not store secrets.
 *
 * Validation lives in a pure function so the form, the IPC handler and the write
 * path all agree. A form that accepted what the store would refuse, or refused what
 * it would accept, is the drift this module exists to prevent.
 */

const { validateDraft, draftToEntry, emptyDraft } = await import('../src/connection-draft.ts')

/** A draft with overrides, so each test states only what it is about. */
const draft = (over: Record<string, unknown> = {}) => ({ ...emptyDraft(), ...over })

it('accepts a minimal entry: an id, a label and an address', () => {
  const problems = validateDraft(draft({ id: 'orchestrator-a', label: 'Orchestrator A', url: 'http://orchestrator.example:9901' }))
  expect(problems).toEqual([])
})

it('refuses an id the file format cannot hold', () => {
  // `id` is written as a bare symbol, so it cannot contain spaces or start with a
  // digit - a symbol that parses as something else would rename the entry.
  // `1leading` is a legal symbol: the reader only converts tokens matching a
  // number or a boolean, so this list names the shapes that would change type.
  for (const id of ['', 'has space', '123', '#t', 'with(paren', 'with,comma']) {
    expect(validateDraft(draft({ id, url: 'http://127.0.0.1:9901' })).some(p => p.field === 'id'), id).toBe(true)
  }
})

it('refuses an address that is not http or https', () => {
  for (const url of ['', 'not a url', 'ftp://host', 'file:///etc/passwd']) {
    expect(validateDraft(draft({ id: 'a', url })).some(p => p.field === 'url'), url).toBe(true)
  }
})

it('accepts a credential reference and refuses a literal secret', () => {
  // §3.6: the shell never stores a value. A draft that looks like one is refused
  // with an explanation, because silently dropping it would lose the user's work.
  expect(validateDraft(draft({ id: 'a', url: 'http://h:1', credential: 'env:TOKEN' }))).toEqual([])
  expect(validateDraft(draft({ id: 'a', url: 'http://h:1', credential: 'keyring:astra/instance' }))).toEqual([])
  const literal = validateDraft(draft({ id: 'a', url: 'http://h:1', credential: 'sk-abcdef123456' }))
  expect(literal.some(p => p.field === 'credential')).toBe(true)
})

it('names the field and says what is wrong, rather than a bare rejection', () => {
  const problems = validateDraft(draft({ id: '', url: 'nope' }))
  expect(problems.map(p => p.field).sort()).toEqual(['id', 'url'])
  for (const problem of problems) expect(problem.message.length).toBeGreaterThan(0)
})

it('builds an entry that omits blank optional fields', () => {
  const entry = draftToEntry(draft({ id: 'a', label: 'A', url: 'http://h:1', credential: '', role: '', trust: '' }))
  expect(entry).toEqual({ id: 'a', label: 'A', kind: 'attach', url: 'http://h:1' })
})

it('carries default only when the box is ticked', () => {
  expect(draftToEntry(draft({ id: 'a', url: 'http://h:1' })).default).toBeUndefined()
  expect(draftToEntry(draft({ id: 'a', url: 'http://h:1', isDefault: true })).default).toBe(true)
})
