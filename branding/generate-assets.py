#!/usr/bin/env python3
"""Produce the deliverable set from the two masters.

The micro variant is not a scaled master: at 16–24 px the second grey ring and
the taper both turn to noise, so the compact mark keeps one ring, a fatter
trail with a minimum half-width, and the star.
"""
import math
import os
import pathlib
import subprocess

SRC = pathlib.Path(os.environ.get("BRANDING_DIR") or pathlib.Path(__file__).resolve().parent)
OUT = pathlib.Path(os.environ.get("BRANDING_OUT") or (SRC / "dist"))
OUT.mkdir(exist_ok=True)

CX, CY = 16.0, 15.75
PHI = math.radians(-22.0)
RX, RY = 12.4, 4.9
STAR_R = 3.4
HEAD = -34.0
THICK = 2.2


def pt(t_deg: float) -> tuple[float, float]:
    t = math.radians(t_deg)
    x, y = RX * math.cos(t), RY * math.sin(t)
    return (CX + x * math.cos(PHI) - y * math.sin(PHI),
            CY + x * math.sin(PHI) + y * math.cos(PHI))


def normal(t_deg: float) -> tuple[float, float]:
    t = math.radians(t_deg)
    dx, dy = -RX * math.sin(t), RY * math.cos(t)
    tx = dx * math.cos(PHI) - dy * math.sin(PHI)
    ty = dx * math.sin(PHI) + dy * math.cos(PHI)
    n = math.hypot(tx, ty) or 1.0
    return (ty / n, -tx / n)


def trail(span: float = 268.0, min_half: float = 0.55) -> str:
    steps = 72
    head = HEAD + 6.0
    outer, inner = [], []
    for i in range(steps + 1):
        f = i / steps
        t = head - span * f
        half = max(min_half, THICK * (1.0 - f) ** 1.1)
        px, py = pt(t)
        nx, ny = normal(t)
        outer.append((px + nx * half, py + ny * half))
        inner.append((px - nx * half, py - ny * half))
    d = [f'M{outer[0][0]:.2f} {outer[0][1]:.2f}']
    d += [f'L{x:.2f} {y:.2f}' for x, y in outer[1:]]
    d += [f'L{x:.2f} {y:.2f}' for x, y in reversed(inner)]
    return ' '.join(d) + ' Z'


def star() -> str:
    hx, hy = pt(HEAD)
    r = STAR_R
    return (f'M{hx:.2f} {hy - r:.2f} L{hx + r * 0.28:.2f} {hy - r * 0.28:.2f} '
            f'L{hx + r:.2f} {hy:.2f} L{hx + r * 0.28:.2f} {hy + r * 0.28:.2f} '
            f'L{hx:.2f} {hy + r:.2f} L{hx - r * 0.28:.2f} {hy + r * 0.28:.2f} '
            f'L{hx - r:.2f} {hy:.2f} L{hx - r * 0.28:.2f} {hy - r * 0.28:.2f} Z')


def micro(body: str, grey: str, path: pathlib.Path) -> None:
    ring = ' '.join(
        [f'M{pt(0)[0]:.2f} {pt(0)[1]:.2f}'] +
        [f'L{pt(t)[0]:.2f} {pt(t)[1]:.2f}' for t in range(4, 361, 6)] + ['Z'])
    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">',
        f'  <path d="{ring}" fill="none" stroke="{grey}" stroke-width="1.5"/>',
        f'  <path d="{trail()}" fill="{body}"/>',
        f'  <path d="{star()}" fill="{body}" stroke="{body}" stroke-width="0.6" stroke-linejoin="round"/>',
        '</svg>',
    ]
    path.write_text("\n".join(svg) + "\n")


micro("#F2F5FA", "#7C8AA3", OUT / "ah-micro-white.svg")
micro("#0B0E14", "#5B6880", OUT / "ah-micro-black.svg")

# Masters and the size ladder.
for scheme in ("white", "black"):
    master = SRC / f"ah-{scheme}.svg"
    (OUT / f"ah-{scheme}.svg").write_text(master.read_text())
    for size in (16, 24, 32, 48, 64, 128, 256, 512):
        source = OUT / f"ah-micro-{scheme}.svg" if size <= 32 else OUT / f"ah-{scheme}.svg"
        subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size),
                        str(source), "-o", str(OUT / f"ah-{scheme}-{size}.png")], check=True)

# Windows icon: six sizes in one file.
for scheme in ("white", "black"):
    subprocess.run(["magick",
                    str(OUT / f"ah-{scheme}-16.png"), str(OUT / f"ah-{scheme}-24.png"),
                    str(OUT / f"ah-{scheme}-32.png"), str(OUT / f"ah-{scheme}-48.png"),
                    str(OUT / f"ah-{scheme}-64.png"), str(OUT / f"ah-{scheme}-128.png"),
                    str(OUT / f"ah-{scheme}.ico")], check=True)

print("exported:", ", ".join(sorted(p.name for p in OUT.iterdir())))
