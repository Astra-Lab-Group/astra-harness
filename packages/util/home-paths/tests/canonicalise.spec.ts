import assert from 'node:assert/strict'
import { describe, it } from 'vitest'
import {
  AH_AGENTS_HOME_ENV, AH_HOME_ENV, AGENTS_HOME_ENV, canonicaliseHomeAliases, DSH_HOME_ENV,
} from '../src/index.ts'

/**
 * Canonicalisation is what makes the alias a name for one value rather than a
 * second variable to maintain: after it runs, both spellings carry the same
 * value in the environment, so a third-party plugin reading only the upstream
 * name sees exactly what we resolved.
 */
describe('canonicalising the home aliases', () => {
  it('gives both names the resolved value when only the brand name is set', () => {
    const env: Record<string, string | undefined> = { [AH_HOME_ENV]: '/srv/ah/instance' }
    const result = canonicaliseHomeAliases(env)
    assert.equal(result.home, '/srv/ah/instance')
    assert.equal(env[DSH_HOME_ENV], '/srv/ah/instance')
    assert.equal(env[AH_HOME_ENV], '/srv/ah/instance')
  })

  it('gives both names the resolved value when only the upstream name is set', () => {
    const env: Record<string, string | undefined> = { [DSH_HOME_ENV]: '/srv/ah/instance' }
    canonicaliseHomeAliases(env)
    assert.equal(env[AH_HOME_ENV], '/srv/ah/instance')
  })

  it('fills the default into both names when neither is set', () => {
    const env: Record<string, string | undefined> = {}
    const result = canonicaliseHomeAliases(env)
    assert.equal(env[DSH_HOME_ENV], result.home)
    assert.equal(env[AH_HOME_ENV], result.home)
  })

  it('canonicalises the shared root the same way', () => {
    const env: Record<string, string | undefined> = { [AH_AGENTS_HOME_ENV]: '/srv/agents' }
    const result = canonicaliseHomeAliases(env)
    assert.equal(result.agentsHome, '/srv/agents')
    assert.equal(env[AGENTS_HOME_ENV], '/srv/agents')
    assert.equal(env[AH_AGENTS_HOME_ENV], '/srv/agents')
  })

  it('refuses to canonicalise two names that disagree', () => {
    assert.throws(
      () => canonicaliseHomeAliases({ [DSH_HOME_ENV]: '/srv/a', [AH_HOME_ENV]: '/srv/b' }),
      /name the same root but differ/,
    )
  })
})
