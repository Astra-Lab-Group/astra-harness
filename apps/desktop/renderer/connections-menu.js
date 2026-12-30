/**
 * The menu document's script.
 *
 * It draws whatever rows the shell publishes and reports a choice back. It does
 * not read connections, does not know what a credential is, and cannot dial
 * anything — the shell decides what a choice means.
 *
 * Dismissal is the shell's to own as well: this view is hidden by the main
 * process, so Escape and the scrim-click both travel there rather than being
 * handled locally.
 */

const list = document.getElementById('rows')
const manage = document.getElementById('manage')

/** Draw one row. */
function rowElement(row) {
  const li = document.createElement('li')
  li.className = row.state === 'unreachable' ? 'unreachable' : ''

  const label = document.createElement('span')
  label.className = 'label'
  label.textContent = row.label
  li.append(label)

  const secondary = document.createElement('button')
  secondary.type = 'button'
  secondary.textContent = 'Switch'
  secondary.title = `Switch this window to ${row.label}`
  secondary.addEventListener('click', () => {
    void window.dshMenu?.choose(row.id, row.secondary)
  })

  const primary = document.createElement('button')
  primary.type = 'button'
  primary.className = 'primary'
  primary.textContent = 'Open'
  primary.title = `Open ${row.label} in a new window`
  primary.addEventListener('click', () => {
    void window.dshMenu?.choose(row.id, row.primary)
  })

  li.append(secondary, primary)

  if (row.detail !== undefined) {
    const detail = document.createElement('span')
    detail.className = 'detail'
    detail.textContent = row.detail
    li.append(detail)
  }
  return li
}

function paint(rows) {
  if (list === null) return
  list.replaceChildren()
  if (rows.length === 0) {
    const empty = document.createElement('li')
    empty.className = 'empty'
    empty.textContent = 'No connections yet.'
    list.append(empty)
    return
  }
  for (const row of rows) list.append(rowElement(row))
}

window.dshMenu?.onRows((rows) => { paint(rows) })
manage?.addEventListener('click', () => { void window.dshMenu?.manage() })

// A menu is dismissed with Escape wherever focus sits inside it.
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') void window.dshMenu?.dismiss()
})
