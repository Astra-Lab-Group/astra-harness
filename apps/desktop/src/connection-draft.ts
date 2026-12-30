/**
 * The shape an edit takes before it is an entry.
 *
 * `docs/design/desktop-connections.md` §3.4 fixes the fields; §3.6 fixes that a
 * credential is a reference and never a value. The editor holds strings, because a
 * form holds strings, and this is where a string becomes a record or an
 * explanation.
 *
 * Validation is a pure function on purpose. The form, the IPC handler and the write
 * path all ask it, so a form cannot accept what the store would refuse or refuse
 * what it would accept - the store validates again on write, and this is the early
 * copy that tells the user before they commit.
 *
 * @module connection-draft
 */

/** One problem with a draft, addressed to the field that carries it. */
export interface DraftProblem {
  readonly field: 'id' | 'label' | 'url' | 'credential'
  readonly message: string
}

/** What the editor holds while a user types. */
export interface ConnectionDraft {
  readonly id: string
  readonly label: string
  readonly url: string
  readonly credential: string
  readonly role: string
  readonly trust: string
  readonly isDefault: boolean
}

/**
 * An empty draft.
 *
 * @returns a draft with every field blank, ready for a new entry.
 */
export function emptyDraft(): ConnectionDraft {
  return { id: '', label: '', url: '', credential: '', role: '', trust: '', isDefault: false }
}

/**
 * A draft pre-filled from an entry, for editing.
 *
 * @param entry - the entry being edited.
 * @returns the draft that reproduces it.
 */
export function draftFromEntry(entry: {
  id: string
  label?: string
  url?: string
  credential?: string
  role?: string
  trust?: string
  default?: boolean
}): ConnectionDraft {
  return {
    id: entry.id,
    label: entry.label ?? '',
    url: entry.url ?? '',
    credential: entry.credential ?? '',
    role: entry.role ?? '',
    trust: entry.trust ?? '',
    isDefault: entry.default === true,
  }
}

// A symbol is written unquoted, so it ends at whitespace, a paren, or a quote.
const SYMBOL_SAFE = /^[^\s()"'`,;]+$/u
// `readAtom` turns a token matching these into a number or a boolean, so an id
// shaped like one would come back as something that is not a symbol.
// `1leading` stays a symbol: it matches neither pattern.
const NOT_A_SYMBOL = /^(?:-?\d+(?:\.\d+)?|#t|#f)$/u
const CREDENTIAL_REFERENCE = /^(?:env:|keyring:)/u
const ROLES = new Set(['orchestrator', 'executor', 'guardian'])
const TRUST = new Set(['loopback', 'lan', 'sdwan', 'external'])

/**
 * Everything wrong with a draft.
 *
 * @param draft - what the user has typed.
 * @returns one problem per field, each saying what to change.
 */
export function validateDraft(draft: ConnectionDraft): DraftProblem[] {
  const problems: DraftProblem[] = []

  const id = draft.id.trim()
  if (id === '') problems.push({ field: 'id', message: 'an id is required' })
  else if (!SYMBOL_SAFE.test(id)) {
    problems.push({ field: 'id', message: 'the id cannot contain spaces, quotes, commas or parentheses' })
  } else if (NOT_A_SYMBOL.test(id)) {
    problems.push({ field: 'id', message: 'the id cannot be a bare number or boolean' })
  }

  const url = draft.url.trim()
  if (url === '') problems.push({ field: 'url', message: 'an address is required' })
  else {
    let parsed: URL | undefined
    try { parsed = new URL(url) } catch { parsed = undefined }
    if (parsed === undefined) problems.push({ field: 'url', message: 'the address is not a URL' })
    else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      problems.push({ field: 'url', message: `a connection speaks http or https, not ${parsed.protocol}` })
    }
  }

  const credential = draft.credential.trim()
  if (credential !== '' && !CREDENTIAL_REFERENCE.test(credential)) {
    // §3.6: the shell stores references, never values. Saying so is friendlier
    // than accepting a secret and then losing it on the next read.
    problems.push({
      field: 'credential',
      message: 'the credential is a reference such as env:TOKEN or keyring:service/account, never the secret itself',
    })
  }

  if (draft.role.trim() !== '' && !ROLES.has(draft.role.trim())) {
    problems.push({ field: 'label', message: `role must be one of ${[...ROLES].join(', ')}` })
  }
  if (draft.trust.trim() !== '' && !TRUST.has(draft.trust.trim())) {
    problems.push({ field: 'label', message: `trust must be one of ${[...TRUST].join(', ')}` })
  }

  return problems
}

/**
 * Turn a validated draft into a store entry.
 *
 * Blank optional fields are omitted rather than written empty: the document's shape
 * omits absent fields (§3.3), and an empty string is not an absent one.
 *
 * @param draft - a draft `validateDraft` accepted.
 * @returns the entry to write.
 */
export function draftToEntry(draft: ConnectionDraft): {
  id: string
  label?: string
  kind: 'attach'
  role?: 'orchestrator' | 'executor' | 'guardian'
  trust?: 'loopback' | 'lan' | 'sdwan' | 'external'
  url: string
  credential?: string
  default?: boolean
} {
  const role = draft.role.trim()
  const trust = draft.trust.trim()
  const label = draft.label.trim()
  const credential = draft.credential.trim()
  return {
    id: draft.id.trim(),
    ...(label === '' ? {} : { label }),
    kind: 'attach',
    ...(role === '' ? {} : { role: role as 'orchestrator' | 'executor' | 'guardian' }),
    ...(trust === '' ? {} : { trust: trust as 'loopback' | 'lan' | 'sdwan' | 'external' }),
    url: draft.url.trim(),
    ...(credential === '' ? {} : { credential }),
    ...(draft.isDefault ? { default: true } : {}),
  }
}
