import assert from 'node:assert/strict'
import { describe, it } from 'vitest'
import {
  AH_AGENTS_HOME_ENV, AH_HOME_ENV, DSH_HOME_ENV, resolveAgentsHome, resolveDshHome,
} from '../src/index.ts'

/**
 * The alias rule: `AH_HOME` and `DSH_HOME` name one value. Either one alone
 * works; both together must agree, because a silent winner would make the other
 * name a lie.
 */
describe('brand alias', () => {
  it('resolves from the upstream name alone', () => {
    const home = resolveDshHome(undefined, { [DSH_HOME_ENV]: '/srv/agents/a' })
    assert.equal(home, '/srv/agents/a')
  })

  it('resolves from the brand name alone', () => {
    const home = resolveDshHome(undefined, { [AH_HOME_ENV]: '/srv/agents/a' })
    assert.equal(home, '/srv/agents/a')
  })

  it('accepts both names when they agree', () => {
    const home = resolveDshHome(undefined, {
      [DSH_HOME_ENV]: '/srv/agents/a',
      [AH_HOME_ENV]: '/srv/agents/a',
    })
    assert.equal(home, '/srv/agents/a')
  })

  it('refuses two names that disagree', () => {
    assert.throws(
      () => resolveDshHome(undefined, {
        [DSH_HOME_ENV]: '/srv/agents/a',
        [AH_HOME_ENV]: '/srv/agents/b',
      }),
      /name the same root but differ/,
    )
  })

  it('prefers an explicit path over either name', () => {
    const home = resolveDshHome('/explicit/root', {
      [DSH_HOME_ENV]: '/srv/agents/a',
      [AH_HOME_ENV]: '/srv/agents/a',
    })
    assert.equal(home, '/explicit/root')
  })

  it('applies the same rule to the shared root', () => {
    assert.equal(resolveAgentsHome(undefined, { [AH_AGENTS_HOME_ENV]: '/srv/shared' }), '/srv/shared')
    assert.throws(
      () => resolveAgentsHome(undefined, {
        DSH_AGENTS_HOME: '/srv/shared',
        [AH_AGENTS_HOME_ENV]: '/srv/other',
      }),
      /name the same root but differ/,
    )
  })

  it('treats a blank value as unset, like the upstream reader does', () => {
    assert.equal(
      resolveDshHome(undefined, { [AH_HOME_ENV]: '   ', [DSH_HOME_ENV]: '/srv/agents/a' }),
      '/srv/agents/a',
    )
  })
})
