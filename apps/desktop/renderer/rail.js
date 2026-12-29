/**
 * The rail's own script.
 *
 * The rail holds one button. Pressing it toggles the connection menu, and the
 * button's appearance follows the state - that is the whole of the rail's
 * behaviour; the menu and the connection list belong to the shell's menu surface,
 * not here.
 *
 * The state comes from the main process, never from a local guess: the menu can be
 * dismissed by clicking its scrim or pressing Escape, and the button has to follow
 * those too.
 *
 * `enabled` is the shell saying an overlay covers the window. The rail dims with
 * the page and stops responding, but stays rendered - a hole where a column of
 * chrome used to be would read as a rendering fault, not as a dimmed window.
 */

const button = document.getElementById('connections')

/** Mirror the main process's menu state onto the button. */
function paint(open) {
  if (button === null) return
  button.setAttribute('aria-expanded', open ? 'true' : 'false')
}

/** Dim and disable, or restore. */
function paintEnabled(enabled) {
  document.body.toggleAttribute('data-disabled', !enabled)
}

paint(false)

button?.addEventListener('click', () => {
  // A disabled rail must not act even if the pointer somehow reaches it.
  if (document.body.hasAttribute('data-disabled')) return
  const next = button.getAttribute('aria-expanded') !== 'true'
  paint(next)
  void window.dshRail?.setMenuOpen(next)
})

window.dshRail?.onMenuState((open) => { paint(open) })
window.dshRail?.onEnabled((enabled) => { paintEnabled(enabled) })
