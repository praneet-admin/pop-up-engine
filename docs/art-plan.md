# Story artwork plan

> **Superseded.** This Magnific plan was never carried out. The story now uses
> a Blender scene built by `tools/blender/scene.py` and rendered to
> `assets/story/` (see the README, "Re-rendering the story"). Two corrections
> to the text below: in the old SVG story the business names came from the
> seed data, not from the user's live data; and in the Blender version the
> names are painted into the render, so renaming a business in the app does
> not rename it in the story. The plan is kept for reference only.

Replace the hand-built SVG scene in the Story tab with original illustrated
artwork, made in Magnific. Keep everything that is live data (names, hours,
figures, the route and the timeline) as code drawn on top of the art.

Status: **planned, nothing generated yet.** Nothing in this plan runs until the
approval gates below are passed.

## What stays code and what becomes art

| Stays SVG / HTML (live or text) | Becomes illustrated art |
|---|---|
| Business names on the café sign, bakery sign and pop-up banner | Building façades, with **blank** sign boards |
| "POP-UP TODAY" chalk board text, district finger-posts | The street, canal, bridge, trees and lamps |
| Hours ribbon, overlap column, booking bar, labels | Sky and the distant skyline |
| Route between the two doors, door markers | Café back room, quiet and busy versions |
| Pins: capacity, hours, km, people, money | Bakery window with the oven |
| The step rail, cards and fictional-data tag | Foreground counter: cup, cake stand, plant, and a variant with loaves |

The generated images must contain **no text, logos or real brands**. All
lettering is overlaid from the data, so renaming a business in the app still
renames it in the story.

## Art direction

- **Moment:** a winter Tuesday, late afternoon. A low sun sits behind the hills on the left, the sky runs from indigo to apricot, and the windows are warm.
- **Medium:** painterly gouache-and-ink illustration. Visible brush texture, soft bounced light, crisp silhouettes and a restrained palette:
  - deep indigo `#1c2163`
  - café blue `#3d46ad`
  - brick `#9a5228`
  - window amber `#f0a94e`
  - teal-green accents `#2fbf85`
  It should read as made for this product, not as a stock town.
- **Viewpoint:** straight-on street elevation, eye level, no isometric angle and no wide-lens distortion. Each layer must be able to slide sideways at a different speed for parallax.
- **People:** friendly, simple, diverse, and not caricatured. Faces are suggested, not detailed.
- **Avoid:** imitating any named artist, studio or website, including the Lantern benchmark. Use no copyrighted characters and no real shopfronts.

### Prompt skeleton (one per asset; reuse the first approved image as a style reference)

> Original painterly gouache illustration, straight-on street elevation, winter dusk, low warm sun from the left, indigo-to-apricot sky, warm lit windows, soft bounced light, visible brush texture, crisp silhouettes. **[ASSET-SPECIFIC LINE]**. Blank sign boards with no lettering, no text, no logos. Transparent or flat background where noted. Consistent lighting from the left.

## Asset list

Sizes come from the camera: the closest shot fills the screen with 540 world
units, which needs about 4.5 image px per unit on a large high-density display.
Coordinates are in the scene's world units (see `js/story.js`).

| # | Asset | Layer (parallax) | World box (x, y, w, h) | Export size | Notes |
|---|---|---|---|---|---|
| 1 | **Café façade, hero** | mid (1.0) | 676, 520, 850, 780 | 2400 × 2200, alpha | Window opening at 800, 930, 500 × 300 must be **cut out** (alpha). Blank sign board at 760, 822, 680 × 66. Door at x 1350–1446. Awning over the window. |
| 2 | Café back room, quiet | mid, behind 1 | 800, 930, 500, 300 | 2400 × 1440 | Empty tables, chairs, wall clock at (1050, 968), pendant lamps. Seen through the window. |
| 3 | Café back room, busy | mid, behind 1 | same as 2 | 2400 × 1440 | Same room and framing as 2, with about 11 people shaping dough, a baker in an apron, loaves and flour dust. Blank banner strip at 890, 1000, 320 × 30. Cross-fades with 2. |
| 4 | Bakery façade | mid (1.0) | 2030, 400, 640, 900 | 1800 × 2500, alpha | Brick, pitched roof, chimney. Blank sign at 2090, 880, 520 × 62. Lit window at 2110, 1054, 300 × 190 with a glowing arched oven. Door around x 2450–2542. |
| 5 | Street and canal plate | mid (1.0) | −600, 700, 4400, 1100 | 4400 × 1100, alpha above the rooftops | Neighbour buildings, pavement at y 1300, road to 1550, canal crossing near x 1830–2030 with bridge parapets, two street trees. Leave gaps where 1 and 4 sit. |
| 6 | Far skyline | far (0.45) | −1600, 550, 6500, 950 | 4000 × 600, alpha | Two hazy rows of town and a clock tower near x 1660. Low contrast. |
| 7 | Sky | sky (0.12) | very wide | 3000 × 1500 | Gradient, low sun at the left horizon, thin cloud bands, a few early stars. Can stay SVG if art 6 carries enough mood. |
| 8 | Street lamps and bench | near (1.3) | two lamps at x 560 and 2960, base y 1650 | 2 × 300 × 1000, alpha | Separate sprites, so they can slide faster than the street. |
| 9 | Foreground counter | screen space | n/a | 2400 × 500, alpha | Counter edge, cup and saucer, cake stand, plant. Variant 9b adds two loaves on the stand. |

Budget: about 3 MB in total as WebP (quality 80), with assets 2, 3 and 9 the
largest. Everything ships inside the project folder, so it still works offline
and from `file://`.

## Approval gates (nothing proceeds without your yes)

1. **Magnific is free.** You confirm the other session has finished with it, and say whether I drive it or you run the prompts yourself.
2. **Terms.** You confirm your Magnific plan allows using the output in a public portfolio.
3. **Style test.** I generate asset 1 (café façade) in 2–3 variants. You pick one, or redirect the style. This decides the whole set.
4. **Full set.** I generate assets 2–9 using the chosen image as the style reference, and you review them as a contact sheet.
5. **Download.** You approve saving the chosen files into `assets/story/` in this folder, with file names and sizes listed first.

## Integration (after gate 5)

1. Add `assets/story/` and an `ART` table in `story.js` mapping each asset to its world box.
2. In each parallax plane, draw the images with SVG `<image>` elements at their world boxes, under the existing SVG lettering, route, pins and ribbon. The quiet and busy rooms cross-fade with the existing `--busy` value. The foreground counter uses the existing screen-space layer.
3. Keep the current SVG scene as the fallback: it shows if an image fails to load, and in print and forced-colours modes.
4. The static still images (reduced motion, short windows) use the same art.
5. Line up the anchors (the window cut-out, sign boards, doors and the pin points listed in `app.js`) with a debug overlay, then remove the overlay.
6. Re-run the checks from the last round:
   - desktop and 360–420 px sweeps in both directions
   - reduced motion, keyboard, and `file://` in headless Chrome
   - the core regression, `node tests/rules.test.js` and the design detector
   - image load time and total weight

## Fallback if Magnific isn't used

- Add the full Higgsfield connector (the one here is read-only) and run the same prompts there.
- Or supply your own illustrations at the sizes above, and I'll do the integration only.
