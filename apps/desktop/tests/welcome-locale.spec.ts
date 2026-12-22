import { describe, expect, it } from 'vitest'
import { en, zh, ja, es, fr, de, ru, pt } from '../src/locale.ts'

/**
 * Welcome-page strings must be translated, not merely present.
 *
 * `locale.spec.ts` checks that each dictionary has the same *keys* as English and that
 * placeholders survive. Neither notices a value left in English: a key can exist in all
 * eight dictionaries and carry the English string in seven of them. That is how four
 * welcome-page strings shipped untranslated while every locale test passed - the keys
 * were all there, and only their values were wrong.
 *
 * The list covers what the welcome page renders, because that is where it happened and
 * because it is the first thing an operator reads. It is not a general rule about every
 * key; a key belongs here when leaving it in English would be visible to a reader.
 *
 * @module welcome-locale-coverage
 */

/** The dictionaries, paired with the language they are meant to be in. */
const translated: ReadonlyArray<readonly [string, Record<string, string>]> = [
  ['zh-CN', zh],
  ['ja', ja],
  ['es', es],
  ['fr', fr],
  ['de', de],
  ['ru', ru],
  ['pt', pt],
]

/** What the welcome page renders, and so what a reader in another language reads. */
const visibleKeys = ['welcomeEmpty', 'welcomeAddConnection', 'welcomeUseLocal', 'welcomeManage'] as const

describe('welcome page strings are translated, not merely present', () => {
  it.each(translated)('%s carries its own wording for every visible key', (id, messages) => {
    for (const key of visibleKeys) {
      const value = messages[key]
      expect(value, `${id}.${key} is missing`).toBeTypeOf('string')
      // The failure this exists for: the key present, the value still English.
      expect(value, `${id}.${key} is still the English string`).not.toBe(en[key])
    }
  })

  it('keeps the product name untranslated, because it is a name', () => {
    // `welcomeTitle` is deliberately identical in every dictionary. Asserting that stops
    // a well-meaning edit from localising the product itself, which is the opposite
    // mistake from leaving a sentence in English.
    for (const [, messages] of translated) {
      expect(messages.welcomeTitle).toBe(en.welcomeTitle)
      expect(messages.welcomeTitle).toContain('Astra Harness')
    }
  })
})
