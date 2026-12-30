import { expect, it } from 'vitest'

/**
 * What marking an entry default means for the other entries.
 *
 * The store refuses a document with two defaults, so "set this one default" is not an
 * assignment - it is a move. Exactly one entry ends up marked, and which one is the
 * whole question. Getting it wrong produces a file the parser rejects, which is the
 * failure this exists to prevent: the manager would save, the next read would throw, and
 * the connection list would be empty with an error in the log.
 *
 * It is a pure function because the rule has no dependencies: given entries and an id,
 * the result is determined. The file write, the IPC channel and the button are all
 * downstream of a decision that can be checked without any of them.
 *
 * @module mark-default
 */

const { markDefault } = await import('../src/mark-default.ts')

const entry = (id: string, isDefault = false) => ({ id, default: isDefault })

it('marks the chosen entry and clears the one that held it', () => {
  const result = markDefault([entry('a', true), entry('b'), entry('c')], 'b')
  expect(result.map(e => [e.id, e.default === true])).toEqual([
    ['a', false],
    ['b', true],
    ['c', false],
  ])
})

it('leaves entries that were not default untouched', () => {
  // Order and identity matter: the list is written back to the file, so a rewrite that
  // reorders or renames entries would be a destructive save.
  const result = markDefault([entry('a'), entry('b'), entry('c')], 'c')
  expect(result.map(e => e.id)).toEqual(['a', 'b', 'c'])
})

it('changes nothing when the entry is already default', () => {
  // A write that alters nothing is still a write: it rewrites the file, and a crash
  // mid-write is a risk taken for no effect. Returning the input unchanged lets the
  // caller skip it.
  const input = [entry('a', true), entry('b')]
  expect(markDefault(input, 'a')).toBe(input)
})

it('returns the entries unchanged when the id is not there', () => {
  // An unknown id is a stale row - the file changed under the panel. Refusing to write
  // is right: guessing which entry was meant would mark the wrong one.
  const input = [entry('a', true), entry('b')]
  expect(markDefault(input, 'missing')).toBe(input)
})

it('never produces two defaults', () => {
  // The parser's hard rule. Whatever the input, the output has at most one.
  const result = markDefault([entry('a', true), entry('b', true), entry('c')], 'c')
  expect(result.filter(e => e.default === true)).toHaveLength(1)
  expect(result.find(e => e.default === true)?.id).toBe('c')
})
