#!/usr/bin/env python3
"""Astra Harness mark — transparent, masked, two schemes.

Key change: gaps are produced by masks, not by painting the background colour.
On a transparent ground a painted halo would be a black stain; a mask cuts the
shape itself, so the same file works on any background.

Only the trail's start needed the star's contour: the trail is cut by an offset
of the star's own outline (its path stroked with round joins), which is what a
stroke gap is — never a straight slice, an arc or a round cap.
"""
import math
import os
import pathlib

SRC = pathlib.Path(os.environ.get("BRANDING_DIR") or pathlib.Path(__file__).resolve().parent)

CX, CY = 256.0, 252.0
PHI = math.radians(-22.0)
RX, RY = 198.0, 78.5
OFFSET = 46.0              # the grey rings sit close, per the last note
GREY_RX, GREY_RY = 132.0, 52.0

STAR_R = 36.0
HEAD_DEG = -34.0
TAIL_SPAN = 296.0
THICK = 10.0
GAP = 9.0                  # the stroke gap, in user units

AXIS = (math.cos(PHI + math.pi / 2), math.sin(PHI + math.pi / 2))
ABOVE = (-AXIS[0] * OFFSET, -AXIS[1] * OFFSET)
BELOW = (AXIS[0] * OFFSET, AXIS[1] * OFFSET)


def pt(t_deg: float, rx: float = RX, ry: float = RY,
       ox: float = 0.0, oy: float = 0.0) -> tuple[float, float]:
    t = math.radians(t_deg)
    x, y = rx * math.cos(t), ry * math.sin(t)
    return (CX + ox + x * math.cos(PHI) - y * math.sin(PHI),
            CY + oy + x * math.sin(PHI) + y * math.cos(PHI))


def normal(t_deg: float, rx: float = RX, ry: float = RY) -> tuple[float, float]:
    t = math.radians(t_deg)
    dx, dy = -rx * math.sin(t), ry * math.cos(t)
    tx = dx * math.cos(PHI) - dy * math.sin(PHI)
    ty = dx * math.sin(PHI) + dy * math.cos(PHI)
    length = math.hypot(tx, ty) or 1.0
    return (ty / length, -tx / length)


def ellipse(rx: float, ry: float, ox: float, oy: float) -> str:
    pts = [pt(t, rx, ry, ox, oy) for t in range(0, 361, 4)]
    d = [f'M{pts[0][0]:.2f} {pts[0][1]:.2f}']
    d += [f'L{x:.2f} {y:.2f}' for x, y in pts[1:]]
    return ' '.join(d) + ' Z'


def trail() -> str:
    steps = 120
    head = HEAD_DEG + 8.0      # its end hides under the star; the mask cuts it
    outer, inner = [], []
    for i in range(steps + 1):
        f = i / steps
        t = head - TAIL_SPAN * f
        half = THICK * (1.0 - f) ** 1.35
        px, py = pt(t)
        nx, ny = normal(t)
        outer.append((px + nx * half, py + ny * half))
        inner.append((px - nx * half, py - ny * half))
    d = [f'M{outer[0][0]:.2f} {outer[0][1]:.2f}']
    d += [f'L{x:.2f} {y:.2f}' for x, y in outer[1:]]
    d += [f'L{x:.2f} {y:.2f}' for x, y in reversed(inner)]
    d.append('Z')
    return ' '.join(d)


def star_path() -> str:
    hx, hy = pt(HEAD_DEG)
    r = STAR_R
    return (f'M{hx:.2f} {hy - r:.2f} '
            f'C{hx + r * 0.11:.2f} {hy - r * 0.34:.2f} {hx + r * 0.34:.2f} {hy - r * 0.11:.2f} {hx + r:.2f} {hy:.2f} '
            f'C{hx + r * 0.34:.2f} {hy + r * 0.11:.2f} {hx + r * 0.11:.2f} {hy + r * 0.34:.2f} {hx:.2f} {hy + r:.2f} '
            f'C{hx - r * 0.11:.2f} {hy + r * 0.34:.2f} {hx - r * 0.34:.2f} {hy + r * 0.11:.2f} {hx - r:.2f} {hy:.2f} '
            f'C{hx - r * 0.34:.2f} {hy - r * 0.11:.2f} {hx - r * 0.11:.2f} {hy - r * 0.34:.2f} {hx:.2f} {hy - r:.2f} Z')


def build(body: str, grey_top: str, grey_bottom: str, out: str) -> None:
    star = star_path()
    ring_top = ellipse(GREY_RX, GREY_RY, *ABOVE)
    ring_bottom = ellipse(GREY_RX, GREY_RY, *BELOW)

    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">',
        '  <defs>',
        # the trail is cut by the star's own outline, offset by the stroke gap
        '    <mask id="aroundStar" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">',
        '      <rect width="512" height="512" fill="white"/>',
        f'      <path d="{star}" fill="black" stroke="black" '
        f'stroke-width="{2 * GAP}" stroke-linejoin="round"/>',
        '    </mask>',
        # the middle layer is cut where the top ring passes over it
        '    <mask id="underTopRing" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">',
        '      <rect width="512" height="512" fill="white"/>',
        f'      <path d="{ring_top}" fill="none" stroke="black" stroke-width="26"/>',
        '    </mask>',
        '  </defs>',
        # 1. the bottom ring, behind the comet and behind the top ring's crossing
        f'  <g mask="url(#underTopRing)">',
        f'    <path d="{ring_bottom}" fill="none" stroke="{grey_bottom}" stroke-width="13"/>',
        '  </g>',
        # 2. the comet, with a stroke gap around the star
        f'  <path d="{trail()}" fill="{body}" mask="url(#aroundStar)"/>',
        # 3. the star, then the top ring passing over both
        f'  <g mask="url(#underTopRing)">',
        f'    <path d="{star}" fill="{body}"/>',
        '  </g>',
        f'  <path d="{ring_top}" fill="none" stroke="{grey_top}" stroke-width="13"/>',
        '</svg>',
    ]
    pathlib.Path(out).write_text("\n".join(svg) + "\n")


build("#F2F5FA", "#7C8AA3", "#5B6880", str(SRC / "ah-white.svg"))
build("#0B0E14", "#5B6880", "#7C8AA3", str(SRC / "ah-black.svg"))
print("both schemes written, transparent ground")
