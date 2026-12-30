#!/usr/bin/env python3
"""Final wordmark: Noto Sans, aligned by ink rather than by advance width.

Advance width includes side bearings, so two lines matched on advances still
disagree at the edges. This version measures each word's ink box and solves the
tracking so both lines start and end on the same ink edges.
"""
import os
import pathlib
import re

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

BOLD = "/usr/share/fonts/truetype/NotoSans-Bold.ttf"
REGULAR = "/usr/share/fonts/truetype/NotoSans-Regular.ttf"

SRC = pathlib.Path(os.environ.get("BRANDING_DIR") or pathlib.Path(__file__).resolve().parent)
OUT = pathlib.Path(os.environ.get("BRANDING_OUT") or (SRC / "wordmark-final"))
OUT.mkdir(exist_ok=True)

INK = (66.0, 113.0, 362.0, 258.0)          # the mark's ink in 512 space
BODY_LIGHT, BODY_DARK = "#F2F5FA", "#0B0E14"
GREY_LIGHT, GREY_DARK = "#7C8AA3", "#5B6880"


def build(word: str, path: str, size: float, track: float):
    """Return (path markup, ink_left, ink_right) for one line."""
    font = TTFont(path)
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    scale = size / font["head"].unitsPerEm
    x, parts = 0.0, []
    lo = hi = None
    for ch in word:
        name = cmap[ord(ch)]
        glyph = glyphs[name]
        pen = SVGPathPen(glyphs)
        glyph.draw(pen)
        d = pen.getCommands()
        if d:
            parts.append(f'<path d="{d}" transform="translate({x:.3f} 0) '
                         f'scale({scale:.6f} {-scale:.6f})"/>')
        bounds = BoundsPen(glyphs)
        glyph.draw(bounds)
        if bounds.bounds:
            xmin, _, xmax, _ = bounds.bounds
            lo = x + xmin * scale if lo is None else min(lo, x + xmin * scale)
            hi = x + xmax * scale if hi is None else max(hi, x + xmax * scale)
        x += glyph.width * scale + track * size
    return "\n      ".join(parts), lo or 0.0, hi or 0.0


def solve(word: str, path: str, size: float, target_ink: float) -> float:
    """Tracking that makes `word`'s ink width exactly `target_ink`."""
    _, lo, hi = build(word, path, size, 0.0)
    return (target_ink - (hi - lo)) / (len(word) - 1) / size


def mark_inner(scheme: str, suffix: str) -> str:
    svg = (SRC / f"ah-{scheme}.svg").read_text()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    for key in ("aroundStar", "underTopRing"):
        inner = inner.replace(f'id="{key}"', f'id="{key}-{suffix}"')
        inner = inner.replace(f"url(#{key})", f"url(#{key}-{suffix})")
    return inner


def horizontal(scheme: str) -> str:
    light = scheme == "white"
    body = BODY_LIGHT if light else BODY_DARK
    grey = GREY_LIGHT if light else GREY_DARK
    size_a, size_h = 56.0, 36.0
    a, alo, ahi = build("ASTRA", BOLD, size_a, 0.14)
    track_h = solve("HARNESS", REGULAR, size_h, ahi - alo)
    h, hlo, hhi = build("HARNESS", REGULAR, size_h, track_h)

    scale, gap, left = 0.38, 44.0, 24.0
    mark_w, mark_h = INK[2] * scale, INK[3] * scale
    text_x = left + mark_w + gap
    width, height = text_x + (ahi - alo) + 24.0, mark_h + 48.0
    centre = height / 2
    tx = left - INK[0] * scale
    ty = centre - mark_h / 2 - INK[1] * scale

    cap_a, cap_h = size_a * 0.727, size_h * 0.727
    top = centre - (cap_a + 16.0 + cap_h) / 2
    base_a, base_h = top + cap_a, top + cap_a + 16.0 + cap_h

    inner = mark_inner(scheme, f"h{scheme}")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.1f} {height:.1f}" width="{width:.1f}" height="{height:.1f}">
  <g transform="translate({tx:.2f} {ty:.2f}) scale({scale})">{inner}</g>
  <g transform="translate({text_x - alo:.2f} {base_a:.2f})" fill="{body}">
      {a}
  </g>
  <g transform="translate({text_x - hlo:.2f} {base_h:.2f})" fill="{grey}">
      {h}
  </g>
</svg>
'''


def vertical(scheme: str) -> str:
    light = scheme == "white"
    body = BODY_LIGHT if light else BODY_DARK
    grey = GREY_LIGHT if light else GREY_DARK
    size_a, size_h = 50.0, 32.0
    a, alo, ahi = build("ASTRA", BOLD, size_a, 0.14)
    track_h = solve("HARNESS", REGULAR, size_h, ahi - alo)
    h, hlo, hhi = build("HARNESS", REGULAR, size_h, track_h)

    scale, width = 0.66, 420.0
    mark_w, mark_h = INK[2] * scale, INK[3] * scale
    left = (width - mark_w) / 2
    tx = left - INK[0] * scale
    ty = 24 - INK[1] * scale

    text_top = 24 + mark_h + 44
    cap_a, cap_h = size_a * 0.727, size_h * 0.727
    base_a = text_top + cap_a
    base_h = base_a + 14.0 + cap_h
    height = base_h + 30
    ink_w = ahi - alo
    tx_a = (width - ink_w) / 2

    inner = mark_inner(scheme, f"v{scheme}")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.1f} {height:.1f}" width="{width:.1f}" height="{height:.1f}">
  <g transform="translate({tx:.2f} {ty:.2f}) scale({scale})">{inner}</g>
  <g transform="translate({tx_a - alo:.2f} {base_a:.2f})" fill="{body}">
      {a}
  </g>
  <g transform="translate({tx_a - hlo:.2f} {base_h:.2f})" fill="{grey}">
      {h}
  </g>
</svg>
'''


for scheme in ("white", "black"):
    (OUT / f"lockup-horizontal-{scheme}.svg").write_text(horizontal(scheme))
    (OUT / f"lockup-vertical-{scheme}.svg").write_text(vertical(scheme))
print("ink-aligned lockups written")
