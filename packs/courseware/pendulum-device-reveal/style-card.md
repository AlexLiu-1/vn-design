# Style card: Pendulum Device Reveal

## 0. When to use

Fits: short vertical product or service promos (10 to 40 s) where one idea changes card by card, for example a studio showing "before and after" pages, a template shop, a feature tour. The narration drives the cuts.

Does not fit: long videos, videos with live footage, anything without a spoken line per swing.

One line: a logo on a rope swings across a browser window and a phone; the rope line wipes each colour page and its headline into the next.

**Core style (must keep)**
- One rope, one logo, fixed visible rope length per device [chosen].
- Old page ahead of the rope, new page in its wake; wipe edge exactly on the rope line [chosen].
- Hard colour cuts at the rope line, no cross-fade [seen].
- Rounded device corners with the backdrop showing through [seen].
- White rope and white logo on dark pages [seen].

**Adjustable parameters**
- Number of swings (4 to 8), page colours (tokens), headlines, voice, brand name, logo, music.
- Devices: desktop only, or desktop plus phone.

## 1. Design tokens

Colours (also in `tokens/tokens.json`):
backdrop #EDEBE7 [measured]; chrome #DCD8D0 [measured]; ink #1A1816 [measured]; muted text #5A5753 [measured]; rope #0E0E0E [chosen]; selector bar #1B1B1B [measured]; selector text #E9E1DB [measured]; phone bezel #0E0E0E [measured]; page colours: sun #F5C73A, coral #F26A2E, cobalt #2D4FE8, lime #ADEB35, peach #F5D0A5, cream #E6DCCB, charcoal #181818 [measured], mint #BFE8D2 [chosen], pink #F45DA7 [seen].

Fonts: kicker Barlow-SemiBold, headline Barlow-Bold, page display Poppins-ExtraBold, interface Inter-ExtraBold [seen / chosen; closest VN fonts].

Type scale in VN font size units: kicker 19, headline 39, page headline 31 on the desktop and 11.4 on the phone [chosen].

Spacing: 6 percent safe side; rope visible length 246 px (desktop) and 235 px (phone) on a 720 x 1280 canvas [chosen].

## 2. Media and inputs

Topic (one sentence), brand name, a confirmed `script.json`, and either VN's voice or the user's own recording. Optional: a square logo (light and dark versions), music. See `manifest.json` inputs.

## 3. How to make it in VN

See `feasibility.json`. Everything is VN native: colour blocks, texts, rectangle masks, keyframes, sound effects, text to speech. No SVG, no picture is needed except the optional logo. The engine (`engine/pendulum-engine.mjs`, Node only) computes the keyframes; the agent makes every VN call.

## 4. Cost and privacy

No Pro features. Credits: text to speech about 0.008 per character and cloud word times, both quoted first; the free route is the user's own recording plus estimated word times. Uploads: narration text (text to speech) and voice-only audio (cloud word times). Declared in `manifest.json`.

## 5. Acceptance checklist

See `checklist.json` (C1 to C10).

## 6. Do not copy

The reference video's words, brand names, address lines, logo and sound are not in this pack. The page words in `example/script.json` are original placeholders.

## 7. Open questions

See `unrecovered.json`.

## Video-style module

Structure by duration: swing count times about 1.5 to 3 s each, plus a 1 s start and a 1.5 s tail. Script template: one spoken line per swing, at most 8 words, with a two-line page headline of at most 14 characters per line. Editing rules: alternate swing direction; hold the end point until the next sentence starts. Captions: VN's voiced captions or the recording's captions, restyled once with `update_text`. Audio: voice about -14 LUFS, whoosh at each swing start and a click at each cut, music (if any) 15 to 20 dB under the voice.
