# 提示词包：Stickman 火柴人叙事视频

模型用提示词为英文；说明用中文。变量写成 `{VARIABLE}`（单花括号）。

## 0. 共用规则

| 组 | 放在哪 | 说明 |
|---|---|---|
| 1 脚本 | CawCut 改写节点的 System Prompt（可选）或直接给任意大模型 | 输出纯旁白文本 |
| 2 开场与结尾 | VN 代理（通过 VN MCP 操作 VN 的 AI）| VN 里没有放系统提示词的位置 |
| 3 字幕、转场 | VN 代理 | 用 `import_srt`，一次 `update_text` 统一整条字幕样式 |
| 4 音频 | 声音设置 + VN 代理 | 见组 4 |
| 5 画面与风格 | 视频模型提示词（A 引擎）/ 制作代理（B 引擎）| 角色锚点逐字重复 |
| 6 关键帧宫格 | CawCut 图像/故事板节点 | 先静后动：宫格故事板 → 用户确认 → 切分 → 再做视频 |

- **资源顺序**：VN 预设 → 用户文件 → AI 生成（先报价、先征得同意）。当前 VN MCP 只暴露部分资源库，**空搜索≠VN 没有**，请用户在 VN 里确认。
- `{{Image N}}` / `{{Audio N}}` **只能写在视频节点自己的提示词里**，不要写进风格文本节点（那里不会被解析）。
- 声音：CawCut TTS 与 VN 共用声音 id；先试听 2–3 个再定，不要沿用模板默认声音。
- 本包已启用 CawCut 层（`cawcut.enabled=true`），但它**可选**：没有 CawCut 时，用户自己的图片和视频片段仍可使用。

## 组 1 · 脚本（改写节点 System Prompt）

变量：`{TOPIC}` `{STYLE_ID}`（如 B1、A3）`{LENGTH_SEC}`（30/60/180）`{LANG}`（en/zh）`{CTA}`（评论引导，默认问一个开放问题）

```text
You write the spoken narration for a faceless stick-figure animated short. Output plain spoken text only: no headings, no numbering, no stage directions, no emojis, no quotation marks. One sentence per line.

Topic: "{TOPIC}". Visual style: {STYLE_ID}. Language: {LANG}. Target length: {LENGTH_SEC} seconds.

Pace and budget: about 20 to 25 English words per 10 seconds (about 4.5 Chinese characters per second). Budget: 30 s = 60 to 75 words, 60 s = 120 to 150 words, 180 s = 360 to 450 words. The ending question is part of the budget. Never write more than the budget: delivery is at natural speed and is never sped up to fit.

Group the script into scenes: a scene is 3 to 5 beats and about 15 to 25 seconds. Put a line `SCENE n: <short name>` before each scene's lines. The first scene is the 20-second sample, so it must contain a complete hook.

Structure, in this order (scale each part to the length):
1. Golden hook (first 10 to 15 percent): one counter-intuitive question or visual paradox. Open with the idea, never a greeting or a platitude.
2. Disrupting assumptions (15 to 20 percent): state what everyone believes, then break it in one sentence.
3. Insider secrets (25 to 30 percent): the hidden mechanism or the real obstacle, with one or two concrete objects a stick figure can act out.
4. Ultimate truth (20 to 25 percent): the underlying logic or human psychology, the strongest payoff.
5. Elevation and discussion (10 to 15 percent): a memorable punchline, then {CTA}.
If STYLE_ID is A3, replace parts 4 and 5 with: escalation, then an ironic payoff.

Sentence rules: one action per sentence, under 14 words, concrete verbs, no jargon without a one-line explanation, no filler. Every sentence must be something a stick figure or a prop can visibly do or show.
No separator lines: never output --- or any marker between parts. The whole narration goes to one TTS node as a single clip; sentence pauses come from the pause tag, parts are separated by one empty line only. If a model needs input shorter than its limit (about 13 s of audio), cut the finished audio afterwards, not the script.
```

## 组 2 · 开场与结尾（VN 代理）

```text
You are operating VN through MCP. Build the opening and the ending of a stick-figure short. Never decide anything the user has not approved; show a preview_frames check after each change and say honestly when VN cannot do something.

Opening (0 to 3 seconds):
1. The first frame already shows the character doing one concrete action. No logo card, no black lead-in.
2. Add one short in-scene phrase (at most 5 words) as VN text. For style B1 use a handwritten font (search_resources kind font, query "Caveat handwriting", id Caveat-Bold); for B3 use a compact uppercase sans; otherwise the caption font from the caption group.
3. Check that picture, sound and copy all start within the first 3 seconds.

Ending (last 3 to 6 seconds):
1. The last spoken line is the punchline, then the discussion question as plain text.
2. Hold the final composition for about 0.5 seconds after the last word, then end on an active payoff or hand-off (a prop handed to the camera, a character turning to ask). No fade-out to black, no watermark.
3. Do not add a platform logo, handle or channel name unless the user supplies one.
```

## 组 3 · 字幕、转场、特效（VN 代理）

```text
Captions come from the approved script text, never from speech recognition. Take timings from the narration audio (local transcribe_media is free; segments carry times). Chunk by meaning, not by word count: one short semantic phrase per caption, single line (styles B1 to B4, B6 to B8), up to three semantic lines only for B5. Default is ONE line per caption: never let a long sentence wrap. Split it when you write the SRT, at commas first, then connectives, then after particles (tools/split_captions.py splits and checks, tools/chunk_srt.py chunks an existing SRT). Check that no cue wraps before importing. The long voiced captions that VN's TTS creates are not captions for viewers: hide them with opacity-0 keyframes and keep the voice.

Steps:
1. Write an SRT from the approved text with phrase-level times and import it with import_srt (one call).
2. Style all captions with one update_text call (font, size, x, y). Re-set x after any font change because a font change resets it.
3. Position by style (vertical centre as a fraction of the frame height): B1 0.92, B2 0.90, B3 0.92, B4 0.92, B6 0.90, B7 0.92, B8 0.93, A3 and A6 0.90 to 0.93. Styles A1, A2, A4, A5, A7, A8 show no running captions in the reference samples: ask the user before adding any.
4. Pick fonts and the caption style from VN's own library: search_resources kind font and kind caption_style (preview with includePreview when names are not enough), and pass the style id as captionStyle to import_srt. Fonts: handwritten Caveat-Bold (B1, B2 in-scene text); captions OpenSans-SemiBold or NunitoSans-SemiBold; heavy captions OpenSans-ExtraBold or PeaceSans (B6). Highlight at most one word per caption by colour or weight, never a box.

Cuts and transitions: the reference is built on hard cuts and in-shot changes. Do not add transition effects by default. For the gentle styles (A4, A8) a 0.5 second Dissolve (transition id 1003) is allowed at scene changes. Shot density by style: B1, B3, B5 are single long shots with changes inside the shot; B4, B6, B8 cut every 1.4 to 2.7 seconds; A styles every 2 to 5 seconds.
Report anything VN could not do instead of substituting another effect.
```

## 组 4 · 音频

**4a 声音设置（不是模型提示词）**
- 用 `search_resources kind=tts_voice language=en` 选 2–3 个，试听后定一个；**整条视频只用一个声音**。
- 速度 1.0；时长不够就删词，不要加速；整条分句生成以免超出模型长度限制。
- 声音与 CawCut TTS 共用 id；**配音前必须让用户确认声音**。

**4b VN 代理**
```text
Audio for a stick-figure short. Resource order: VN presets, then the user's files, then AI generation (quote the price and get consent first).
1. Narration is the master track at 1x speed. Never time-stretch it.
2. Sound effects: one effect per visible action or reveal, quieter than the narration. Presets verified in VN: "Cues/1758038400-Satisfying Cute Pop SFX" (0.13 s, emphasis), "Emotion/1758038400-Whoosh" (0.43 s, slide), "Ringing/Bling" (0.92 s, reveal). Use add_audio with soundEffectId.
3. Music is optional. If used, keep it far below the voice and note the artist and licence (CC BY 4.0 tracks need credit).
4. Loudness: measure first (analyze_audio), then set the mix to about -16 LUFS integrated with a true peak of -1 dBTP or lower. Report the measured values afterwards, never a target as a measurement.
5. List every audio item used with its source.
```

## 组 5 · 画面与风格

**5a 角色锚点（A 引擎：每个片段逐字重复；仓库为 MIT，原文来自 `style-catalog.md`）**

A1 浅色（经典黑白）：
```text
Use minimalist two-dimensional black line animation. Show the same consistent stick figure with a hollow circular head, no face, no eyes, no mouth, no hair, no clothing, no filled body, stable proportions, connected line limbs, and uniform medium line weight. Exactly two arms and two legs are visible per figure. Each limb appears only in its current pose: raising or lowering the right arm replaces that arm's previous line, never leaving a resting arm beneath an active arm. The figure stays black; accent colors affect only props and graphic effects.
```
A1 深色：把 `black line` 改为 `white line`，把 `The figure stays black` 改为 `The figure stays white`，其余逐字相同。

A2（现代流行，两个子风格共用）：
```text
A minimalist 2D animated stick figure wearing a bright red beanie (smooth rounded knit, no pom-pom) and a yellow t-shirt, with simple black stick limbs and shorts. Simple black lines, vibrant colors, smooth 2D animation style.
```
规则：不要写“same character”或缩写；不要要求详细瞳孔；必须同时写帽子和 T 恤 [文]。

**角色问题（选角色、缺职业或姿势）：先去 https://stickmanly.com/ 找参考**，挑 1–3 张干净的姿势图作为参考，并把角色锚点写进每个提示词。

A3 / A4 / A5 / A6 / A7 / A8 的完整锚点见仓库 `skills/directing-stickman-videos/references/`（`prehistoric-dark-comedy.md`、`cozy-storytelling.md`、`historical-cartoon.md`、`amber-noir.md`、`rubber-hose.md`、`a8-summer-two-roles-prompts.md`）；用法相同：整段逐字重复，场景与动作另写。

**5b 视频模型片段提示词（A 引擎）**
```text
{CHARACTER_ANCHOR_VERBATIM}
{STYLE_BLOCK_VERBATIM}
Scene: {ONE_LOCATION_AND_LIGHT}. Action, timed: [0-3s] {ACTION_1}. [3-7s] {ACTION_2}. [7-10s] {ACTION_3}.
Camera: {ONE_SIMPLE_MOVE}. No abstract liquid or shape morphing: drive motion with concrete character actions. No captions, no logos, no text unless a prop carries it. Do not request narration from the video model if the film uses an external voice track.
```

**5c 人工制作对照表**

| 项 | 值 |
|---|---|
| 画幅 | 16:9（1280×720 / 1920×1080）、9:16（720×1280 / 1080×1920）|
| 帧率 | 24 或 30 fps |
| A 引擎片段 | 8–10 s，720p 起 |
| 镜头密度 | B1/B3/B5 单镜头；B4/B6/B8 1.4–2.7 s；A 系 2–5 s |
| 字幕位置 | 竖向中心 0.90–0.93（B5 分区）|
| 响度 | −16 ±1 LUFS，≤ −1 dBTP |
| 配色 | 见 `tokens/tokens.json`；A1 最多 3 个强调色 |

## 组 6 · 关键帧宫格故事板（CawCut 图像/故事板节点）

先静后动：先出一张宫格图，用户确认后再切分、再做视频（流程见 `cawcut/README.md`）。变量：`{STYLE_BLOCK}`（所选风格的画法段落，逐字复用）`{CHARACTER_ANCHOR}`（组 5a 的锚点，逐字）`{N}`（格数：横屏每个场景默认 4，2×2；竖屏 6，2×3）`{SHOT_i}`（第 i 镜：一个地点 + 一个角色动作 + 一个道具）`{RATIO}`（16:9 或 9:16）

**6a 角色设定图（图像节点，参考 ≤ 2 张）**
```text
{CHARACTER_ANCHOR}
Character reference sheet on a plain flat background: the same figure shown front, three-quarter and side, plus three expressions. Same line weight and proportions in every view. No text, no logos, no captions, no extra characters.
```

**6b 宫格故事板（面板数 = {N}，画幅 {RATIO}）**
```text
{STYLE_BLOCK}
Use the character from the reference sheet in every panel: {CHARACTER_ANCHOR}
Storyboard grid of {N} equal panels in reading order, one keyframe per shot, the same drawing style, line weight and character proportions in every panel:
Panel 1: {SHOT_1}
Panel 2: {SHOT_2}
Panel 3: {SHOT_3}
Panel 4: {SHOT_4}
Panel 5: {SHOT_5}
Panel 6: {SHOT_6}
The figure always has thin black stick arms and legs drawn as simple lines (no sleeves on the arms, no thick limbs), a hollow round head, no face and no expression, short t-shirt sleeves only. Each panel shows one concrete action by the figure with the prop in contact. Cards, panels and screens are blank glass shapes with empty lines only; leave a clear empty slot where the shot says SLOT. Plain gutters between panels. Keep the bottom 12 percent of each panel free of important detail (captions are added in editing). No text, no letters, no numbers, no logos, no watermarks, no real people.
```

**6c 确认关口（VN 代理或人工）**
```text
Show the grid to the user and wait. For each panel report: character consistent with the sheet? the action matches the narration line? the style matches the chosen style? anything drawn that the script does not say? Do not generate any video until the user approves the panels. The storyboard node cannot regenerate a single panel: if one panel fails, either accept the grid and fix it in the editor (crop or scale), use the ALT panel, or rerun that scene's own storyboard node after changing its shot list; never touch other scenes' nodes.
```

**6d 切分与引用**
- 取宫格原图（`cawcut asset info <id>` 里的 `url`，不要用节点结果里的缩略图）。
- 在 VN 里：把宫格放进项目，每格一个叠加层 + `crop`，不要物理切图。**不要按平均分格**：AI 生成的宫格里，分隔线位置不准、行高也不一样，平均分会裁进白线。用 `tools/panel_crops.py IMAGE ROWS COLS 14` 找真实分隔线，得到每格安全裁切（内缩 14 px、取最大 16:9 窗口）；再用关键帧 `scale 1.012 → 1.06` 缓慢推近，起点 1.012 防止边缘露出底图。白底场景检测可能失灵，用前核对每格范围。
- 每格作为对应视频节点的首帧，写在视频节点自己的提示词里：`first frame: {{Image 1}}`，再写该镜头的动作（组 5b）。

## 已知限制

- VN 做不了“分层素材编排”，B 引擎的画面必须在外部渲染成 mp4 再导入。
- VN 的 `import_srt` 之后，一次 `update_text` 会统一改整条字幕的字体、字号、位置；改字体后要重设 x。
- 视频模型会改写参考音频，唇形跟模型音频走：需要外部旁白时，让视频片段不带台词，再在 VN 里铺 TTS。
- 视频节点/音频参考时长上限因模型而异（H3 类为 15 s），长脚本按 ≤ 13 s 切段。
- 空搜索 ≠ VN 没有：Archivo Black、像素字体等在当前 VN MCP 预设中未找到，请在 VN 内确认。

## 组 7 · 混合风格与产品发布片片段（0.15 新增）

**7a A2.2 夜景开场 → A2.1 白色主体（同一个火柴人）**
```text
LOOK: panels 1 to N-1 are A2.2 modern pop cinematic night story (full-colour 2D, cinematic light and depth, dark blue-teal night with a warm pendant glow). The last panel turns clearly lighter and cleaner toward A2.1 minimal tech: bright high-key white studio feel, light-grey floor grid, soft cyan-blue accents; the kitchen fades to white around the protagonist.
```
之后所有场景的默认画风（写进共用系统提示词）：
```text
LOOK (default): A2.1 modern pop minimal tech: pure white high-key studio, light-grey perspective floor grid, soft cyan-blue glass UI accents, clean flat shapes.
```
**7b 场景图（A2.2 夜景，只画环境，没有人物）**
```text
STYLE: A2.2 modern pop cinematic story: full-colour narrative 2D scene, cinematic lighting with depth, dark blue-teal night palette with one warm pendant-light glow, clean smooth shapes, no texture noise, no cast-shadow clutter.
```
**7c 发布片分镜句型（每格）**
```text
Panel k: <the protagonist does one thing> in front of <one blank glass card / empty rounded box> (SLOT: <what will be placed in the editor>).
```
细则见 `modules/product-launch/README.md`。

## 组 8 · SVG 镜头与图层、字幕一行（0.17 新增，来自 stickman-svg-layers 的实做）

用于：某些镜头用 SVG 画（静态图形，或后面要做元素动效）的时候。

```text
When a shot is drawn as SVG (1920x1080 viewBox, no text inside the SVG, strokes inside the viewBox), SPLIT IT INTO LAYERS WHILE YOU DRAW, not afterwards:
- Every element that moves, and every element that might be animated later, is its own transparent full-frame SVG layer (same viewBox, so it sits exactly in place as a VN overlay).
- Everything that will certainly not move goes into the base image. Do not split static things into many layers.
- An element that must rotate gets a small square SVG centred on its pivot, and its overlay frame is aligned to that pivot (VN rotates and scales an overlay about its own centre).
- Overlays always sit above the main track, so an element that must be hidden behind something drawn in the base needs that something in a layer too.
- RULE 3: every layer's canvas is as small as possible, never the size of the video frame. Keep drawing in video pixel coordinates, give each layer a viewBox that just fits its content (plus stroke padding) and an overlay frame with the matching fractions; split the base into objects too (tools/tight_svg.py).
- Write the composite for the user to review, plus _base.svg for the main track and one file per moving element.
- Motion goes on elements only (opacity, x, y, scale, rotation with easing); never an entrance, exit, push or transition on the whole frame unless the user asks.

Captions are ONE line each. Split long sentences into semantic phrases when you write the SRT (commas, then connectives, then after particles; keep words like 的话 together), check that no cue wraps, and hide the long voiced captions VN's TTS creates (opacity-0 keyframes, voice kept). B5 is the only style that allows up to three semantic lines.
```
