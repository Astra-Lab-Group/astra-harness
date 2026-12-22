/**
 * The welcome page: a connection list, shown when the shell cannot proceed.
 *
 * `docs/design/desktop-connections.md` §5.4 fixes the content - a title, one
 * sentence, the list - and §5.5 the empty state. The layout follows the shape this
 * window already had before the rewrite: a brand row, a centred tagline area, and a
 * fixed action block at the bottom. That is a Swiss skeleton - one grid, one
 * measure, hierarchy from size and space - and replacing it with a bare list is
 * what made the first attempt read as an unstyled page.
 *
 * Two actions, not one: a user who wants the local backend should not have to
 * create a connection entry to get it, and a user who wants a remote one should
 * not have to know that local is the default. Both are first-class.
 *
 * @module WelcomePage
 */
import { useEffect, useState } from 'react'
import type { WelcomeApi, WelcomeConnection, WelcomeState } from '../welcome-api.ts'

/**
 * Render the welcome page.
 *
 * @param props.api - isolated preload API; it carries no credential.
 * @returns the brand, the list or its empty state, and the two actions.
 */
export function Welcome({ api }: { api: WelcomeApi }) {
  const [state, setState] = useState<WelcomeState>({ connections: [] })
  const [busy, setBusy] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    document.documentElement.lang = api.id
    let live = true
    void api.listConnections().then((next) => {
      if (!live) return
      setState(next)
      setLoaded(true)
    }).catch(() => { if (live) setLoaded(true) })
    const stop = api.onState((next) => { setState(next) })
    return () => { live = false; stop() }
  }, [api])

  const choose = (id: string, action: 'open-in-new-window' | 'switch-in-window'): void => {
    setBusy(id)
    void api.choose(id, action).catch(() => undefined).then(() => { setBusy('') })
  }

  const hasConnections = state.connections.length > 0

  return (
    <main className="welcome">
      <header className="welcome__brand">
        {/* A mark, not a wordmark: the shipped brand SVG draws the previous
            product's glyph, and a page carrying another product's name is worse
            than one carrying a neutral device. One element, so the real asset
            drops in without touching the layout. */}
        <span className="welcome__mark" aria-hidden="true" />
        <h1 className="welcome__title">{api.messages.welcomeTitle}</h1>
      </header>

      <section className="welcome__body">
        <p className="welcome__lede">{api.messages.welcomeDescription}</p>
        {hasConnections ? (
          <ul className="welcome__list">
            {state.connections.map(entry => row(entry, busy, choose))}
          </ul>
        ) : (
          <p className="welcome__empty">
            {loaded ? (api.messages.welcomeEmpty ?? 'No connections yet.') : ''}
          </p>
        )}
      </section>

      <footer className="welcome__actions">
        <button className="action action--primary" type="button" onClick={() => { void api.add() }}>
          {api.messages.welcomeAddConnection ?? 'Add a connection'}
        </button>
        <button className="action" type="button" onClick={() => { void api.useLocal() }}>
          {api.messages.welcomeUseLocal ?? 'Use the local backend'}
        </button>
        <button className="action action--quiet" type="button" onClick={() => { void api.openManager() }}>
          {api.messages.welcomeManage ?? 'Manage connections'}
        </button>
      </footer>
    </main>
  )
}

/**
 * One row: label and address on the left, its two actions on the right.
 *
 * An unreachable row shows its reason where the address would sit, because the
 * reason answers the question the address raises, and it keeps its actions rather
 * than hiding them - hiding is a second way of saying what the row has already
 * said once (§5.6).
 *
 * @param entry - the connection this row draws.
 * @param busy - the id currently being acted on, if any.
 * @param choose - reports a choice; the main process decides what it means.
 * @returns the row element.
 */
function row(
  entry: WelcomeConnection,
  busy: string,
  choose: (id: string, action: 'open-in-new-window' | 'switch-in-window') => void,
) {
  const unreachable = entry.reachable === false
  return (
    <li className="row" key={entry.id}>
      <span className={unreachable ? 'row__dot row__dot--hollow' : 'row__dot'} aria-hidden="true" />
      <span className="row__label">{entry.label}</span>
      {entry.default === true ? <span className="row__badge">default</span> : null}
      <span className={unreachable ? 'row__address row__address--failure' : 'row__address'}>
        {unreachable && entry.failureReason !== undefined ? entry.failureReason : entry.url}
      </span>
      <span className="row__actions">
        <button className="row__action" type="button" disabled={busy === entry.id}
          onClick={() => { choose(entry.id, 'switch-in-window') }}>
          Connect
        </button>
      </span>
    </li>
  )
}
