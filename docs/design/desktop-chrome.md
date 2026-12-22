# Desktop window chrome

English | [中文](desktop-chrome.zh.md)

Status: design; this document fixes the window geometry, the persistent rail and the connection menu contract, and the implementation has not started. Scope: the window chrome the desktop shell draws itself — how the window is divided, the rail on the left, and the connection menu's interaction and geometry; inside the host page, the connection entry storage format, and the caption buttons themselves are outside this document, and the shared geometry constants belong to their own modules, so this document only states that they exist and have one source.

## 1. Why the shell needs a resident area of its own

The window's content is the host page, in a `WebContentsView`. If the shell must offer its own entry point at any moment — connection management, switching backend, whatever comes later — it cannot put that entry point inside the host page: that is the host's territory, it disappears when the host loads another page, and the shell cannot stop the host from altering it.

**The answer is a separate native view, not a layer of DOM over the host page.** Shell chrome lives in its own `WebContentsView`; the host page lives in another. The two native views manage their own interaction and focus, with no z-index contest and no shadow root to defend against tampering — the isolation comes from the process structure, not from a CSS trick.

### 1.1 The current implementation is not this shape

Today the host page *is* the window: `navigateMain` calls `window.loadURL(url)`, and `addChildView` appears zero times in the repository. So the window's `webContents` is both the host page and the sender of every IPC, and three things hang off it:

- navigation (`navigateMain`, the `will-navigate` guard),
- the three attach gates (`applicationUrl` reassignment, boot injections, onboarding ownership),
- IPC sender validation everywhere (`event.sender !== mainWindow.webContents`).

**This design therefore contains a migration, not an increment.** The order:

1. Introduce `hostView: WebContentsView` and let it load the host page; the window itself carries only shell chrome.
2. Replace direct `mainWindow.webContents` references with an accessor for "the host's webContents".
3. Add the rail as a second child view, beside `hostView` rather than over it.
4. Point the three gates and `navigateMain` at `hostView.webContents` — the third gate's `webContentsId` comparison especially, or the gate never passes.

Step 4 is the migration's risk: it is a security boundary, and the only way to verify it is to run the attach flow end to end.

## 2. Window division

```mermaid
flowchart LR
  subgraph W[BrowserWindow]
    R["Rail<br/>CONNECTIONS_RAIL_WIDTH"]
    V["WebContentsView<br/>host page"]
  end
  R -->|occupies x=0..W| V
```

The window is cut into two columns:

| Area | Owner | Width |
|:--|:--|:--|
| Rail | shell-owned view | `CONNECTIONS_RAIL_WIDTH` |
| Host page | host view | window width − rail width |

**The host view's `x` is the rail width, not 0.** Bounds are computed in the renderer and handed to the main process over IPC (the existing `platform-view` `setBounds` path), so the rail width must come from **one constant** that both sides reference — never a number written twice.

### 2.1 Two windows, one layering

A window is a `BrowserWindow` holding a stack of `WebContentsView`s. What differs between the two windows is only which surfaces the stack contains:

| Window | Page layer | Chrome | Overlay |
|:--|:--|:--|:--|
| Before connecting | welcome view | — (no rail: there is nothing to manage yet) | scrim + manager |
| After connecting | host page | rail + menu | scrim + manager |

The welcome page used to be the window's own `webContents`. It is now a view like the host page, and that is what makes the manager reachable before a connection exists: an overlay is a view above the page layer, and a page rendered by the window itself has no layer to sit above.

This matters because the welcome page is where a first-time user has to add a connection. A page whose only action cannot open the editor is a page that cannot be completed, and the delivery was exactly that: the button logged an error and did nothing.

**One difference from the host window is deliberate.** The rail is absent before a connection exists, because its only control opens the connection menu, and the welcome page already is that menu. A rail whose button opened the page you are looking at would be a duplicate, not a shortcut.

**The overlay is the same mechanism in both windows.** `createOverlayStack` disables whatever page layer it is given, shows the scrim, shows the panel. It does not know which kind of page it covers, and it should not: the difference between the windows is in what is under the mask, never in how the mask behaves.

### 2.2 Sizing follows the content

The welcome window is 600×700 and not resizable; the host window is 1280×800 and resizable. Both hold an overlay, so the panel's bounds are computed from the window it is in rather than from a fixed assumption. `fitDimension` already clamps against the available space, which is what keeps a 720px-maximum panel from overflowing a 600px window - the panel takes what the window can give, and the list scrolls.

A panel that assumed the host window's size would be wider than the welcome window and would be clipped at both edges.

## 3. The rail

A narrow vertical strip pinned to the window's left edge, running from the titlebar's lower edge to the window's bottom edge.

- **Content**: one button. It does not show a connection count and does not divide into one cell per connection — choosing among backends happens in the menu, not on the rail.
- **Two states**: collapsed (default) and expanded (menu visible). The button's appearance follows the state, as visible feedback.
- **Resident**: the rail is present whether or not a connection exists, and whichever backend is connected. The welcome page (not yet connected) has it too, because that is exactly when choosing a backend matters.

## 4. The connection menu

Opened by the button, sliding out to the right of the rail and covering the host page.

```mermaid
flowchart TD
  B[rail button] -->|click| M[menu opens<br/>button style changes]
  M --> S[scrim covers host page]
  S -->|click on scrim| C[menu closes]
  M -->|Escape| C
  M -->|choose entry| A[connect or switch]
  A --> C
```

### 4.1 The scrim

While the menu is open, the host page is covered by a translucent scrim **and** the host page's interaction stops. Both are required: cover without intercepting and clicks pass through to the host; intercept without covering and the user sees no reason for the page being unresponsive.

### 4.2 Clicking the scrim closes

**Clicking the scrim closes the menu.** This does not conflict with blocking interaction to prevent misclicks — what is blocked is the host page, and the scrim itself is shell chrome. Tapping empty space to dismiss is the standard gesture for a modal menu, and it is especially natural on a touchscreen: a user will not hunt for a close button.

### 4.3 Menu contents

One row per connection, showing `label` and state. A row offers two actions:

| Action | Effect |
|:--|:--|
| Switch in this window | Reload the current window to that connection; drafts and scroll position are lost, so warn first |
| Open in a new window | A new window loads that connection; the current window is unaffected |

Opening a new window is the lossless path, so it is the row's primary action; switching is secondary.

**An unreachable row is shown with its reason**, never hidden. A row whose credential reference cannot be resolved is shown too, and the dial is refused with an error.

### 4.4 Editing and the default

The menu only selects. Adding, editing and removing entries, and setting `default`, belong to the **connection manager** — another piece of chrome whose form this document does not fix. The menu offers one entry to reach it at its foot.

`default` is the launch target the operator declares; switching backend **never writes it**.

## 5. Caption buttons

**Not drawn by the shell.** Minimise, maximise and close continue to come from the platform:

- Windows uses `titleBarOverlay`,
- macOS uses `hiddenInset` and the system traffic lights,
- Linux uses the native frame.

The reason: drawing them means implementing the drag region, double-click maximise, window snapping, the maximise-state icon, the resize edges, and macOS's established red/amber/green semantics. The system provides all of that today, correctly on each platform; replacing it buys visual uniformity and costs a whole class of window behaviour that is easy to get wrong.

If they are ever drawn by the shell, the rail geometry does not change — the rail is on the left, the buttons in the top-right, and the two do not overlap.

## 6. One source for geometry

The rail width and the titlebar height each have one exported constant, referenced by the shell's renderer and by the main process.

| Constant | Used for |
|:--|:--|
| rail width | the rail's own width; the host view's `x` and `width` |
| titlebar height | the rail's starting `y`; the Windows overlay height |

**Two numbers written on two sides is the defect this design removes**, not an implementation detail.

## 7. Multiple windows

### 7.1 Every window is a peer

A window is opened for a connection and owns the backend, host view, rail, menu and connection session for it. There is no primary window: no window is distinguished by creation order, none survives the others, and none receives a command another could not.

The launch window is not an exception. It is created by the same path as any other window, with the launch resolution supplying its connection; the startup entry is the one case where the connection comes from the command line rather than from a chosen row.

### 7.2 Opening a window

A window comes into existence in exactly two ways:

| Trigger | Connection |
|:--|:--|
| Launch | The resolution in `desktop-connections.md` §4.1 — `--attach`, then the entry marked `default`, then a locally spawned host |
| `openInNewWindow(id)` from the menu | The chosen entry |

Nothing else creates a window. A menu row that switches does not create one, and an unreachable entry does not create one: a window appears only after the dial target resolves, so a failed dial leaves no window behind rather than a blank one.

### 7.3 What each window owns

Per-window state is per-window. A second window reviewing a different backend must not observe the first window's connection, theme, or navigation state.

| Owned by the window | Shared by the application |
|:--|:--|
| Backend process and its lifecycle | Connection file (`connections.scm`) |
| Host view, rail, menu | Desktop settings and locale |
| Connection session (the current entry) | Operation journal, crash reports |
| Navigation and load failures | Single-instance claim |

The connection file is read at window creation and written only by an explicit edit. Opening or switching never rewrites it, so two windows on two backends do not race on a file they both only read.

### 7.4 Closing

Closing a window stops its backend and releases its views. When the last window closes the application exits; a backend is never left running with no window showing it, because a backend exists to render a window.

Quitting during a switch is the one case that needs care: the outgoing backend is stopped before the incoming one starts, so a quit observes either no backend or a started one — never a half-stopped pair.

### 7.5 Why the windows are not a tab bar

A tab strip inside one window would put two origins in one renderer process and one theme snapshot, and would make the window's identity the tab's. Separate windows keep each backend's page, cookie jar and palette isolated without the shell arbitrating between them, which is the same reason the host page and the shell's own chrome are separate views rather than one document.

### 7.6 Implementation shape

The shell keeps one application scope and one record per window. Application scope holds what a window must not duplicate: the connection file, settings, locale, operation journal, crash reporting, the single-instance claim, and the tray. Window scope holds what would otherwise leak between backends.

The document that owns a host page is a `WebContentsView`, not the window's own `webContents`, so IPC from the host page arrives from a sender that is not the window. A handler therefore cannot identify its window by holding a reference to one; it resolves the sender's `webContents` against a registry of windows. The registry is the only place that maps a sender to its window, so a handler that skips it cannot silently act on the wrong backend.

| Concern | Scope | Why |
|:--|:--|:--|
| Backend process | window | One per connection; stopping it must not affect another |
| Host view, rail, menu | window | Their geometry belongs to that window |
| Connection session | window | The current entry is what this window shows |
| Navigation promise | window | Duplicate-navigation suppression is per document |
| `menuOpen` | window | Two menus open in two windows is not a conflict |
| Connection file | application | Read at creation, written only by an edit |
| Settings, locale | application | A language change applies to every window |

Closing a window unregisters its record, stops its backend and releases its views. The application exits when the registry empties and the window count reaches zero, except while a quit is already in progress.

### 7.7 What this costs

The change is structural, not additive: a single binding becomes a registry, and every handler that identified itself by comparing against that binding resolves its sender instead. It is carried out in three commits so each one is separately verifiable:

1. Extract the per-window record and its registry, with the single window behaviour unchanged.
2. Resolve every IPC handler through the registry.
3. Create a second window from `openInNewWindow(id)`.

Each step keeps the application runnable. A step that cannot be verified is not landed as finished.

## 8. Contracts and tests

| Assertion | Meaning |
|:--|:--|
| The host view's `x` equals the rail width | Content is not covered by the rail |
| The rail width has one source | Changing the constant changes both sides |
| Host interaction stops while the menu is open | Clicks do not pass through |
| The scrim is visible while the menu is open | The user can see the page is currently inert |
| Clicking the scrim closes the menu | Touch gesture |
| `Escape` closes the menu | Keyboard path |
| Choosing a row closes the menu | No modal is left hanging |
| An unreachable row is visible with its reason | Nothing is hidden |
| The rail renders on the welcome page and while connected | Reachable throughout |

## 9. Open items

These are visual and fine-grained interaction decisions, made within the structure above during implementation:

- The rail's fill, icon, and how the expanded state looks.
- The menu's width, row height, grouping and sort key.
- The scrim's opacity.
- Whether the switch warning is a confirmation or an inline note.
