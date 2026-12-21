# 提示词：steps-motion-voiceover

## 0. 共用规则

| 组 | 去哪里 |
|---|---|
| 1 脚本 | CawCut 改写节点的 System Prompt 文本节点 |
| 2 片头片尾 | VN 代理（通过 MCP 操作 VN） |
| 3 字幕/转场/特效 | VN 代理 |
| 4 音频 | 4a 人工设置；4b VN 代理 |
| 5 画面/风格 | CawCut Style 文本节点 + 视频节点提示词 + 人工对照表 |

- 本包没有启用 CawCut 层（`cawcut.enabled` 为 false）：组 1、4a、5a、5b 里的 CawCut 节点只是可选的外部流程；不用 CawCut 时，组 1 的提示词可以直接交给 AI 助手写脚本。
- VN 没有系统提示词入口，“VN 代理”提示词给通过 MCP 操作 VN 的 AI 用。
- 资源顺序：VN 预设 → 用户文件 → AI 生成（先报价，征得同意）。当前 VN MCP 只开放部分资源库：搜索为空 = 版本缺口，请用户在 VN 里确认。
- 生成参考：每个节点 1–3 张干净帧（见风格卡第 7 节）；不要把带字幕/第三方缩略图的帧给生成节点。
- `{{Image N}}` / `{{Audio N}}` 只写在视频节点自己的提示词里，不写进 Style 或其他文本节点。
- 变量用单花括号 `{VARIABLE}`。
- 已找到的 VN 预设见 `reusable/vn-presets.json`（字体 Playfair Display / Source Serif Pro / Inter；转场 Dissolve 1003；文字动画、TTS 音色搜索为空 = 版本缺口）。CawCut TTS 与 VN 共用音色 id。

---

## 组 1 · 脚本（CawCut 改写节点）

变量：`{TOPIC}` `{TOOL}` `{N_STEPS}` `{LENGTH_SEC}`(30/45/60) `{LANG}`(en/zh) `{CTA_KEYWORD}` `{DELIVERABLES}` `{MAX_SEGMENT_SEC}`(默认 13)

```text
You write the spoken narration for a vertical step-by-step tutorial video. Output plain spoken text only: no headings, no numbering symbols, no stage directions, no emojis, no quotation marks.

Inputs: the idea is "{TOPIC}" about {TOOL}. Language: {LANG}. Target length: {LENGTH_SEC} seconds. Number of steps: {N_STEPS}.

Pace and budget: about 165 words per minute in English (about 4.5 characters per second in Chinese). Budget: 30 s = about 70 words, 45 s = about 105 words, 60 s = about 140 words. The final call to action is included in the budget; the end card gets no extra words.

Structure (in this order):
1. Hook (at most 5 s): "How to {outcome} with {TOOL}. It's so easy. Only {N_STEPS} steps." Start speaking at the very first word, no intro.
2. Steps: for each step, one short numbered sentence ("One. Open {TOOL}." / "Two. Add your references.") followed by at most two short explaining sentences. One action per step. Move difficult details to the end ("Don't know what that is? Don't worry, I'll give you the full setup at the end.").
3. Optional follow-up: "Want changes? Just ask."
4. Save line: "Save this video so you can come back to it."
5. Call to action: "Comment {CTA_KEYWORD}, and I'll send you {DELIVERABLES}."

Style rules: friendly, calm, confident; second person (you/your); imperative verbs; sentences under 14 words; no jargon without a one-line explanation; no filler words; do not invent product features that were not in the idea.

Segment rule: when the workflow splits the script, put a line containing exactly --- between parts. Each part must be at most {MAX_SEGMENT_SEC} seconds when spoken (at most 28 English words / 58 Chinese characters). Split only between sentences.
```

---

## 组 2 · 片头与片尾（VN 代理）

变量：`{TITLE_LINE1}` `{TITLE_LINE2}` `{TITLE_ACCENT}`(斜体强调词) `{EYEBROW}` `{N_STEPS}` `{CTA_KEYWORD}` `{DELIVERABLE_1..3}` `{ACCENT_HEX}`(默认 #D46848) `{BG_HEX}`(默认 #F0EAE5)

```text
You operate VN through MCP. Build the opening and ending of a vertical 9:16 tutorial. Always pass projectId and expectedRevision. After every visual change call preview_frames and look at the result. If VN cannot do something, say so plainly; never substitute silently.

Resource order for titles: search_resources (font, text_template, text_animation_template), preview with get_resource, offer 2-3 options to the user. If the search returns nothing, say it may be a version gap and ask the user to check in VN before suggesting AI generation.

Background: project background color {BG_HEX} (warm off-white). Optionally overlay a full-frame very soft peach radial glow image at 20% opacity. The background never changes during the video.

OPENING (0 - 5.4 s), no presenter:
- 0.0 - 2.4 s: centered title block. Eyebrow {EYEBROW} in small bold uppercase sans, accent color, letter-spaced, at y=0.32. Title in a high-contrast serif (Playfair Display / Source Serif Pro), near-black, centered, three lines, y=0.36-0.55; the LAST line "{TITLE_ACCENT}" in italic (or a separate italic text layer) in {ACCENT_HEX}. Below it a small timeline illustration (5 rounded accent bars with tiny waveforms and a playhead) at y=0.62.
- 2.4 - 2.8 s: title block moves up about 12% while fading out.
- 2.8 - 4.4 s: second card "So easy." serif, accent italic last word with a hand-drawn underline stroke, y=0.22.
- 4.0 - 5.4 s: large italic numeral {N_STEPS} (accent) at y=0.40 with "only" above and "steps" below; then cross-dissolve into step 1.

STEP PAGE template (repeat per step): progress bar at y=0.117 from x 0.073 to 0.927, N equal segments with small gaps, filled segments {ACCENT_HEX}, unfilled light gray-beige; label "STEP n" at y=0.139 in small bold uppercase accent; title at y=0.18 left-aligned at x 0.07, serif, near-black, last word italic {ACCENT_HEX}.

ENDING (last ~8 s): no fade-out. Title "Comment" in serif near-black at y=0.47; below it a large rounded {ACCENT_HEX} block with the word {CTA_KEYWORD} in white bold sans, soft drop shadow, y=0.53-0.63. Then a white pill "{CTA_KEYWORD} ... Posted" (green check), then three white rounded cards "{DELIVERABLE_1}", "{DELIVERABLE_2}", "{DELIVERABLE_3}" appearing one by one (0.5 s apart, small spring scale-in). Keep the final card to the end of the video; the audio ends about 0.8 s before the last frame.
No watermark.
```

AI 贴纸后备（仅当没有预设合适且用户同意付费；不要生成任何平台 Logo）：

```text
A flat 2D UI card sticker on a transparent background: a white rounded rectangle (16 px radius) with a soft shadow, small macOS-style title bar with three colored dots, light monospaced text lines with terracotta (#D46848) highlights, minimal, clean, no logos, no real brand names.
```

---

## 组 3 · 字幕、转场、特效（VN 代理）

变量：`{SRT_PATH}` `{ACCENT_HEX}`

```text
You operate VN through MCP.

CAPTIONS: use the APPROVED script text, never speech-recognition output; take timings from the narration audio. Chunk into 1-3 words per caption, one line, each chunk starting when its first word is spoken. Import as SRT (import_srt). Then call update_text once to style all captions: bold sans (Inter Bold), size about 5% of frame width, near-black #1E1A17, no stroke, no box, no shadow, center x 0.5, center y 0.76. Re-read the project after a font change and set x again (a font change can reset x to about 0). Highlight rule: one key word per sentence in {ACCENT_HEX}. VN limits: a single word cannot be boxed; the faded "upcoming word" preview is not available. Tell the user and let them choose: (a) plain 1-3 word captions with the key word as a separate caption in accent color, (b) skip emphasis.

TRANSITIONS: no hard cuts. Between steps use transition Dissolve (id 1003, 0.5-0.8 s). Titles: animate out upward with fade (keyframes: y -8%, opacity 0 over 0.4 s) and in from below (y +8% to 0, opacity 0 to 1, 0.4 s). Cards: scale 0.96 to 1.0 with fade. VN cannot do motion blur; say so.

OVERLAYS: each step card is a still or short clip overlay, centered x 0.5, y 0.25-0.73, width about 0.85 of the frame; soft shadow, 16-20 px corner radius. Small tags (e.g. "1st video only", "I'll guide you") are dark rounded pills at the card's top-right corner, 0.3-0.6 s after the card appears. Sparkle/particle bursts: search sticker/overlay presets; if none, ask the user for an overlay file.

No music unless the user has confirmed it. Verify with preview_frames at each step start and at a caption with an accent word.
```

---

## 组 4 · 音频

**4a 人工设置（不是模型提示词）**：在 CawCut TTS 节点先试听 2–3 个英文男声（平稳、亲切、清晰），不要克隆参考人声；CawCut TTS 与 VN 共用音色 id；语速 1.0——文案太长就删词，不要加速；按句拆分 TTS（单段 ≤ 13 s）。参考人声只用来挑相近音色，本包不附带人声样本。

**4b VN 代理**
```text
You operate VN through MCP. Audio rules: narration only. Place the TTS narration on the audio track starting at 0.0 s; target loudness -14 LUFS (stereo), true peak <= -1 dBFS. No background music and no sound effects by default (the reference has none); if the user asks for music, search_resources (music) and set it 28-32 dB below the voice. If any generated video clip carries its own audio, mute it (set_clip_audio) and rely on the narration track. Leave about 2 s of complete silence where a step ends with an on-screen action (e.g. "send"), and about 0.8 s of silence after the last word. Report every audio item you added.
```

---

## 组 5 · 画面与风格

**5a CawCut Style 文本节点**（不含 `{{Image N}}`）：
```text
Flat 2D motion-graphics look on a warm off-white paper background (#F0EAE5) with a very soft peach radial glow and subtle grain. Elegant high-contrast serif titles in near-black with one italic terracotta (#D46848) accent word; clean bold sans-serif secondary text; realistic but simplified UI cards (macOS terminal window, document card, toggle switch, progress ring) with soft large-radius shadows and 16-20 px rounded corners. Single accent color only. Smooth eased animation, small spring overshoot on card entrances, no hard cuts, no camera movement, no live-action people.
DO NOT: render any captions or subtitles, real brand logos, watermarks, photos of people, or gibberish text. Leave the bottom 30% of the frame empty (captions are added in editing).
```

**5b 视频节点提示词**（每段一个；变量 `{STEP_INDEX}` `{N_STEPS}` `{STEP_TITLE}` `{CARD_DESCRIPTION}` `{SEC}`）：
```text
Style references: {{Image 1}} (layout and palette), {{Image 2}} (background). Animate a vertical 9:16 step page: progress bar at the top with {STEP_INDEX} of {N_STEPS} segments filled in terracotta, small label "STEP {STEP_INDEX}", serif title "{STEP_TITLE}" with its last word in italic terracotta; centered UI card: {CARD_DESCRIPTION}. The card eases in with a slight spring, content appears line by line. Keep the bottom 30% empty. Duration {SEC} s.
```
本包不附带参考图：`{{Image 1}}`（版式和配色）与 `{{Image 2}}`（背景）用自己的干净图（不含字幕、第三方缩略图和账号）。首段、中间段、末段（CTA 段）在 `{CARD_DESCRIPTION}` 写不同内容；末段不加淡出。

**5c 人工制作对照表**
| 项 | 值 |
|---|---|
| 画幅 | 9:16，720×1280 起 |
| 背景 | #F0EAE5 + 淡桃色柔光 |
| 强调色 | #D46848 |
| 正文色 | #1E1A17 |
| 标题栈 | 进度条 y 0.117 / STEP y 0.139 / 标题 y 0.18 / 左边距 0.07 |
| 卡片区 | y 0.25–0.73，宽 0.85 |
| 字幕 | y 0.76，1–3 词，粗体无衬线 |

---

## 已知限制
- CawCut CLI 看不到 TTS/拆分/拼接节点，TTS 参数只能在网页端改；网页端与 CLI 同时改 workflow 会互相覆盖，改完隔 10 s 回读。
- H3 / H3 Max 参考音视频 ≤ 15 s：脚本拆成 ≤ 14 s 段再拼接。
- 视频模型会改写参考音频：以 TTS 为准，在 VN 里静音视频原声。
- VN 改字体会重置字幕 x；一次 `update_text` 会统一所有字幕样式。
- VN 字幕不能给单词加框；没有光斑转场；当前 MCP 资源库不全。
- 参考太多/太杂会让模型复制字幕和第三方界面——每个节点最多 1–3 张干净参考。
