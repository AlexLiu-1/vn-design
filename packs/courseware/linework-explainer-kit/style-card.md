# Style card: Linework Explainer Kit

Source tags: **[measured]** measured on this pack's sample exports, **[chosen]** a design decision of the pack, **[unconfirmed]** not yet checked.

## Core style (must keep) / adjustable

Must keep: warm paper `#FDFDFC` with a very faint square grid [chosen]; black hand-drawn pen figures with exaggerated, varied faces [chosen]; a large, short, hand-lettered heading as the focal point, 1-4 words [chosen]; yellow sticky notes, red marker underline, green tick [chosen]; a single-line grey caption at the bottom [chosen]; quiet bed music and small pop and paper sounds under the voice [chosen].
Adjustable: shot order, props, headings, figure poses, accent colours, music track, voice.

## How the look is built in VN

Most of the look is made of VN's own project items, so it stays editable: colour clips for the paper and the notes, text items for headings, stickers for stars, an imported SRT for captions, text animations, masks, keyframes and the VN sound library.
Three things VN cannot draw as items are SVG overlays, each tagged with `data-vn-reason`: the faint grid (`steps`), the stick figures and their gestures (`group`), and outline props such as the mountain and the stairs (`undrawable`). Figures are drawn in code (`engine/linework_fig.py`, actions in `engine/linework_actions.py`), so a figure costs 0 credits and every pose, face and hand can be changed by a parameter. Actions are SVG overlays with SMIL animation inside; VN plays them and exports them [measured: a 38 s reel of all 35 was built, previewed and exported in VN 1.9.0].

## Design tokens

Colours (`tokens/tokens.json`; other numbers in `tokens/design-values.json`):

| Role | Hex | Source |
|---|---|---|
| paper | #FDFDFC | [chosen] |
| grid lines | #4C5A69 at opacity 0.06, 96 px spacing at 1080p, stops at y 915 | [chosen] (raised from a fainter value so it shows in previews) |
| ink (figure) | #2B2B2B | [chosen] |
| note outline | #333638 | [chosen] |
| heading text | #20231F | [chosen] |
| caption | #535353 | [chosen] |
| red accent | #EC4338 | [chosen] |
| yellow note | #FFF3B0 | [chosen] |
| green tick | #3FA36C | [chosen] |
| blue drop (sweat, tear) | #6FA8DC | [chosen] |

Fonts: ShortStack for Latin headings and captions (in VN's library). Chinese: TsangerShuYuanT-W05 (VN library, downloads on first use) [unconfirmed]: not tried.

## Figure acting

* Expressions (35, plus 2 lip-sync mouths): the mood is carried by the brows and the mouth, with a small mark when it helps (sweat drop, tear, blush hatching, anger lines, stars, a light bulb, Zs). Eyes stay narrow vertical ovals, except where the face needs wide or dot eyes (surprise, fear, hope, speechless) [chosen].
* Poses: one hand carries a gesture, the other rests or is loose; pointing always uses the index finger; two hands act together only when the gesture is symmetric (surrender, clap, pray, stretch) [chosen].
* Actions (30) and extra gaits (5) are short loops in which the whole body moves; use them for the shot's main beat and cut away before the loop repeats more than twice, or the motion reads as mechanical [chosen].
* Pair a face with a pose that fits it (the presets do this) and change face, pose or action in every shot [chosen].

## Page / shot grammar (video-style)

* One idea per shot, 1.5-3.6 s; the principal picture changes at least every 2.5 s [chosen].
* Heading top-left (y 0.14), figure feet on y 0.78 (never below 0.786), figure height at most 0.5625 of the frame (the kit draws it at 0.54), props and notes in the free half, caption at y 0.92.
* The build follows the spoken words: the first beat of a shot is on its first word, heading and figure appear together, props and notes pop on the word that names them, a mark (underline, tick, stars) lands on the payoff word.
* Do not repeat the same build (title, icon, underline) in every shot; use at most 1-2 underlines per video.
* Note centres stay at y 0.66 or above (y 0.66 at most), so notes never touch the caption row at y 0.92.

## Voice, captions, sound

* Voice: VN text-to-speech, one fixed voice, native speed. The samples used Adam (Narration): 157 characters cost 1.26 credits and 336 characters were quoted at 2.76 credits (price per character 0.008) [measured]. Voice loudness about -19 LUFS, true peak about -1.6 to -2.9 dBTP [measured].
* Captions: your own SRT, one line, ShortStack 12-16 (12 keeps lines of up to 40 characters on one line), `#535353`, y 0.92. VN's voiced captions are hidden with opacity keyframes [measured].
* Voice timing: VN's voiced-caption blocks are not the audio timing (they were up to 0.45 s off). Export the audio only, then run `transcribe_media` (local) and `analyze_audio` silence detection (-30 dB, 0.05 s) to place cuts and captions [measured].
* Music: a quiet VN library track at volume 0.10 (check the licence VN shows before commercial use). Sound effects: a page turn on cuts, a soft pop on notes, a whoosh on a reveal, a ding on the tick [chosen].

## VN feasibility (see `feasibility.json`)

Native VN items: paper, headings, notes, underline, tick, stars, captions, sound. Thin hand-drawn arrows, curved underlines, circles, ticks and question or exclamation marks come from the figure kit (`reusable/figure-library/marks-anim/`, reason `steps`) because VN's library arrow sticker is too chunky for this look. SVG with reason: faint grid (`steps`), figures (`group`), mountain and stairs outlines (`undrawable`).

## Not included

No third-party videos, scripts, character art, fonts or channel material. Fonts and audio come from VN's own library. The worked example is original content.

## Open questions

* Word-level timing: VN gives sentence blocks only; word anchors are estimates unless you buy cloud word-level recognition [unconfirmed].
* A native 9:16 version needs its own layout and has not been built [unconfirmed].
* The mix of music and effects was measured, not listened to [unconfirmed].

## Production flow

Voice first, then everything anchored to word times; credits only after a quote and a yes. Stages, gates and file formats: `workflow/production-workflow.md`; compiler and acceptance gates G1-G8: `engine/linework_plan.py`.
