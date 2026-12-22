# Desktop seats: additive hero and menu contribution points

English | [中文](desktop-seats.zh.md)

Status: draft (audit complete — no shell patch required)

## Scope

This document fixes the additive UI seats the web client shell declares so that client plugins can contribute interface without forking the shell. It covers one new seat on the conversation hero, three menu contribution points, and the ordering rule that keeps several contributors coherent. The Linux packaging requirements that belong to the same desktop pass are stated at the end.

The seat mechanism is `ui-slots`: parents declare slots, plugins occupy them with `ctx.slots.inject`. The shell is `apps/web`; the desktop app bundles it.

## Principle

**Superset, never remove or alter existing slots.** Official plugins register the slots that already exist and keep running unchanged; this patch only adds. A conflicting registration already fails at plugin loading — that is ui-slots' own contract and remains the only arbitration.

## The audit

| seat | kind | state |
|:--|:--|:--|
| `conversation.hero.options` | list (session) | **exists** — compact options right-aligned in the New Session row, after the workspace and preset controls |
| `conversation.hero.frame` | hoc | exists — layers wrapping the conversation scroll body |
| `sidebar.workspaces.session.menu.item` | list | exists — the workspace session menu |
| `settings.section` | list | exists — one settings page per entry; the registrant carries `id`, `order`, `label` (registrant-localised), and optional nav icons via the matching `settings.nav.icons` registration |
| `conversation.session.header.actions` | list (session) | exists — title-adjacent Session actions, ascending order |
| `conversation.session.header.utilities` | list (session) | exists — right-aligned Session utilities, ascending order |
| `conversation.session.header.corner` | single (session) | exists — one control in the far-right corner |
| `conversation.session.header.views.actions` | list | exists — rows of the View tab More menu |

The hero needs no new seat: `conversation.hero.options` is the additive list the plan looked for, under a different name than the one DSH-MultiFolder's notes used (`workspaceExtras`). Plugins register against the declared name. The settings navigation likewise needs no patch — `settings.section` already carries `order` and registrant-localised labels.

## The one addition

The conversation header menu becomes a contribution point — a list seat whose occupants are menu entries:

```ts
type HeaderMenuSeat = { 'conversation.header.menu.item': { kind: 'list'; scope: 'session' } }
```

Every entry carries `label`, optional `icon`, `order` and `group`; the host sorts by group, then order. Entries receive the same scoped state the header's own controls see. Rendering joins the header's existing controls; a plugin's throwing entry renders nothing and leaves the header intact.

## Who owns what

| concern | owner |
|:--|:--|
| declaring the seats, sorting contributors, rendering | the shell (`apps/web`) |
| registering occupants, providing labels and handlers | the plugins |
| arbitrating conflicts | ui-slots (fails at plugin load, as today) |

## Failure semantics

| situation | result |
|:--|:--|
| a plugin's component throws while rendering | that plugin's entry renders nothing; other occupants and the host menu are unaffected |
| two plugins claim the same seat entry key | plugin load fails (ui-slots conflict detection) |
| a plugin registers into a seat this document does not declare | plugin load fails |

## Linux packaging

The desktop fork's Linux build matches the Windows and macOS builds in window behaviour and desktop integration:

- the native menu bar and the title bar are hidden, as on the other platforms;
- the installed application icon and the `.desktop` entry (name, icon, startup class) are consistent with the packaged branding, so launchers show one coherent identity.

Verified on a packaged Linux build: the window opens without a menu or title bar, and the launcher entry shows the packaged icon and name.

## Removal condition

When upstream declares these seats (an additive hero list seat and menu contribution points with ordering), this patch's seats are dropped and plugins register against upstream's declarations.

## Conclusion: no shell patch

Every contribution point the plan looked for is already declared by the shell. The desktop work therefore reduces to client plugins registering into these slots, plus the Linux packaging polish below. The distribution table's "fork with a minimal patch set" wording applies to the packaging fork only.
