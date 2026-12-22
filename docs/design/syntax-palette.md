--- description: "The syntax colour palette: Tango hues, why the light column is derived rather than reused, and the token names that keep it highlighter-neutral." kind: "design-note" ---

# Syntax colour palette

English | [中文](syntax-palette.zh.md)

## Summary

Code colouring is the one part of this interface that does not follow the visual language. A keyword and a string literal have to be told apart at a glance, on a cheap panel, by someone who edits for hours; style is what you do with the remaining freedom, not what decides the colour. So the syntax palette is its own token set with its own acceptance criteria, and it is written against `--syntax-*` custom properties that name what a token *is* rather than which engine happened to render it.

The hues come from Tango, the Tango Desktop Project palette (public domain, 2009) that GNOME's default terminal is built on. Two properties of that source decided everything downstream, and both were measured rather than assumed.

## Why the light column is derived, not reused

Tango is a dark-background palette: seven hues in three levels, plus a nine-step neutral ramp. Its own levels do not clear 4.5:1 on white — Butter peaks at 2.5:1 and Chameleon at 3.5:1 — so a light mode cannot be assembled from them by picking a different level.

Windows Terminal's bundled "Tango Light" does exactly that, and it is worth naming as a cautionary case: its sixteen colours are byte-identical to "Tango Dark" with only background and foreground swapped. Ten of the thirteen coloured slots fall below 4.5:1 against white and five fall below 1.7:1, which is effectively invisible. It is a dark palette wearing a light background.

The light column here is therefore derived: each hue keeps its hue and its saturation from Tango and moves only in lightness, until contrast clears 4.6:1. What survives is recognisably Tango — the same scarlet, the same chameleon — at a lightness that a white background can carry.

The dark column keeps Tango's level 1 values unchanged. Those are the colours it was drawn for, and they already pass: the worst slot sits at 5.6:1.

## Why only five of the seven hues are used

Tango's Orange sits at 36° and Chocolate at 37°: one degree apart. That is correct for iconography, where shape carries the meaning and colour only reinforces it, and useless for syntax, where colour alone separates a string from a number.

The five hues that remain sit at 0°, 53°, 90°, 211° and 307°, and orange still has a use — the `parameter` slot, which is never adjacent to a colour it would be confused with in a way the eye cannot resolve at a whole-token level.

## Why the slots are checked in ΔE, not only contrast

Contrast ratio says a colour is legible against its background. It says nothing about whether two colours can be told apart, and a palette can pass every contrast check while rendering two slots identically.

Every pair of coloured slots is therefore checked in CIELAB. The first derived palette failed this: `comment` and `punctuation` both landed on the same lightness in the light column and came out at ΔE 3.6, indistinguishable. They now separate in lightness rather than only in hue, at ΔE 16.3, with `comment` held at the contrast floor and `punctuation` sitting deliberately darker.

## Token names

The names describe the slot, never the renderer: `--syntax-keyword`, not `--shiki-token-keyword`. A different highlighter is a new consumer of the same names, not a new vocabulary. The highlighter is told which prefix to emit; it does not get to name the tokens.

`comment` and `punctuation` are the two neutral slots, separated by lightness. `changed`, `inserted` and `deleted` deliberately reuse `number`, `string` and `keyword`: a diff line already carries its meaning in position and marker, and a sixth hue would only compete with the code it is annotating.

## Scope

The interface chrome does not use these tokens and this palette does not constrain it. Surface, text, border and interactive colours are a separate concern decided by the visual language; see `composition-layers.md` for how the theme package is assembled.
