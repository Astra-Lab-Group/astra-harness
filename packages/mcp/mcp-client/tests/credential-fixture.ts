/** In-memory credential references for template tests; every other operation is unexpected. */

import type { Context } from '@deepseek-ai/cordis'
import type { CredentialService } from '@astra-lab-group/astra-dsh-credentials'
import type {
  CredentialInfo, CredentialRef, ResolvedCredential,
} from '@astra-lab-group/astra-dsh-credentials'

/**
 * What the fixture offers: a resolver over {@link values}, and nothing else.
 *
 * The agent domain has no record half — records belong to the keyring — so a
 * record call reaching this fixture would be a test bug, not a stub to fill in.
 */
export interface TestCredentials {
  values: Map<string, string>
  resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined>
  describe(): Promise<CredentialInfo>
  set(): Promise<void>
  unset(): Promise<void>
}

/**
 * Mount the fixture as `ctx.agentCredentials`.
 * @param ctx - registrant context.
 */
export function TestCredentials(ctx: Context): void {
  const fixture: TestCredentials = {
    values: new Map<string, string>(),
    resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined> {
      const value = this.values.get(ref)
      return Promise.resolve(value === undefined ? undefined : { value, source: 'fixture' })
    },
    describe(): Promise<CredentialInfo> {
      throw new Error('unexpected credential description')
    },
    set(): Promise<void> {
      throw new Error('unexpected credential write')
    },
    unset(): Promise<void> {
      throw new Error('unexpected credential removal')
    },
  }

  ctx.provide('agentCredentials', fixture as unknown as CredentialService)
}
