# Astra Harness — brand mark

The mark is generated, not hand-drawn: geometry lives in the generator, and the
deliverables here are its output. Change the generator and re-export; never
nudge a path by hand.

## Idea

One orbit carries one traveller.

- **The ring + trail**: Astra — a circle seen in space, with a comet running on
  it. The trail is the ring: full width at the star, tapering to a point.
- **The two grey rings**: depth. Their centres sit on the ring plane's normal,
  so the three read as one sphere seen at an angle, not three unrelated ovals.
- **The star**: the agent. It is the only element in the body colour that is
  not the trail, and the gap between it and the trail is a stroke gap — the
  trail is cut by an offset of the star's own outline.

Layer order, bottom to top: grey ring → trail → star → grey ring. The top ring
passes over everything, with a mask gap so the weave reads.

## Files

| File | Use |
|:--|:--|
| `ah-white.svg` / `ah-black.svg` | masters, transparent ground |
| `ah-micro-white.svg` / `ah-micro-black.svg` | 16–32 px variants, drawn separately |
| `ah-<scheme>-<size>.png` | 16, 24, 32, 48, 64, 128, 256, 512 |
| `ah-<scheme>.ico` | Windows: 16–128 in one file |

Sizes ≤ 32 px are rendered from the micro variant; larger sizes from the master.

## Geometry

- Canvas 512, ring tilt −22°, main ring 198 × 78.5, stroke 13 body.
- Grey rings 132 × 52, stroke 13, offset ±46 along the ring plane's normal.
- Trail: half-width 10 at the head, `(1−f)^1.35` taper, 296° of the ring.
- Star: four-point sparkle, radius 36, on the ring at −34°.
- Stroke gap: 9 units, produced by a mask, never by painting the background.

## Colour

| Role | White scheme | Black scheme |
|:--|:--|:--|
| body (trail, star) | `#F2F5FA` | `#0B0E14` |
| grey ring, top | `#7C8AA3` | `#5B6880` |
| grey ring, bottom | `#5B6880` | `#7C8AA3` |

Both schemes share one mid-tone grey family, so a layout can place either on its
own ground without a third palette.

## Known limits

- At 16 px the star and ring begin to merge; the micro variant holds from 24 px.
  If 16 px must read, the next step is a star-only mark for that size, not a
  smaller copy of this one.
- The lower-right crossing of the two grey rings is the busiest point; it is
  correct but tight.
