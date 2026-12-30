# Desktop connection management

English | [中文](desktop-connections.zh.md)

Status: design; this document fixes the structure, the contract, and the tests the contract constrains, and the implementation has not started. Scope: how the desktop shell (`apps/desktop`) stores, selects, and switches the agent instance it connects to; the agent's own composition, the host's interface, and A2A/ACP peer routing are outside this document.

## 1. Problem and boundary

The desktop window decides which host to connect to at startup, and from then on the window is that host's page. Changing backend means editing `~/.config/@deepseek-ai/dsh-desktop/connections.yml` by hand and restarting. Two agents side by side is not possible.

This document fixes: the storage format for connection entries, the contract for resolution and switching, the semantics of the two actions, where the interface entry point lives and how reachable it must be, and which test constrains each contract. Implementation detail — components, styling, IPC channel names — is outside its scope.

## 2. One structural constraint

**The window's identity is the document it loads.** A different backend is a different origin, so the page must reload. That produces two actions with different semantics, which must not collapse into one button:

| Action | Cost |
|:--|:--|
| Switch in this window | Reload another origin; drafts, scroll position, and open panes are lost |
| Open in a new window | The new window loads the other origin; the current window is untouched |

The lossless path should be the primary one.

```mermaid
flowchart LR
  A[Welcome<br/>not connected] -->|switch in window| B[Host A page]
  A -->|open in new window| C[New window<br/>Host B page]
  B -->|switch in window| C2[Same window<br/>Host B page]
  B -->|open in new window| D[New window<br/>Host B page]
  C2 -.drafts and scroll lost.-> C2
```

## 3. Storage

### 3.1 Ownership

`connections.yml` was introduced by a commit in this repository, not by upstream DSH:

```
author  = Alrcatraz
subject = feat(desktop): resolve which host the window attaches to
```

Under the configuration format discipline, the single source of truth for configuration this repository owns is Guile Scheme. The file becomes `connections.scm`, and the YAML retires.

### 3.2 Location

```
~/.config/@deepseek-ai/dsh-desktop/connections.scm
```

### 3.3 Shape

Plain S-expression data with no Guile code, read directly as a data subset by the consumer:

```scheme
(connections
  (schema 1)
  (entries
    (connection
      (id orchestrator-a)
      (label "Orchestrator A")
      (kind attach)
      (role orchestrator)
      (trust sdwan)
      (url "http://orchestrator.example:9901")
      (credential env:ORCHESTRATOR_TOKEN)
      (default #t))
    (connection
      (id angelia-loopback)
      (label "Angelia (local)")
      (kind attach)
      (role orchestrator)
      (trust loopback)
      (url "http://127.0.0.1:9901")
      (default #f))))
```

The document head is `connections`, the collection field is `entries`, and the record head is `connection`. All three differ — a shared name lets a one-record collection read as a field value, see §7.3.

### 3.4 Fields

| Field | Required | Meaning |
|:--|:--|:--|
| `id` | yes | Stable identifier; window commands, IPC, and logs reference it |
| `label` | yes | Shown in the interface; may differ from `id` |
| `kind` | yes | Only `attach` in this design; `spawn` is reserved and unused |
| `role` | no | `orchestrator` / `executor` / `guardian`, for grouping and filtering only |
| `trust` | no | `loopback` / `lan` / `sdwan` / `external`, for risk display |
| `url` | yes | Host endpoint, port included |
| `credential` | no | A **reference**, never a value: `env:NAME` or `keyring:ENTRY` |
| `default` | no | At most one is true |

### 3.5 No identity field

One instance is one profile plus its identity patches, and that is one listening endpoint. The endpoint and the identity correspond structurally, so the field carries no runtime value.

Reconsider if one gateway can ever front several identities.

### 3.6 No stored secrets

Entries hold `env:` or `keyring:` references. The launch environment or the credential store supplies the value; the desktop never reads it and never writes it.

## 4. Resolution and switching contract

### 4.1 Startup resolution

```
--attach <id|url>  →  that connection, or an ad-hoc URL
default: true      →  the entry marked as default
otherwise          →  start a local host
```

This order does not change. The only change: **resolution is no longer a startup-only event; it can also happen as a re-dial.**

### 4.2 Action contract

| Action | Contract |
|:--|:--|
| `switchInWindow(id)` | Reload the current window to that connection. Warn that drafts will be lost before doing it |
| `openInNewWindow(id)` | A new window loads that connection. The current window is unaffected |
| `setDefault(id)` | Rewrite the `default` field. Happens only while editing an entry |
| `saveEntry(entry)` | Validate, then write `connections.scm` |
| `removeEntry(id)` | Delete the entry; removing the last one is a legal state |
| `testReachability(id)` | Dial without staying attached, and report the failure reason |

**Failure is a no-op.** An unparseable URL, an unresolvable credential, or a failed dial leaves the current window where it was; a blank window never appears.

**Switching and opening windows never write the file.** `default` is the launch target the operator declares, read once at startup. A click is not a durable configuration change.

### 4.3 One definition, two mount points

Requirement: the manager and both actions must be reachable for the whole time the window exists, **including before any connection is established** — from the moment the window opens.

So the manager is written once and mounted twice:

| Moment | Window shows | Mount |
|:--|:--|:--|
| Before connecting | the shell's own welcome page | rendered directly in the welcome page |
| After connecting | the host's page (another origin) | an overlay, modelled on `preload-mandatory-overlay.ts` |

The overlay mechanism already exists in the tree: a fixed-position `div`, a **closed shadow root** (the host's CSS and JavaScript cannot reach in), an iframe pointing at `dsh-app://shell/*.html` (the shell's own origin), and a private `MessagePort` carrying commands. Its own comment states why it exists: **the shared product DOM is not a tamper-proof display.**

Both actions travel one IPC. It works before a connection exists — the target is then simply "dial that connection".

### 4.4 Writes go through one module

Every write path goes through one module (serialiser plus atomic replace: write a temporary file, `fsync`, `rename`). Several writers editing one file directly overwrite each other.

The only serialiser is `write` from the published `@astra-lab-group/astra-dsh-util-sexp` package. A second way to spell an S-expression does not appear in this repository.

## 5. Interface contract

### 5.1 Entry point

The first mount point is the welcome page. It is the only shell-owned surface today, so it works without any overlay machinery.

```mermaid
flowchart TD
  subgraph Welcome page
    L[Connection list]
    A[Add connection]
  end
  L -->|row primary action| N[Open in new window]
  L -->|row secondary action| S[Switch in window<br/>with loss warning]
  A --> E[Entry editor]
  E --> D[default checkbox<br/>only editable here]
```

The list is the managed object, not a settings form behind a button.

### 5.2 What the list shows

| State | Display |
|:--|:--|
| Reachable | Normal |
| Unreachable | Shown with the failure reason; never hidden |
| Credential reference unresolvable | Shown and annotated; the dial is refused |

Hiding an unreachable entry reads as "it does not exist".

### 5.3 What this does not do

- **It does not manage connections inside the host's own interface.** Connections belong to the shell, not to any host. Editing shell configuration from inside the host you are leaving inverts the ownership.
- **It does not open a separate management window.** The overlay inside the existing window already solves the same problem.

### 5.4 Layout

The page is a title, one sentence, and the list. Nothing else occupies the window: no brand panel, no illustration, no secondary navigation. The rail stays on the left because choosing a backend is what this page is for, and the rail is where that choice lives once the page is gone.

```
        Connections

        One sentence naming what this list is.

        ┌──────────────────────────────────────────┐
        │ orchestrator-a        local     ● reachable │
        │ http://orchestrator.example:9901                    │
        │                          [open]  [switch] │
        ├──────────────────────────────────────────┤
        │ archive-remote       remote    ○ timed out │
        │ https://sdwan.internal:9901               │
        │                     dial failed: ETIMEDOUT│
        └──────────────────────────────────────────┘

        [ Add connection ]
```

The list is single-column and full-width within the page's measure. A row is the managed object and carries its own actions: opening is primary and takes the row's main affordance, switching is secondary and sits beside it. There is no row kebab menu, because two actions do not need one.

A row's second line is its address. It is the field an operator checks first when a row misbehaves, so it is always visible rather than behind an editor. For an unreachable row the failure reason takes the position the address would share with it, because the reason is the answer to the question the address raises.

### 5.5 Empty state

An empty store shows the title, the sentence, and the `Add connection` button. There is no empty-state illustration and no explanatory panel: a first-time reader learns what this page does from the button that is the only action on it, and an operator who deleted every entry does not need to be told what an empty list means.

The button is present and in the same position whether the list is empty or full, so adding a connection never means finding a different affordance.

### 5.6 States a row can be in

| State | Indicator | Actions | Note |
|:--|:--|:--|:--|
| Reachable | A dot and the word | Open, switch | The only state that invites a dial |
| Unreachable | A hollow dot and the reason | Open, switch | Neither action is hidden; both explain themselves if refused |
| Credential unresolved | A dot and the credential reference | Open, switch | The dial is refused with the reference named |
| Default | The row carries a `default` mark | As above | Set only in the editor |

An unreachable row keeps its actions. Hiding them would be a second way of saying "not now", and the row already says it once.

### 5.7 What the page does not contain

No API key field, no sign-in form, no model selection. Those belong to a host and to the identity an operator configures for it; the shell's job is to say which host this window will show. A form here would put a host's configuration in the shell's hands and would make the page unusable for the case it exists for, which is choosing among backends that are already configured.

### 5.8 Density

The list is a working surface, not a landing page. Rows are compact enough that a fleet of a dozen fits without scrolling on a laptop display, and the page's top margin is small enough that the first row is visible without moving the eye far from the title.

### 5.9 The welcome page and the connection manager

These are two surfaces, not one. The welcome page is a gate; the manager is a tool. They show the same list and share the same row component, and they differ in when they appear, what they block, and how a user leaves them.

| | Welcome page | Connection manager |
|:--|:--|:--|
| Appears | At launch, and only when the shell cannot proceed | When a user asks for it, from the rail menu |
| Blocks | The whole window; there is nothing behind it yet | The window behind it, which stays visible |
| Occupies | The window | A panel over the window, under a scrim |
| Leaves by | Choosing a connection, or adding one | Finishing, cancelling, or clicking the scrim |

The welcome page appears in exactly three cases:

1. The store holds no entries.
2. The store holds entries but none is marked `default`.
3. The default entry cannot be reached.

Any other launch goes straight to its backend. A shell that shows a chooser when it already knows where to go is asking a question it has answered itself.

The manager is reachable whenever a window exists, including while a host page is loaded, because a user who wants to add a backend should not have to leave the one they are using.

### 5.10 The manager's surface

The manager is a panel within the window, not a second window: it is defined by the same geometry system as the rest of the shell, it moves with the window, and closing the window closes it.

Behind the panel sits a scrim: a translucent dark mask over the whole window, through which the page remains visible. The scrim does not blur. It does not tint toward a colour. It is the same mask the application already uses behind modals, so a manager and a settings dialog read as the same kind of interruption.

The scrim is the click target for dismissal, because a click outside a panel is the most direct way to say "I am done here" and the gesture a reader already knows.

### 5.11 Inertness under the scrim

While the manager is open, nothing under it can be used. Pointer input does not reach the host page or the rail, and keyboard focus does not escape into them. The page stays visible because seeing what you are about to return to is the point of a translucent mask; it is inert because the mask covers it.

The existing `setInteractive(false)` hides a view rather than making it inert. That is right for the connection menu, which replaces the page rather than covering it, and wrong here: hiding the page under a translucent scrim would show an empty window instead of a dimmed one.

### 5.12 Manager geometry

The panel is centred in the window's content area, measured from the content edges rather than the window frame so a titlebar of another platform cannot shift it. Its width is bounded at both ends: wide enough for a row to show a label, an address and two actions on one line, narrow enough that it does not read as a second window.

| Constant | Value | Why |
|:--|:--|:--|
| `MANAGER_MAX_WIDTH` | 720px | A row of label, address and actions fits without wrapping |
| `MANAGER_MIN_WIDTH` | 320px | The width at which the list stops being a list |
| `MANAGER_MAX_HEIGHT` | 560px | Leaves the dimmed page visible above and below, which is what tells a reader they can dismiss it |
| Margin | 24px | Never touches the window edge, even at the minimum size |

Below `MANAGER_MIN_WIDTH` plus the margin the panel takes the window width minus the margin, because a panel narrower than the list is worse than a panel that fills a small window. The same applies vertically: a short window gets a panel that fits, and the list scrolls inside it rather than the panel leaving the window.

The panel sits above the scrim and the scrim above everything else, so the stacking order per window is host page, rail, scrim, manager. The rail dims with the page: the manager is the only interactive surface while it is open, and a rail that still responded would contradict the mask covering it.

## 6. Plan

Four stages, each completed against its gate.

| Stage | Content | Gate |
|:--|:--|:--|
| P1 Storage | Read and write `connections.scm`; replace the old YAML outright | Round trip lossless; a one-record store loads; unknown fields rejected |
| P2 Actions | IPC for the six actions; reuse the existing dial and the three gates | Failure is a no-op; switching writes nothing |
| P3 Interface | Welcome-page list and entry editor | Row states correct; an edit reads back |
| P4 Overlay | Reachable while a host page is loaded | The overlay is interactive; focus is not stolen by the host |

P1 and P2 do not depend on the interface and can be verified independently. P3 depends on P1. P4 depends on P3.

## 7. Test constraints

**The document decides the tests; the tests constrain the implementation.** Each contract maps to an executable assertion.

### 7.1 Storage

| Assertion | Meaning |
|:--|:--|
| `write` then `read` is structurally equivalent | Round trip lossless |
| A one-record store loads | Collection lookup is by head symbol, not by arity |
| Document head and collection field differ | Structural self-check |
| No `default` parses to no default | Does not crash |
| Two `default: #t` entries are rejected | Does not silently pick one |
| An unknown field is rejected | No backward compatibility |
| The persisted text starts with `(connections` and contains no `{` | Format self-check, not merely "it parses" |

### 7.2 Actions

| Assertion | Meaning |
|:--|:--|
| Switching to a bad URL leaves the current window unchanged | Failure is a no-op |
| An unresolvable credential refuses the dial | No unauthenticated window |
| Switching and opening a new window both leave the file unmodified | mtime and content unchanged |
| A re-dial reassigns `applicationUrl` before any guard compares it | The first of the three gates |

### 7.3 Known reading traps

Two traps a hand-written reader falls into, and each needs its own test:

1. **Deciding "field" versus "collection" by arity.** With one element, `(entries (connection ...))` is exactly two long, so it reads as "field `entries` has the value of that connection". Two or more elements hide the error completely. Look up by head symbol; never by length.
2. **Reading a boolean as text.** Passing `(default #f)` through a text helper yields the string `"false"`, so every record claims a value nobody set. A non-text value must read as absent.

### 7.4 Tests never read the machine's real configuration

Fixtures use a temporary `XDG_CONFIG_HOME`. A test that touches the real configuration makes its result depend on who runs it.

### 7.5 Interface

| Assertion | Meaning |
|:--|:--|
| The welcome page lists every entry, including unreachable ones | Nothing is hidden |
| The overlay sits above the host page and is interactive | z-index and focus |
| A row's primary action opens a new window; the secondary switches | The lossless path is primary |

## 8. Open items

These are outside this document and belong to interface detail, decided during P3:

- Row height, grouping, and sort key.
- Whether the entry editor expands inline or opens a dialog.
- The visual form of an unreachable row — badge, dimming, or icon.
- Whether adding a connection offers a "test connection" button, or whether the list state carries that.
