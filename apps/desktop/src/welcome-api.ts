/**
 * Operations available to the isolated native welcome renderer.
 *
 * The welcome page is a connection list, not a sign-in form
 * (`docs/design/desktop-connections.md` §5.7). It draws entries and reports a
 * choice; it holds no credential, offers no provider and selects no model. Those
 * belong to a host and to the identity configured for it, and a form here would
 * put a host's configuration in the shell's hands.
 *
 * @module welcome-api
 */

/** Private native welcome channels, installed only while its window exists. */
export const WELCOME_IPC = {
  list: 'dsh-welcome:list',
  choose: 'dsh-welcome:choose',
  add: 'dsh-welcome:add',
  openManager: 'dsh-welcome:open-manager',
  useLocal: 'dsh-welcome:use-local',
  state: 'dsh-welcome:state',
} as const

/** One row the welcome page draws; it reads no other field. */
export interface WelcomeConnection {
  readonly id: string
  readonly label: string
  readonly url: string
  readonly default?: boolean
  readonly reachable?: boolean
  readonly failureReason?: string
}

/** What the page is given to draw. */
export interface WelcomeState {
  readonly connections: readonly WelcomeConnection[]
}

/**
 * Decide whether a launch needs the welcome entry.
 *
 * The page appears in exactly three cases (§5.9): no entries, no entry marked
 * default, or a default that cannot be reached. Any other launch goes straight to
 * its backend - a shell that shows a chooser when it already knows where to go is
 * asking a question it answered itself.
 *
 * @param state - the entries the store holds, with reachability already resolved.
 * @returns true only when the shell cannot proceed on its own.
 */
export function needsWelcome(state: WelcomeState): boolean {
  if (state.connections.length === 0) return true
  const fallback = state.connections.find(connection => connection.default === true)
  if (fallback === undefined) return true
  return fallback.reachable === false
}

/**
 * The renderer receives localized copy and connection operations.
 *
 * There is deliberately no `saveApiKey`, `startSignIn`, `cancelSignIn` or
 * `copySignInLink`: the surface that used them is gone, and a channel left behind
 * is a surface that still exists.
 */
export type WelcomeApi = {
  /** Copy for the page's own labels. */
  readonly messages: Readonly<Record<string, string>>
  /** Locale identifier, so the document can declare its language. */
  readonly id: string
  /** @returns the entries to draw. */
  listConnections(): Promise<WelcomeState>
  /** @param id - the entry to open. @param action - where it opens. */
  choose(id: string, action: 'open-in-new-window' | 'switch-in-window'): Promise<void>
  /** Open the entry editor. */
  add(): Promise<void>
  /** Leave the page for the manager, when a user wants to manage rather than choose. */
  openManager(): Promise<void>
  /**
   * Start the shell's own local backend, without creating an entry.
   *
   * A user who only wants the local agent should not have to maintain a
   * connection list. Writes nothing: a click is not a configuration change.
   */
  useLocal(): Promise<void>
  /** @param listener - state recipient. @returns subscription disposer. */
  onState(listener: (state: WelcomeState) => void): () => void
}
