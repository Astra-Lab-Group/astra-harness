# Surface styling

English | [中文](surface-styling.zh.md)

## Summary

Three surfaces render this product: the browser client, the sign-in page served by the access gate, and the desktop shell's own chrome. Each one can paint before the others exist, so none can read a value from another at runtime. They share values by sharing a source.

## The shared source

`packages/astra/ui-theme/src/styles/design-platform.css` is the only place a colour is decided. Every surface resolves from it, and no surface carries a colour that this file does not also produce.

A surface that renders without the theme package running — the sign-in page before a session exists, the desktop rail before a host is attached — receives the same values as generated output rather than importing the stylesheet. The generated form is derived from the sheet, never hand-written: a second hand-maintained copy is the drift the single source exists to prevent.

## Theme resolution

All three surfaces resolve the appearance the same way, in this order:

1. A saved preference that names `light` or `dark` wins.
2. With no saved preference, the surface follows the operating system through `prefers-color-scheme`.
3. A surface that cannot read a preference — because it renders before settings load — follows `prefers-color-scheme` alone until the preference is known.

Following the system is not a fallback for a missing value. It is the default mode, and a user who never opens settings gets a correct appearance on both light and dark systems.

## What each surface owns

The browser client and the sign-in page share the same visual language: neutral surfaces, functional colour, the ink ramp for emphasis. A user crossing from the sign-in form into the application should not be able to tell where one ended and the other began.

The desktop shell owns only its chrome: the rail, the connection menu, the welcome and update surfaces. Its chrome uses the same tokens as the client, so a window reads as one product rather than as an application hosting a page.

Typography and geometry are shared for the same reason. A surface that substitutes a typeface or changes the corner radius announces itself as a different product; the sign-in page did exactly that with IBM Plex and square corners, and no longer does.

## Rules

- A colour literal outside the theme sheet is a defect, not a shortcut. Surfaces that cannot import the sheet consume its generated output.
- Following `prefers-color-scheme` is the default mode for every surface, not an accessibility extra.
- A saved preference overrides the system and survives restart.
- A surface must render correctly in both schemes before it is considered done; checking one scheme is not a partial pass.
