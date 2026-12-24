# Style card · DV data-chart motion (16:9 + 9:16, native VN overlays)

> Tags: **[measured]** · **[seen]** · **[inferred]** · **[?]** unconfirmed. Numbers are starting values, not hard constraints.

## Core style (must keep) vs adjustable
| Must keep | Adjustable |
|---|---|
| Dark background + fine grid + one bright accent colour + one contrast colour [seen] | **All colours** (theme tokens, see §1) |
| Condensed italic title, second half in the accent colour [seen] | Title font (default Mohave Medium Italic) |
| Staggered entrances (about 0.15–0.8 s per item), final hold of 2–3 s [measured] | Stagger interval, growth duration (default 0.6–1.1 s) |
| Numbers roll in discrete steps (0.1–0.12 s each) [measured] | Step count, start and end values |
| Native overlays for chart bodies; SVG only for arcs, polylines, many-segment columns, background | Which component to use |

## A. Core

### 0. Scope
- Use for: **data-chart segments** inside data-explainer short videos (one segment is 6–8 s; segments can be chained): ranking, share, comparison, trend, ratio, composition.
- Assumes: no presenter, no audio track; the user supplies only **topic + data** (+ optional theme colours).
- Not for: live data-driven charts, maps, 3D, or frame-exact reproduction of any source.
- One line: a dark, techy infographic — accent-coloured bars, rings and lines grow item by item, big numbers roll and settle.

### 1. Design tokens (`tokens/tokens.json`, `tokens/design-notes.json`, `reusable/engine/theme_*.json`)
- Built-in theme: `orange-white` (primary #FF7A1A, secondary #F5F1EA, accent #FFB36B, bg #0E0B08). Add themes by copying the JSON and changing the values. Any `custom:<bg>:<accent>` pair is derived into the same roles by `themes.py` (light backgrounds flip text and lines to dark ink; the alert colour avoids the accent hue). The preset palettes are kept by the skill, not by this pack: `vn-design palette list`, and `vn-design plan <pack> --palette <id>` prints the `custom:<bg>:<accent>` argument for the engine.
- **Every colour is a role** (bg / primary / primaryDim / secondary / secondaryDim / accent / neutral / track / surface / text / textDim / textMuted / onPrimary / badgeNeutral / grid / seg1-3 …).
- Fonts: title Mohave-MediumItalic; body Inter-SemiBold, emphasis Inter-Bold, numbers and big headings Inter-ExtraBold. Size conversion: **VN font size = pixel size ÷ 2.53** (960×540 basis) [measured].
- Positions are canvas ratios (x/960, y/540). VN text x, y are the **centre of the text box**; left or right alignment uses the width table (`metrics.py`, error < 1 % [measured]).

#### 1.1 Tokens of the orange-white theme (mirrors `tokens/tokens.json`; the roles, the layout and the type-scale ranges are in `tokens/design-notes.json`)
| Role | Use | Value |
|---|---|---|
| `bg` | background base | `#0E0B08` |
| `primary` | accent: highlighted bars, badges, big numbers | `#FF7A1A` |
| `primaryDim` | dimmed accent | `#B85A12` |
| `secondary` | second colour | `#F5F1EA` |
| `secondaryDim` | dimmed second colour | `#8A8178` |
| `accent` | emphasis | `#FFB36B` |
| `neutral` | non-highlighted bars | `#B8B2AA` |
| `track` | tracks and base plates | `#1A1511` |
| `surface` | highlighted card background | `#2A1608` |
| `text` | main text | `#FFFFFF` |
| `textDim` | secondary text | `#E6E0D8` |
| `textMuted` | muted text | `#A39A8F` |
| `onPrimary` | text on accent blocks | `#1A0E05` |
| `badgeNeutral` | neutral badge | `#2E2721` |
| `grid` | grid lines | `#FF9A4D` |
| `seg1` | stacked column layer 1 | `#6A625A` |
| `seg2` | stacked column layer 2 | `#403A34` |
| `seg3` | stacked column layer 3 | `#2B2621` |
| `cardIcon` | list icon background | `#2E2318` |
| `ringTrack` | donut track | `#221B15` |
| `barLight` | light bar | `#F5F1EA` |
| `legendBg` | legend background | `#1A1511` |
| `legendDot1` | legend dot 1 | `#9a9288` |
| `legendDot2` | legend dot 2 | `#6a625a` |
| `legendDot3` | legend dot 3 | `#463f38` |
| `tagDark` | dark tag | `#2E1A0C` |
| `subPill` | sub pill | `#4A2508` |
| `glow` | glow | `#2A1608` |
| `divider` | divider | `#150F0A` |

| Font role | VN font |
|---|---|
| `fontDisplay` | `Mohave-MediumItalic` |
| `fontText` | `Inter-SemiBold` |
| `fontStrong` | `Inter-Bold` |
| `fontHeavy` | `Inter-ExtraBold` |

### 2. Topic / data / derived (the user supplies only the first two)
| Component | Topic (wording) | Data | Derived (computed) |
|---|---|---|---|
| DV-01 number roll · ratio | tag, title, two metric names, ratio note | A and B (display text + number) | rounded ratio, mini-bar width, ratio roll sequence, segmented bar |
| DV-02 progress · ranking | titleA / titleB, badge, threshold label | rows[{label,value}] (3–6 rows) + threshold | rounded maximum, bar width, rank number, threshold line position, **highlight = rows at or above the threshold** |
| DV-03 diverging bars | tag, title, left and right column names | rows[{label,±value}] (3–6 rows) | scale, direction and colour, per-row timing |
| DV-04 timeline · stacked columns | titleA / titleB, callout note | periods[] × series[] percentage matrix (rows sum to 100) | column height and width, in-column labels, last-period highlight, other series dimmed, callout from last period |
| DV-05 timeline · line chart | focus and reference series names, note, cap label | x labels + two series of N points + end values | y ticks, line path and length, area, headline % roll, cap number roll |
| DV-06 donut · centre roll | titleA / titleB, centre label, highlight note | items[{label,value,delta}] (2–4 items) + unit | shares, arc lengths, centre sum roll, first-item highlight, other rows dimmed |
| DV-07 rose donut | titleA, titleB1/B2, headline note | rows[[label,value]] (3–5) + headline % | sector radius, label sides, headline bar | 
| DV-08 highlight card | tag | line1, line2, big number, pill note | highlight boxes, sticker pop |
| DV-09 flow fan-out | tag, source name | rows (≤ 4 labels) | row y, connector and check timing |
| DV-10 KPI row + share bar | titleA, titleB | items[[label, big, unit, share]] x 4 | mini bars, share bar widths |
| DV-11 stat grid | title, tag, code | stats[[label, value, bar]] x 4 | bar widths |
| DV-12 leaderboard cards | titleA, titleB | items[{name, sub, prefix, unit, value}] x 2 + badge | value roll |
| DV-13 grouped columns | titleA, titleB, badge | series x 2, groups x 3 | per-group bar heights |
| DV-14 paired bars | titleA, titleB | names x 2, metrics x 2 | bar fill, delta pills |
| DV-15 radar | tag, titleA, titleB | axes[[name, score]] x 5 | vertices, weakest axis |
| DV-16 top-k list | phrase, title, tag, note | rows[[word, pct]] x 4 | bar widths, top value roll |
| DV-17 stacked area | titleA, titleB | names x 3, months x 5, series x 3 (13 points), ymax, note | stacked tops, legend values, total counter |
| DV-18 gap lines | titleA, titleB, sub | names x 2, months x 6, rent/wages x 12 | gap in points, bracket position |
| DV-19 drop arrows | tag, titleA, titleB | names x 2, years x 4, drops[%] x 4 | paid heights, arrow ends |
| DV-20 highlight columns | titleA, titleB | cats[[name, start, end]] x 3, hi, ymax | bar heights, dim step |
Field details are in `reusable/engine/chart_specs.json`; samples are in `reusable/engine/samples/*.json` (A = original sample, B = second original sample used for the demos).

### 3. How to build it in VN (native first)
| Effect | VN approach | Status |
|---|---|---|
| Bars, tracks, badges, cards, dividers, threshold line | `add_overlay` colour blocks (frame = canvas ratio, opacity) | Supported |
| Bar growth | Colour block + `set_mask` rectangle (width 1) + `set_keyframes` mask `width 0.02→1` (rightwards `x 0→0.5`, leftwards `x 1→0.5`, downwards `y/height`); overlay `atSec` = growth start | Supported [verified] |
| Dots | Colour block + `set_mask circle size 0.7` | Supported |
| Text, labels, values | `add_text` (single colour); fade-in `set_animation in fade` (`applyToAll`) | Supported |
| Two-colour title | First half white + second half accent, **two text items**, widths joined with the width table | Approximate |
| Number roll | Consecutive text items, each ≥ 0.1 s, last one held to the end | Approximate (no native counter) |
| Number move + scale (DV-01) | Text keyframes `x, y, scale` | Supported |
| Row dimming | Text / block `opacity` keyframes 1→0.5 | Supported |
| Donut arcs | SVG `stroke-dasharray` animation (`ring_donut.svg`) | SVG only |
| Line + area | SVG `stroke-dashoffset` + `clipPath` (**`pathLength` is ignored**, use real lengths) | SVG only |
| 32-segment stacked columns | SVG `scale` animation (with ids, editable via `update_svg`) | SVG only (native would need 32 layers + 32 mask groups) |
| Background grid / glow | SVG file as the **main-track clip** (`replace_media`; **never `add_clips` at position 0**, it shifts attached overlays) | Supported |
| Gradient bars / light sweeps / glow pulses | No native equivalent; use flat colour | Approximate / missing |
| Dashed lines | None; use thin low-opacity solid lines | Approximate |
| Several colours inside one text item | Not supported (text items are single-colour) | Missing |

### 4. Cost and privacy
- Pro resources: none (Mohave is free and downloads on first use). Credits: 0. User media uploaded: none (everything is local). Matches the `vn` block in the manifest.

### 5. Checklist
- [ ] Each chart is generated from topic + data + theme only; no numbers edited by hand
- [ ] Every colour comes from a theme token; no leftover colours (especially in SVG and background)
- [ ] Layout does not overflow after row / period / item counts change (DV-02 up to 6 rows, DV-03 ≤ 6, DV-06 ≤ 4)
- [ ] Final rolled number = data value (DV-06 centre = sum of items)
- [ ] No labels overlap (DV-05: watch the reference series end vs the note label; the planner has no collision detection)
- [ ] Each component holds still for ≥ 2 s at the end
- [ ] `preview_frames` check: one frame each for entrance, middle, final
- [ ] No text overflows the canvas (right-aligned values, long titles)
- [ ] Project count stays below the VN free-plan limit of 30
- [ ] Export at 1080p/24 fps; file name matches the component

### 6. Do not copy
Do not reuse anyone else's data, company or country examples, series titles or wording. Reuse only the layout, motion rhythm and colour roles.

### 7. Open questions
- [?] In-place recolouring (without rebuilding) is not verified: it needs per-item `update_text` / `set_clip_appearance` by role, and built items carry no role marker.
- [?] Gradients, glow, dashed lines and multi-colour text are missing, so visual fidelity is about 8/10.
- [?] Not built: radial chart, data card, search UI, video HUD, flow tree.

## B1. video-style module (data-chart edition)
1. **Segment skeleton (6–8 s)**: 0–0.5 s title / tag entrance → 0.5–2.5 s data elements enter in sequence → 2.5–4.5 s highlight / big number / roll → 4.5–7 s hold. When chaining segments use a 0.4 s `dissolve` or a hard cut.
2. **Script**: no narration. If narration is added, one sentence per segment (≤ 28 English words) stating the takeaway; numbers must match the chart end values.
3. **Shooting**: none (pure graphics). A DV-xx page can be overlaid on user footage: use the footage as background and add a dark layer.
4. **Editing rules**: fade-in 0.3 s for entrances; growth `cubic-out`; number-roll step 0.1–0.12 s, 6–13 steps; row dimming 0.5 s; hold on the last segment.
5. **Captions**: none; all words are on-screen text items.
6. **Audio**: no audio track. Optionally add a light UI sound from the VN sound library once per element entrance (not done [?]).

## C. Aspect ratios (9:16 added in v0.2)
**Confirmation path (before generating any video, one question per step): ① aspect → ② colours → ③ topic → ④ data.** The aspect decides layout and planner (`build.py 16x9|9x16`), colours pick a theme or custom role colours, topic = wording, data = numbers. After step ④ show the derived values (shares, ratio, roll end values, highlighted rows) before building.

### C1. Layout differences between 9:16 and 16:9
- **Content area**: content sits in the upper ~72 % of the frame (y ≤ 0.72); the lower 28 % is left free for platform UI [measured]. The canvas basis is 540×960; layouts are written in 480×854 reference px and multiplied by 1.125 [measured].
- **Font size**: VN font size scales with **canvas width**: `VN size = em_px × 1.125 ÷ (2.53 × 540/960)` (÷ 2.53 on a 960-wide 16:9 canvas) [measured].
- dv01: not side by side; A is centred then moves up, B appears below it → both shrink and left-align → bars below → ratio as a large centred number → pill + subtitle.
- dv02: name and rank sit **above the bar**, value on the right of the track; row pitch 69.5 px; title and badge left-aligned.
- dv03: single centred column; axis at x = 240; scale 6.95 px per unit (15.8 in 16:9).
- dv04: legend under the title; narrower columns; abbreviated years (`'90`); the callout moves below the chart as one centred row of three parts (name / big number / note).
- dv05: big number and note at top left, chart below; end labels on the right, cap label at bottom left.
- dv06: centred title; donut on top, list below, cards spanning the full width.
- **Same capability limits as 16:9**; builds use the final static layout.

### C2. Feasibility of chart types not built yet [inferred]
| Item | Approach | Expected |
|---|---|---|
| Slider meters | Track + progress = colour blocks with mask-width keyframes; knob = block + circle mask with position keyframes; percentage roll = stepped text; action list = blocks + text | All native |
| Video HUD | User video on the main track; top number roll = stepped text; three bottom readouts = text + thin line blocks | All native (user must supply the video) |
| Radar | Pentagon grid + data polygon as SVG (animated vertices); labels, values and callout card = native text + blocks | Graphic SVG, rest native |
## 9:16 builds of dv10-dv20 (v1.0)
Same data and timing as 16:9; layouts are re-stacked for portrait (single column, two-line titles, bigger type, content covering about 85-90 % of the frame). Planners: `reusable/engine/planner9x_dv10.py` to `planner9x_dv20.py`.
