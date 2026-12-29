/**
 * The manager panel's renderer.
 *
 * It renders what the main process gives it and reports what the user did; it does
 * not read the store, dial a backend, validate a draft, or decide what a dismissal
 * means. The panel cannot see the scrim it sits on and must not guess whether
 * closing it also closes a window.
 *
 * Kept dependency-free on purpose: this surface is small, and a framework here
 * would be a second component model for one list and one form.
 *
 * The editor expands in place (`docs/design/desktop-connections.md` §5.4 leaves the
 * form's position to implementation). In place rather than a dialog so the list
 * stays visible while a user types - the thing being edited is one row among
 * others, and hiding them would make an id collision or a duplicate default
 * invisible at the moment it matters.
 */
(function () {
  var root = document.getElementById('root')
  if (!root) throw new Error('connections manager: missing root')

  var state = { connections: [], busy: '', editing: null, problems: [] }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  function button(label, primary, onClick, disabled) {
    var b = el('button', primary ? 'primary' : '', label)
    b.type = 'button'
    if (disabled) b.disabled = true
    b.addEventListener('click', onClick)
    return b
  }

  function problemFor(field) {
    for (var i = 0; i < state.problems.length; i += 1) {
      if (state.problems[i].field === field) return state.problems[i].message
    }
    return undefined
  }

  function field(name, labelText, value, placeholder) {
    var wrap = el('div', 'field')
    var label = el('label', 'field__label', labelText)
    label.setAttribute('for', 'f-' + name)
    var input = el('input', 'field__input')
    input.id = 'f-' + name
    input.value = value
    input.type = 'text'
    if (placeholder) input.placeholder = placeholder
    input.addEventListener('input', function () { state.editing[name] = input.value })
    wrap.appendChild(label)
    wrap.appendChild(input)
    var problem = problemFor(name)
    if (problem) wrap.appendChild(el('p', 'field__problem', problem))
    return wrap
  }

  function editor() {
    var draft = state.editing
    var form = el('div', 'editor')
    form.appendChild(el('h2', 'editor__title', draft.existing ? 'Edit connection' : 'Add connection'))

    form.appendChild(field('id', 'Id', draft.id, 'orchestrator-a'))
    form.appendChild(field('label', 'Label', draft.label, 'Orchestrator A'))
    form.appendChild(field('url', 'Address', draft.url, 'http://orchestrator.example:9901'))
    form.appendChild(field('credential', 'Credential reference', draft.credential, 'env:ORCHESTRATOR_TOKEN'))
    form.appendChild(el('p', 'editor__hint',
      'A reference, never the secret: env:NAME or keyring:service/account.'))
    form.appendChild(field('role', 'Role (optional)', draft.role, 'orchestrator'))
    form.appendChild(field('trust', 'Trust (optional)', draft.trust, 'sdwan'))

    var check = el('label', 'editor__check')
    var box = el('input')
    box.type = 'checkbox'
    box.checked = draft.isDefault
    box.addEventListener('change', function () { state.editing.isDefault = box.checked })
    check.appendChild(box)
    check.appendChild(el('span', '', 'Default connection'))
    form.appendChild(check)

    var actions = el('div', 'editor__actions')
    actions.appendChild(button('Save', true, function () { save() }))
    actions.appendChild(button('Cancel', false, function () { state.editing = null; state.problems = []; render() }))
    if (draft.existing) {
      actions.appendChild(button('Remove', false, function () { remove(draft.id) }))
    }
    form.appendChild(actions)
    return form
  }

  function row(entry) {
    var container = el('div', 'row')

    var label = el('div', 'row__label')
    var status = el('span', 'row__status' + (entry.reachable === false ? ' row__status--unreachable' : ''))
    label.appendChild(status)
    label.appendChild(el('span', 'row__label-text', entry.label))
    if (entry.default) label.appendChild(el('span', 'row__badge', 'default'))
    container.appendChild(label)

    var address = el('div', 'row__address' + (entry.reachable === false ? ' row__address--failure' : ''),
      entry.reachable === false && entry.failureReason ? entry.failureReason : entry.url)
    container.appendChild(address)

    var actions = el('div', 'row__actions')
    actions.appendChild(button('Open', false, function () { choose(entry.id, 'open-in-new-window') }, state.busy !== ''))
    actions.appendChild(button('Switch', false, function () { choose(entry.id, 'switch-in-window') }, state.busy !== ''))
    if (!entry.default) {
      actions.appendChild(button('Set default', false, function () { setDefault(entry.id) }, state.busy !== ''))
    }
    actions.appendChild(button('Edit', false, function () {
      state.editing = {
        existing: true, id: entry.id, label: entry.label || '', url: entry.url || '',
        credential: entry.credential || '', role: entry.role || '', trust: entry.trust || '',
        isDefault: entry.default === true,
      }
      state.problems = []
      render()
    }, state.busy !== ''))
    container.appendChild(actions)

    return container
  }

  function render() {
    root.textContent = ''

    var panel = el('div', 'panel')
    var head = el('div', 'panel__head')
    head.appendChild(el('h1', 'panel__title', 'Connections'))
    head.appendChild(el('span', 'panel__count', String(state.connections.length)))
    panel.appendChild(head)

    var body = el('div', 'panel__body')
    if (state.editing) {
      body.appendChild(editor())
    } else if (state.connections.length === 0) {
      body.appendChild(el('div', 'empty', 'No connections yet.'))
    } else {
      state.connections.forEach(function (entry) { body.appendChild(row(entry)) })
    }
    panel.appendChild(body)

    var foot = el('div', 'panel__foot')
    if (!state.editing) {
      foot.appendChild(button('Add connection', true, function () {
        state.editing = {
          existing: false, id: '', label: '', url: '', credential: '', role: '', trust: '', isDefault: false,
        }
        state.problems = []
        render()
      }))
    }
    foot.appendChild(button('Done', false, function () { window.dshManager.dismiss() }))
    panel.appendChild(foot)

    root.appendChild(panel)
  }

  function choose(id, action) {
    state.busy = id
    render()
    Promise.resolve(window.dshManager.choose(id, action))
      .catch(function () { /* main reports */ })
      .then(function () { state.busy = ''; render() })
  }

  function save() {
    var draft = state.editing
    var payload = {
      id: draft.id, label: draft.label, url: draft.url, credential: draft.credential,
      role: draft.role, trust: draft.trust, isDefault: draft.isDefault,
    }
    state.busy = 'save'
    render()
    Promise.resolve(window.dshManager.save(payload)).then(function (result) {
      state.busy = ''
      if (result && result.ok) {
        state.editing = null
        state.problems = []
        window.dshManager.ready()
      } else {
        state.problems = (result && result.problems) || [{ field: 'id', message: 'the store refused this entry' }]
      }
      render()
    })
  }

  function setDefault(id) {
    state.busy = 'set-default'
    state.problems = []
    render()
    Promise.resolve(window.dshManager.setDefault(id)).then(function (result) {
      state.busy = ''
      if (!result || !result.ok) {
        state.problems = (result && result.problems) || [{ field: 'id', message: 'the entry could not be marked default' }]
      }
      render()
    }).catch(function () {
      state.busy = ''
      state.problems = [{ field: 'id', message: 'the entry could not be marked default' }]
      render()
    })
  }

  function remove(id) {
    state.busy = 'remove'
    render()
    Promise.resolve(window.dshManager.remove(id)).then(function (result) {
      state.busy = ''
      if (result && result.ok) {
        state.editing = null
        state.problems = []
        window.dshManager.ready()
      } else {
        state.problems = (result && result.problems) || [{ field: 'id', message: 'the entry could not be removed' }]
      }
      render()
    })
  }

  window.dshManager.onState(function (next) {
    state.connections = next.connections || []
    render()
  })

  render()
  window.dshManager.ready()
})()
