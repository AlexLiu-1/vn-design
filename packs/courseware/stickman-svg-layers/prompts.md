# 提示词包：SVG 分层火柴人讲解片

模型用提示词为英文；说明用中文。变量写成 `{VARIABLE}`。本包不用 CawCut，所以没有 `{{Image N}}`；这些提示词是给"负责这条片子的 Claude 代理"用的（可直接贴进新会话）。

## 组 1 · 脚本

变量：`{TOPIC}` `{LENGTH_SEC}`（30/60/90）`{LANG}`（zh）`{CTA}`

```text
You write a script for a faceless stick-figure explainer short, in {LANG}. Topic: "{TOPIC}". Target length: {LENGTH_SEC} seconds.

Output a table grouped by scene. A scene is 3 to 5 shots and 15 to 25 seconds. Columns: SHOT, TIME, VISUAL, MOTION, VO.
- VISUAL: one sentence, who is where and doing what. White background, black stick figure with a hollow round head and no face, at most 3 accent colours, each with one fixed meaning (red = distraction or drain, blue = focus or a good state). Say which props appear.
- MOTION: only what one element does (appears, drops in, jiggles, blinks, slides, rotates, scales). Never a whole-frame entrance, exit, push or transition. Name the element explicitly: it will become its own SVG layer. Also list, in a LAYERS note, any element that does not move now but might be animated later (it still gets its own layer); everything else is the base.
- VO: one sentence, under 20 Chinese characters, one visible action per sentence. No greeting, no filler.
Structure over the scenes: hook, break the assumption, reveal the mechanism with 1-2 props the figure can act out, the underlying truth, a punchline plus {CTA}.
Narration budget: about 4.2 Chinese characters per second including pauses (60 s = about 250 characters). Delivery is natural speed and is never sped up.
Also output the narration as ONE line of plain text with no line breaks (the TTS tool fails on newlines).
Mark any claim from research as hedged ("may", "can") when the evidence is contested.
```

## 组 2 · 开场与结尾（VN 代理）

```text
Opening (first 3 seconds): the first frame already shows the figure doing one concrete thing; picture, narration and the first caption all start within the first second; no title card, no logo, no black lead-in.
Ending: the narration ends on the punchline, then the question. Hold the final composition about 0.5 seconds after the last word, no fade-out. The last shot hands over to the viewer (for example the figure holds out an empty speech bubble with three blinking dots). Do not add a platform logo, handle or channel name unless the user supplies one.
```

## 组 3 · 画面：SVG 分层 + 元素动效（VN 代理）

```text
You build the picture with Python-generated SVG and VN MCP. Never ask an image model for the figure.

Drawing rules (1920x1080 viewBox, text-free):
- White background #FFFFFF, ink #000000, one stroke weight 8 for figure and props (6 for thin helper lines), round caps and joins. Keep every stroke inside the viewBox.
- Figure: hollow circle head (r 52), no face, no clothing, exactly two arms and two legs, single lines. Raised arms need elbows set outward so they do not read as hair or a hat. Use the engine's parts instead of drawing by hand: poses = body x arms x legs (engine/stickman.py), props by name (engine/props.py); names in reusable/pose-sheet/INDEX.md.
- Accent colours: red #E5262D = distraction/drain, blue #1F5BFF = focus. No grey, gradient, shadow or texture.
- No text inside the SVG. Labels are VN text items added later.
- RULE 3: every element's canvas is as small as possible, never the size of the video frame. Keep drawing in video pixel coordinates, but give each layer a viewBox that just fits its content (plus stroke padding) and an overlay frame with the matching fractions; split the base image into objects too (floor, mountain, sofa, figure). The engine (engine/build.py + engine/bbox.py) does this for every layer and for every base object; for hand-drawn SVG use tools/tight_svg.py. Use a layer "pivot" only to turn or scale about a point that is not the element's centre. Exceptions: a full-frame colour background, or an element that really fills the frame.
- RULE 1: split into layers WHILE you draw, never afterwards. Moving elements and elements that might be animated later each get their own layer; things that certainly never move stay in the base. Overlays sit above the main track, so anything that must be hidden behind a base element needs that element in a layer too.
- Build every shot from NAMED LAYERS in the storyboard JSON: `base` (objects that never move, each still its own small canvas) and `layers` (one per element that moves or might move, with `motions` presets). Run engine.build, engine.lint_svg and engine.render; show the contact sheet; after approval execute plan.json in order.
- An element that must ROTATE gets a small square SVG centred exactly on its pivot, and its overlay frame is aligned to that pivot. VN rotates and scales an overlay about its own centre.

Workflow: draw ONE scene as static keyframes, show them to the user, wait for approval, then the next. Only after the static frames are approved do the motion pass.
Motion pass (VN): main track = each shot's _base.svg (scaleMode fit); overlays = element layers (frame {x:0,y:0,width:1,height:1}, fit fit; rotating ones use their pivot frame); keyframes only on elements: opacity, x, y, scale, rotation, with easing back-out / cubic-out / ease. Never animate the whole frame. Preview frames after each scene and say what was NOT checked (continuous playback).
```

## 组 4 · 字幕、画内文字、时间（VN 代理）

```text
Timing: after the narration exists, export audio-only, run silence analysis (threshold -38 dB, min 0.2 s) and derive each sentence's speech start and end plus the comma pauses. A shot starts 0.12 s before its sentence; the last frame holds 0.5 s. Do NOT estimate from character counts (it was off by up to 1 s).
Captions (RULE 2): ONE line per caption, at most about 14 Chinese characters; a long sentence is never left to wrap, it is split when you write the SRT (tools/split_captions.py: commas, then connectives, then after particles) and the SRT is checked with `split_captions.py --check` before import. Captions: one short semantic phrase per cue, single line, no trailing comma or full stop (keep question marks), cue start = measured speech start, cue end = measured speech end + 0.18 s without overlapping the next cue. Import with import_srt, caption style black_fill, font SourceHanSansCN-Bold, bottom y 0.9, size about 11 in VN units for a 1080p canvas (show the user and let them adjust).
VN gives the TTS narration as a few long voiced captions. Keep them for the sound but hide them with opacity-0 keyframes so style edits do not reach them; after importing the SRT set its opacity back to 1 and re-set the font size. All captions share one style: edit one and all change.
In-scene text (add_text, red or blue, same font): it is an element; give it an opacity fade-in and, if it sits on a tilted object, the same rotation. Once a text has keyframes, change its position only with set_keyframes.
When you come back to a project the user may have edited it: call get_project_changes first and tell them what changed.
```

## 组 5 · 音频（声音设置 + VN 代理）

```text
Voice: list 3 candidate voices with preview links, let the user listen and choose; one voice for the whole video, speed 1.0. TTS text must be one line with no newlines. Quote the price (per character) first; generate_tts needs maxCredits equal to what the user agreed; a project keeps one voice-over (replaceExisting to redo).
Sound effects: VN presets only, one per visible action, far under the narration (volume 0.35-0.4). Read when_not_to_use first. Use the intensity-4 "Bling" for at most two reveals.
Loudness: measure the exported audio first. Raise the narration with volume keyframes on the voiced captions until about -16 LUFS, but stop when the true peak would pass -1 dBTP (VN has no limiter). Report the measured values, never the targets, and delete the temporary audio exports from the outbox.
```
