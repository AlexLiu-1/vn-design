# Hook Opening Kit: style card

Source tags: **[chosen]** = decision of the pack authors, **[measured]** = read by a tool, **[seen]** = looked at in preview frames, **[unconfirmed]** = not checked.

## 0. When to use

A 3-5 s promo "head" (hook) in front of a talking-head video: a full-screen impact title, a suspense question card, an authority title with a brand wall, or a number hook. Text is built behind and in front of the speaker (2.5D), driven by VN's own items only.

**Core style (must keep)**
- The first impact lands at 0.12 s with a sound effect; at least two visual events in 0-1 s; a new event every 0.4-0.6 s; 5 s total. [chosen]
- Three layers: dimmed video, title behind the cut-out speaker, key words in front of the speaker, with a face guard above them. [chosen]
- Heavy sans title (Inter-Black), slam-in with bounce, bottom row of short lines that pop in one by one. [chosen]
- Original speech muted; music plus short sound effects carry the timing. [chosen]

**Adjustable**: theme colours (section 1), the words, the number of bottom lines, the logo set, aspect ratio (16:9 or 9:16), tension level in 9:16.

**Does not fit**: videos whose speaker covers the whole frame with no room for a title, hooks longer than 8 s, scripts that must be timed word by word to the speech.

## 1. Design tokens

Default theme "volt" (all values also in `tokens/tokens.json`):

| Role | Colour | Used for |
|---|---|---|
| bg | #0A0A0A | dim layer, colour backgrounds |
| ink | #FFFFFF | main text |
| accent | #FFE600 | key word, number |
| accent-ink | #0A0A0A | text on accent blocks |
| sub | #9A9A9A | small labels |
| tile | #FFFFFF | logo tiles |
| flash | #FFFFFF | hit flashes |

Other themes are in `tokens/themes/`: **signal** (bg #F4F1EA, ink #111111, accent #E5322D) and **ocean** (bg #0B1B3A, accent #F5C451). A theme names only the roles it changes.

Preset palettes: `tokens/theme-map.json` maps `bg`, `ink`, `accent`, `accent-ink` and `sub` to the standard palette slots (`tile` and `flash` stay as they are). This pack has no build recipe, so `--palette` does not recolour a build: run `vn-design palette show <palette> --pack <pack>` and use the `colors` it prints as the theme values for those five roles. The logo tiles are bitmaps and keep their own colours.

Font: **Inter-Black** [chosen] (VN built-in, English). For other scripts use a bold local font plus a stroke.

Sizes: VN font size is relative to the canvas width, so the same size fills the same width in 16:9 and 9:16. Per character about 0.0017 x font size of the canvas width for Inter-Black capitals [measured]. Minimum size 18, bottom row 26 or more.

## 2. Media and inputs

- `background_video`: a talking head, one person, 5 s or longer, the person centred. Bring your own; the pack ships none.
- Texts: `title` (up to about 14 characters), `keyword` (up to 8), `lines` (four short lines), optional `number`.
- Optional `logos`: the 20 images in `reusable/logos/` or your own tiles.
- Music and sound effects: VN built-in (section 3).

## 3. How to make it in VN

Use VN's own items first; see `feasibility.json` for each effect. Resources are in `reusable/vn-presets.json`; confirm them with `search_resources` before use because ids can change with the catalogue.

**Layer stack (bottom to top)**
1. Main track: the video, speech muted (`set_clip_audio`).
2. Dim overlay: full-frame black colour overlay, layer 0, opacity 0.5, keyframed down to 0.15-0.25 on each hit (never 0.05).
3. Back texts: the title, on a layer below the cut-out.
4. Cut-out overlay: the same video with `set_cutout_video` (feather 3, muted).
5. Front texts: key word, logos, bottom row.
6. Face guard: a second cut-out copy at the highest layer with a rectangle mask.

**Face guard mask**: 16:9 `x .5 y .34 width .3 height .46 corner 100 feather 12`; 9:16 `x .5 y .4 width .6 height .44 corner 100 feather 10`. Re-measure the face box for a new video. Front text must stay outside the face box.

**Sound**: music "Discover" volume 0.5 with a 0.6 s fade out; sound effects at 0.3-0.5. Measured result about -18.5 to -19.5 LUFS, true peak -3.5 to -4.6 dBTP. [measured, 16:9 and 9:16]

**Text effects**: `textfx.style.white-black-sticker` (back title) and `textfx.style.yellow-orange-pop` (key word). They cannot take a text animation: do the slam with keyframes. They recolour the fill only; for a full theme switch use plain text with colour and stroke keyframes.

**Keyframe limits**: keyframes at least 0.05 s apart; x and y between 0 and 1 (use x 0 or 1 with a large scale to bleed off the edge); a keyframed text cannot change font size or position through `update_text`, so scale by keyframes.

### 3.1 Hook 1: Impact title
Back title (two short words, behind the speaker) slams in at 0.12 s with a back-out bounce (9:16: scale 3.6 to 1.55; 16:9 front word: scale 2.2 to 0.85), x jitter, then a slow +6-10 % drift. A front key word enters from the side at an angle of 5-8 degrees (16:9 x 0.74 or 0.26, y 0.4; 9:16 y about 0.68). Bottom row: four lines at about 1.3 s, 1.9 s, 2.5 s, 3.7 s, y 0.88 (9:16 y 0.84-0.9).

### 3.2 Hook 2: Question card
Three-part question in large stacked words (first words behind, the last question word in front below the face), then the answer line pops in at about 3 s. Add a hit flash on every new line.

### 3.3 Hook 3: Brand wall
20 logo tiles (0.15 of the width, 16:9 ratio) appear one by one with the plop sound on a 2 x 6 grid around the speaker's head, then a title "N + noun" in front and your own brand tile larger at the end. Parts of tiles may sit behind hair.

### 3.4 Hook 4: Number hook
A counter runs up to the big number (font size 230 in 9:16), the number holds at scale 1.8, then drops to the final "1" at scale 2.2-2.4 and two labels appear in front of the chest (layer above the cut-out, otherwise the torso hides them), then the bottom lines.

### 3.5 9:16 tension version (text-only hooks)
Title about 1.0-1.1 x the canvas width with at most 5 % bleed (above about 7 % the first and last letters are cut). Front words scale 1.4-2.3 at y 0.68-0.8, tilt 6-8 degrees. Slam from 3.6-5 x, back-out, then shake: x +-0.03, rotation +-2 degrees for four frames. Bottom lines whip in alternately from x 0 and x 1 with rotation +-8 degrees to 0, scale 1.35-1.7 (wide words 1.35 at most).

## 4. Cost and privacy

0 credits, no uploads, no VN Pro resources. Music, sound effects and fonts are free VN built-ins. Cloud transcription is never needed: the speech is muted and not used for timing.

## 5. Acceptance checklist

See `checklist.json` (10 items).

## 6. Do not copy

No reference video was used. Do not put a real person's face, voice or brand logos into published output without the right to use them; the logos shipped here are for compatibility walls only (see README).

## 7. Open questions

See `unrecovered.json`: Windows build, other speakers' face boxes, full theme recolour of effect packs, listening check.
