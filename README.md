<h1 align="center" style="text-align:center">VN-Design</h1>

<h3 align="center" style="text-align:center">Your agent builds the video. You finish it in VN.</h3>

<p align="center" style="text-align:center">
  AI-made video that stays editable in VN: not just an mp4, but a project where every clip, caption, animated SVG and
  transition sits on the timeline, ready to change on your computer or your phone.
</p>

<!-- TODO(DESIGN-01): replace with the three-part hero (agent chat -> VN MCP -> VN timeline with every layer labelled), light and dark versions. Keep the current picture until then. -->
<p align="center">
  <img src="docs/assets/readme-hero.webp" alt="VN-Design as a conveyor belt: pictures and clips go into a machine labelled VN Design, vertical videos come out, and a robot arm packs them into boxes for TikTok, Instagram and YouTube." width="100%">
</p>

<p align="center" style="text-align:center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#three-ways-to-make-a-video">Three ways to make a video</a> ·
  <a href="#why-vn-design">Why</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#supported-agents">Agents</a> ·
  <a href="#setup-in-detail">Setup</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<!-- TODO(DESIGN-03, DEV-04): community badges (Discord / Feishu / X) once the links exist. -->
<p align="center">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=flat"></a>
  <img alt="status" src="https://img.shields.io/badge/status-pre--alpha-orange.svg?style=flat">
  <img alt="agents" src="https://img.shields.io/badge/agents-any%20MCP%20agent-green.svg?style=flat">
</p>

---

## What is VN-Design

VN-Design is an open-source skill that lets an AI agent make video in **VN**, the photo and video editor by VlogNow (macOS, Windows, Android and iOS). Give it an idea, a topic or a script: the
agent decides a look and builds the project step by step through [VN MCP](https://vlognow.me/mcp) from VN's own
items: colour clips, texts, shapes, captions, animations, keyframes, transitions, effects and voice, with an animated SVG
only for what VN cannot make itself (a figure that moves, a particle cloud, a chart that grows). Clips, overlays, texts,
animations and audio land on the timeline of VN, not in a flat file, so every part stays yours to move, restyle or
delete. You see the plan before anything starts, stop at each checkpoint and change anything in VN while the agent works.

That way of working is open and extensible. VN-Design is Apache-2.0 and gives you an agent skill, rules for what to build with
VN's own items and what as an SVG, bundled open-source skills, style packs to keep a look and share it, and a small command-line tool
(`vn-design`, alias `vnd`) with local helpers that check packs, plan a production, generate the sequence of VN MCP calls
and measure a reference video.
VN itself is a closed-source product and is not part of this repository.

## An mp4, or a VN project

Most AI video tools hand you a finished file. VN-Design gives you the file **and** the project behind it.

| | A typical AI video tool | VN-Design |
|---|---|---|
| What you get | an mp4, or code that renders one | an mp4 **plus** a VN project you can open and edit |
| Change one caption | regenerate or re-render | change it in VN |
| Keep editing on your phone | usually not possible | open the same project in VN for Android and iOS |
| You edited by hand, the agent goes on | your edits are often lost on the next run | the agent reads what you changed and works around it |

<!-- TODO(DESIGN-04): "one output, two results" infographic (an mp4 file icon vs mp4 + VN timeline), light and dark. -->
<!-- TODO(DESIGN-05): the same project open on VN desktop and VN mobile (needs real screenshots from product). -->

## Quick start

Three steps, about half a minute once VN is installed. You end up with a VN project and, when you export, an mp4.

### 1. Get VN and turn on its MCP server

Install [VN](https://vlognow.me/download/), open **Auto Edit**, then **Config**, and turn on **MCP Server**. Keep VN open
while the agent works. Details and a screenshot walk-through: [Get VN](#get-vn-and-turn-on-its-mcp-server).

### 2. Install VN-Design

Pick one.

**Let your agent do it.** Paste this into your agent:

```text
Read https://github.com/cawcut/vn-design (README.md), install VN-Design for this agent.
```

**Or run one command** yourself:

```sh
npx skills add cawcut/vn-design -g
```

The sample style packs come from a clone of the repository, see [Install VN-Design](#install-vn-design).

### 3. Ask for a video

Say what you want in plain words. Copy the line that fits and change the topic or the path.

**From an idea**

```text
Make a 30 second explainer about how tides form, 16:9, a clean white studio look, English voice.
```

**In a style pack's look, from your photo**

```text
Make a video in the style of city-grid-beat from this photo: /path/to/photo.jpg
```

**Remake a reference video one to one**

```text
Remake this video in VN one to one: /path/to/reference.mp4
```

**Vertical clips from a long video**

```text
Cut vertical clips from this talk, with captions: /path/to/talk.mp4
```

**An explainer from your script and recording**

```text
Turn this script and my recording into an explainer video: /path/to/script.md /path/to/recording.m4a
```

<!-- TODO(DESIGN-07): three annotated screenshots of turning on the MCP server in VN (Auto Edit, Config, copy the configuration). Put them in a <details> so they do not take the first screen. -->

## Three ways to make a video

### From an idea

Tell the agent what the video should say, how long it is and which shape it has (16:9, 9:16, 1:1), and, if you like, a
voice and music. For example: *"Make a 60 second explainer about how tides form, 16:9, English voice, English captions."* The agent writes down the look (palette, type, caption style, what
moves), shows it to you, lists the elements of each scene and builds the project in VN: a card for each scene, its
words as VN texts, its shapes and motion as VN items and keyframes, a drawn SVG only for a figure or a diagram VN cannot
make, VN's captions and, if you chose VN's voice, the voice. It asks before it spends credits and it stops after the
rough cut, after styling and before export. The skill is [`skills/vn-design`](skills/vn-design); the file the agent reads
for this is [`references/create.md`](skills/vn-design/references/create.md).

<!-- TODO(DESIGN-08, DESIGN-09, COPY-05): add two sample videos here (one 16:9, one 9:16, each with a cover image), the time and credits each took, and a screenshot of each project's timeline in VN. -->

### From a reference video

Have a video you may use, your own or one you have the right to remake, and want the same video in VN as an editable
project? The agent measures it before it draws anything: a transition lasts 3 to 6 frames and a frame every half second
misses it. `vn-design analyze video` reads the whole file once and writes `analysis.md`, a short list (about 1k tokens)
the agent reads first. Then it lists each element of the reference and builds it from VN's own items (colour clips, texts,
shapes, animations, keyframes, transitions), draws an SVG only for what VN cannot make, and checks the result with
`compare video`. A remake you built this way can become a style pack with `vn-design pack from-project`. The file the agent reads is
[`references/recreate.md`](skills/vn-design/references/recreate.md). It needs ffmpeg.

| It reads | You get |
|---|---|
| Cuts and transitions | the time, kind, direction and length of each; for a fade, dissolve, wipe, slide, flash, zoom, spin, whip, glitch or blur the `set_transition` preset of VN to use |
| A change no preset covers | first the nearest preset or a colour block or shape moved by keyframes; a wipe measured as a band, a jagged edge, block steps or a slanted edge also comes as a cover SVG, for when the shape of the edge matters; for a mask VN has, up to three candidate presets taken from VN's own descriptions, to check with `preview_frames`; `ai:custom` (credits) only when none fits |
| Bars and frozen blocks | the bars to crop and the logos or lower thirds that never move, to add once for the whole video |
| Motion in a stretch | the camera path as scale and position keyframes, the start of each item in a staggered row, brightness fades and flickers from a frame-by-frame curve |
| One caption or sticker | its first and last second, how it enters and leaves, its colours and the height of its letters (no OCR) |
| Sound and rhythm | the tempo, whether the cuts land on the beat, the loudest sudden sounds as candidates for a sound effect, freeze frames and the real frame rate |
| Colour grade | saturation, contrast, the black and white points and the warm or cool tint, for the reference and for your VN export |
| How close the remake is | one score, the timing offset, the frames that differ most and what to change in each ("drawn too far left by 8%"), the frames that drop out |
| Your own clip against a reference shot | `compare video --retime`: speed-curve points to copy into `set_clip_speed` and `freeze_frame` |

What it measures stays in a work folder, never in a style pack: see [the FAQ](#faq).

### From a style pack

The sample packs live in [`packs/`](packs), one folder for each kind of pack. A pack saves a look, with the files, the
recipe and the honest list of what VN can and cannot reproduce, so the next video is made the same way and others can use
it. There are 21 sample packs; ten of them are shown here with a preview, and the full list is below.

<!-- TODO(DESIGN-10): one 16:9 preview per pack, same size and tone (swiss-grid-stat-cards, panel-talk-clips, science-explainer and stickman-director-styles are missing). -->

| Preview | Sample pack | Good for | You get |
|---|---|---|---|
| <img src="docs/assets/sample-showreel-hud-promo.webp" alt="The first 5 seconds of a vertical showreel promo: a black HUD screen with a typed terminal line and an orange dot, then an orange scene with the words MEASURE and BUILD in heavy type, then a cream scene with simple shapes and an italic serif word" width="162" height="288"> | [`showreel-hud-promo`](packs/video-style/showreel-hud-promo) | a vertical promo | a 15 s vertical promo of nine flat ink, orange and cream scenes cut on a 120 BPM beat |
| <img src="docs/assets/sample-pendulum-spotlight-steps.webp" alt="A vertical explainer: an orange ball swings like a pendulum and a spotlight reveals the words CLAUDE CLONES THE viral hit, then a rounded timeline lists the steps of how it works with small switch and terminal widgets" width="162" height="288"> | [`pendulum-spotlight-steps`](packs/video-style/pendulum-spotlight-steps) | a vertical explainer | a pendulum ball and a spotlight reveal the hooks, then a timeline walks through the steps |
| <img src="docs/assets/sample-bust-face-expressions.webp" alt="A flat bust-shot character in a red sweater on a dark navy background: her head tilts and her face changes between a smile, a wink, heart eyes and surprise while headwear pops up on her head, one piece after another" width="288" height="162"> | [`bust-face-expressions`](packs/video-style/bust-face-expressions) | a character | a flat bust that tilts its head and changes face as each piece of headwear pops in |
| <img src="docs/assets/sample-body-pose-actions.webp" alt="A flat full-body runner on a dark navy parkour course: an opening shot of the course, a speed vault over a box, a jump-up climb onto a tall block, a leap across a gap, a drop from a deck and a forward roll, cut in six shots" width="288" height="162"> | [`body-pose-actions`](packs/video-style/body-pose-actions) | a body-pose reference | a flat full-body figure from joint-angle tables that runs, vaults, climbs, leaps, drops and rolls through a parkour course, here in six shots |
| <img src="docs/assets/sample-splitscreen-relay-montage.webp" alt="A 16:9 montage on a black background: slanted coloured strips, then bands, columns and a grid of cells fill the frame one after another and cut to black, ending on a full-screen colour field" width="288" height="162"> | [`splitscreen-relay-montage`](packs/video-style/splitscreen-relay-montage) | a beat montage | a 16:9 split-screen montage on black, cut to the beat of your own music |
| <img src="docs/assets/sample-beat-photo-stack.webp" alt="A dark 16:9 frame with white words in the four corners and a bracket on each side; a tilted photo lands in the centre every 0.2 seconds, each at a different angle, so a pile of photos grows, while soft streaks sweep sideways behind it" width="288" height="162"> | [`beat-photo-stack`](packs/video-style/beat-photo-stack) | a beat edit | a pile of cards that land every 0.2 s between four corner words, built from VN's own colour blocks |
| <img src="docs/assets/sample-through-the-year-recap.webp" alt="A 16:9 year-in-review mini-vlog built only from VN colour blocks: a year knockout rolls up to 2026 and zooms through the digits, a serif title card says And with that the 2026 season comes to an end, then a different colour block cuts in every 0.3 seconds under four white corner labels" width="288" height="162"> | [`through-the-year-recap`](packs/video-style/through-the-year-recap) | a year in review | a year knockout that zooms through the digits, a word-by-word title card and fast cuts, here made from VN's own colour blocks only |
| <img src="docs/assets/sample-signal-card-promo-anim.webp" alt="A dark card with a big number, a row of names and an orange card with a large title" width="288" height="162"> | [`signal-card-promo`](packs/courseware/signal-card-promo) | cards and titles | a dark stage, a row of names with the lit one, an orange card with a very large title |
| <img src="docs/assets/sample-split-panel-quotes-anim.webp" alt="A white panel above a blue one with a large quote across the seam" width="288" height="162"> | [`split-panel-quotes`](packs/courseware/split-panel-quotes) | quotes | a white and a blue panel with a quote across the seam |
| <img src="docs/assets/sample-film-chapter-cards-anim.webp" alt="A wide film title card on a warm light-leak backdrop with a cream serif title" width="288" height="162"> | [`film-chapter-cards`](packs/courseware/film-chapter-cards) | chapter titles | a 2.35:1 title card on a grainy light-leak backdrop |

<sub>Looping previews cut from videos made with the sample packs, exported from VN.</sub>

<details>
<summary><b>All 21 sample packs</b>, by what you want to make (click to expand)</summary>

#### Talking-head videos

| Sample pack | You give it | You get |
|---|---|---|
| [`swiss-grid-stat-cards`](packs/video-style/swiss-grid-stat-cards) | a wide video of someone speaking, a title, captions, when each number is said | a light grid page, the speaker in a rounded frame with a shadow that moves to the free side at each stat card, an off-white intro, navy captions |
| [`swiss-stat-callouts`](packs/video-style/swiss-stat-callouts) | an upright video of someone speaking, captions, when each number is said | the speaker full screen with callouts that slide in, black-on-white captions, curtain wipes |

#### Cards and titles

| Sample pack | You give it | You get |
|---|---|---|
| [`signal-card-promo`](packs/courseware/signal-card-promo) | a name and a headline for each of 3 to 6 cards, optionally music | a dark stage, a section number, a row of names with the lit one, an orange card with a very large title |
| [`split-panel-quotes`](packs/courseware/split-panel-quotes) | a name and a one-sentence quote for each of 3 to 6 cards, optionally music | white above and blue below, a large quote across the seam: black on the white, white on the blue |
| [`glitch-title-cards`](packs/courseware/glitch-title-cards) | a title and a line for each of 3 to 6 cards, optionally music | a near black screen with a faint grid and scanlines, a large title in a pale, a cyan and a magenta copy, small status texts around it, and three glitch bursts in each card |
| [`typed-cursor-cards`](packs/courseware/typed-cursor-cards) | a small line and a sentence for each of 3 to 6 cards, optionally music | a near black screen with soft light rays, a large white text typed out letter by letter with a block cursor, a small line under it |
| [`film-chapter-cards`](packs/courseware/film-chapter-cards) | a few titles, each with one short line, optionally music | wide 2.35:1 cards on a grainy light-leak backdrop with scratches, typewriter captions and a cream serif title |
| [`city-grid-beat`](packs/video-style/city-grid-beat) | a photo, a title, optionally music | one photo cut into a 3x3 grid whose cells appear on the beat |
| [`bust-face-expressions`](packs/video-style/bust-face-expressions) | a project name (the 15 s timeline is part of the pack) | a flat bust on a plain dark-blue background that tilts its head and changes expression as each of ten pieces of headwear pops in |
| [`body-pose-actions`](packs/video-style/body-pose-actions) | an optional timeline of actions | a full-body figure drawn from joint-angle tables in three styles (flat, skeleton, outline): 35 actions (walk, run, runway catwalk, sit, parkour moves, a cup in the hand) with camera moves, for pose references; script-driven, its own Python engine |

#### Promos and showreels

| Sample pack | You give it | You get |
|---|---|---|
| [`showreel-hud-promo`](packs/video-style/showreel-hud-promo) | a brand name, four payoff words, four verbs, dashboard numbers, a 120 BPM music track | a 15 s 9:16 promo of nine flat ink, orange and cream scenes cut on the beat, with a fixed HUD frame (corner brackets, timecode, progress bar); no credits; Windows not verified |
| [`beat-photo-stack`](packs/video-style/beat-photo-stack) | at least 12 different photos, a background clip with sideways camera motion, optionally a music track | a 16:9 short of about 9.5 s: one fast-sweeping background, a rotated photo landing in the centre every 0.2 s (or on every half beat of your music) and the pile growing, four corner words with a bracket on each side; needs Node.js for its slot-table script; checked in VN for Windows only |
| [`splitscreen-relay-montage`](packs/video-style/splitscreen-relay-montage) | about 20 images, 0 to 6 short videos, one music track with a clear pulse | a 13 s 16:9 beat-synced montage on black: slanted strips, bands, columns, a six-cell grid, photo flash and a film-strip marquee; the slanted strips need VN Pro (columns instead without it); one beat upload to VN, no credits |
| [`through-the-year-recap`](packs/video-style/through-the-year-recap) | one calm opening clip, 59 short clips or photos (VN colour blocks work too), a final calm clip, one licensed music track, a year and the title words | a 36 s 16:9 year-in-review mini-vlog: a black year knockout that rolls and zooms through the digits into the picture, a word-by-word serif title card, fast cuts under four corner labels, a fade to black; no credits; a rolled-year matte for 2026 is included, other years need Windows PowerShell scripts; checked in VN for Windows and, with colour blocks and photos, on macOS; beat lock depends on the track |

#### Charts and data

| Sample pack | You give it | You get |
|---|---|---|
| [`DataChart-Motion-Kit`](packs/video-style/DataChart-Motion-Kit) | the aspect (16:9 or 9:16), a theme (colours), a topic wording and the data | dark-background, neon-accent data-chart motion graphics (number roll, progress bars, comparison bars, timelines, donut, rose donut, highlight card, flow fan-out) as an editable VN project; no credits; it places SVG items (Windows 0.7.0.298, macOS 1.9.0) |

#### Clips and explainers

| Sample pack | You give it | You get |
|---|---|---|
| [`panel-talk-clips`](packs/clip-slicing/panel-talk-clips) | a long talking video and its transcript | 20 to 60 s vertical clips that start and end on a sentence, cropped around the speaker, with captions and a title: one VN project for each clip, or one for all |
| [`talk-highlight-clipper`](packs/clip-slicing/talk-highlight-clipper) | a long local interview, podcast or live-stream video you have the right to use | vertical clips cut chapter by chapter and scored, with one-line captions (optionally bilingual), an optional title for each clip and a QA list; transcription is local by default, cloud transcription is optional and spends credits; needs Python 3; no recipe, so `plan` and `build` do not apply |
| [`science-explainer`](packs/courseware/science-explainer) | a script of `# Title` pages and your recording (or VN's voice) | one page for each step on the main track, timed by the narration, with a title, captions and a dissolve between pages |
| [`stickman-director-styles`](packs/courseware/stickman-director-styles) | your own animated SVG scenes (one for each page), optionally a caption file and music | eight styles in one pack (`--variant`): minimal, colorful, classic-light, classic-dark, whiteboard (the pen draws the strokes), pixel (a crisp 8-bit grid), modern-studio (a white studio with glowing glass) and retro-tv (a grain and a vignette); each scene SVG is the stick-figure animation layer (per-frame character motion, `data-vn-reason` `group`), an exception kept for that complex motion, over a VN card of the style |
| [`Linework-Explainer-Kit`](packs/video-style/Linework-Explainer-Kit) | a narration script (one idea per sentence, English) and a VN voice | an explainer in a hand-drawn stick-figure look as an editable VN project: figures with 37 faces, 51 arm poses, 88 acting presets and 35 actions, hand-drawn charts and marks, every beat anchored to a spoken word; the voice spends credits (quoted first); it places SVG items (Windows 0.7.0.298, macOS 1.9.0) |
| [`pendulum-spotlight-steps`](packs/video-style/pendulum-spotlight-steps) | five hook lines, a two-line claim, four steps, your logo and a call to action | a 27 s 9:16 explainer with no footage: an orange pendulum ball uncovers the hooks, a spotlight reveals the claim, a rounded timeline walks through the steps; no credits; Windows not verified |
| [`stickman-svg-layers`](packs/video-style/stickman-svg-layers) | a storyboard (a JSON file) | layered SVG scenes drawn by the pack's Python engine, captions, sound effects and VN's voice (spends credits); its documents are in Chinese; no recipe, so `plan` and `build` do not apply |

A pack may
be written in any language. A pack of your own comes from a
reference video or from a video you made from an idea (see [the skill table](#use-it-from-your-agent)).

</details>

## Why VN-Design

- **The result is a VN project, not just an mp4.** Every clip, text, shape, caption and animation is an item on the
  timeline that you can retype, move, retime, recolour or delete. Nothing is rendered outside VN and nothing is burned in.
  Open it in VN for Android and iOS too. VN's own items come first: words are VN texts, colours are clips, shapes come from
  VN's library, motion is VN animations and keyframes. Only what VN cannot make (a figure that moves, a particle cloud, a
  chart that grows) is an animated SVG, with its reason written on it; `vn-design svg audit` checks that. What VN does not
  draw at all (shaders, 3D, HTML inside an SVG) the agent tells you instead of faking.
- **It measures before it draws.** A reference video is read frame by frame (cuts, transitions, camera, tone, sound), and a
  remake is scored against it with advice on what to change, so the agent fixes numbers and does not guess from stills.
- **You stay in control, and your edits survive.** The plan lists the calls, the checkpoints, what spends credits and what
  uploads your media before anything starts, and you stop and look at each checkpoint in VN. After you touch the project in
  VN, the agent reads what changed and works around it instead of rebuilding.
- **Open, local and agent-agnostic.** We do not ship an agent. Claude Code, Codex, Cursor or any other agent that supports
  MCP, can read a skills folder and run a command is the design engine; VN is the editor. Packs, sequences and exports are
  plain files with a spec, every sample pack passes `pack check --public`, and each effect is marked supported,
  approximate or impossible, with how VN makes it. A style pack never pretends a deviation away.

<!-- TODO(DESIGN-06): 6-10 s animation: the user turns a caption red in VN, the agent reports it read the change and carries on without undoing it. -->

## How it works

1. **Say what you want.** An idea, a topic or a script, or a style pack and your own media. For an idea the agent writes
   down the look it will use (palette, type, captions, motion) and you change it; for a pack it reads the pack's short
   brief, not the whole style card.
2. **Plan.** With a pack, `vn-design plan` prints the calls, the stops, what costs credits and what uploads your media.
   From an idea the agent writes the same plan itself. Nothing starts until you agree.
3. **Build, stage by stage.** The agent builds each scene from VN's own items (and an SVG only where VN cannot) and makes
   each VN call, recording the ids it gets back. With a pack, `vn-design build` turns its recipe into the calls of one stage.
4. **Look and adjust.** At each checkpoint the agent shows preview frames; you open the project in VN, change what you
   like, and say go on.
5. **Export** from VN, and check the file with `verify-export`.
6. **Keep the look, if you want to.** Only when you ask, the agent saves what it made as a style pack.

## Supported agents

**VN-Design works with any agent that supports MCP, can read a skills folder and run a command.** Each of them needs
[VN MCP turned on and connected](#get-vn-and-turn-on-its-mcp-server).

<!-- TODO(DESIGN-13): replace with a logo wall (needs brand logo permissions), light and dark. -->
![The agents VN-Design supports, and any other agent that supports MCP, can read a skills folder and run a command](docs/assets/agents.webp)

<details>
<summary><b>The agents we list</b> (click to expand)</summary>

| Agent | Status |
|---|:---:|
| [Claude Code](https://docs.anthropic.com/en/docs/claude-code) | ✅ Supported |
| [Claude Desktop](https://claude.ai/download) | ✅ Supported |
| [Codex CLI](https://github.com/openai/codex) | ✅ Supported |
| [DeepSeek Reasonix](https://github.com/esengine/DeepSeek-Reasonix) | ✅ Supported |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | ✅ Supported |
| [Raven](https://github.com/EverMind-AI/Raven) | ✅ Supported |
| [Cursor](https://www.cursor.com/cli) | ✅ Supported |
| [VS Code + GitHub Copilot](https://github.com/features/copilot) | ✅ Supported |
| [GitHub Copilot CLI](https://github.com/features/copilot/cli) | ✅ Supported |
| [OpenCode](https://opencode.ai/) | ✅ Supported |
| [OpenClaw](https://github.com/openclaw/openclaw) | ✅ Supported |
| [Antigravity](https://antigravity.google) | ✅ Supported |
| [Cline](https://github.com/cline/cline) | ✅ Supported |
| [Trae](https://www.trae.ai/) | ✅ Supported |
| [Kimi CLI](https://github.com/MoonshotAI/kimi-cli) | ✅ Supported |
| [Kiro](https://kiro.dev) | ✅ Supported |
| [Pi Agent](https://github.com/badlogic/pi-mono) | ✅ Supported |
| [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe) | ✅ Supported |
| [Hermes Agent](https://github.com/nousresearch/hermes-agent) | ✅ Supported |
| Any other agent that supports MCP, can read a skills folder and run a command | ✅ Supported |

</details>

## Setup in detail

### Get VN and turn on its MCP server

VN-Design builds projects in **VN**, a photo and video editor by VlogNow, through **VN MCP**:
a local MCP server inside VN that lets Claude Code, Codex or another MCP-compatible agent read
and edit VN projects and use VN's media tools. VN-Design needs both.

| Platform | Download |
|---|---|
| macOS | [VN for Mac](https://vlognow.me/download/) |
| Windows | [VN for PC](https://vlognow.me/download/) |

Your projects are not stuck on the desktop: open them in VN's mobile apps for Android and iOS, from the same
[download page](https://vlognow.me/download/), to try them and keep editing.

1. Install VN and open it.
2. Open **Auto Edit**, then **Config**, and turn on **MCP Server**. Keep VN open while the agent works.
3. Copy the configuration VN shows into your agent. Claude Code and Codex have ready-made ones; any other MCP-compatible agent can be added by hand with the same details.

More about the server: [vlognow.me/mcp](https://vlognow.me/mcp). Some VN resources need VN Pro and
the tools that spend credits need a signed-in VN account; a pack declares both in its manifest,
and the plan lists them before anything starts.

### Install VN-Design

- Node.js 22 or later
- [VN](#get-vn-and-turn-on-its-mcp-server) with its MCP server turned on (Windows or macOS)
- Optional: Python 3, for the packs that ship their own programs (`stickman-svg-layers`, `talk-highlight-clipper`; a few of their helper scripts can use Pillow or jieba); VN-Design itself never runs them
- Optional: ffmpeg, for the `analyze` pixel, motion and contact sheet commands and `compare`

To install only the skill, with no clone and no npm account, use the [skills CLI](https://github.com/vercel-labs/skills):

```sh
npx skills add cawcut/vn-design -g
```

`-g` installs for you in every project; leave it out to install into the current project only. Without `-a` the CLI
installs for the agents it detects (or asks, on a terminal); name one or more with `-a claude-code`,
`-a claude-code codex`, or `-a '*'` for all (`npx skills add --help` shows the options). It copies the skill, including
its command line (a small entry file with a `groups/` and a `chunks/` folder next to it), into each agent's skills folder. The sample style packs are not part of the skill: clone
the repository and run `setup` (below) to get them.

To install from a clone, or to work on VN-Design:

```sh
git clone https://github.com/cawcut/vn-design.git
cd vn-design
npm ci
npm run bundle                                       # writes skills/vn-design/scripts/ (vn-design.mjs, groups/, chunks/)
node skills/vn-design/scripts/vn-design.mjs setup --agent claude-code    # or cursor, codex, ... or all; also the sample packs
```

In this README, `vn-design` means `node <this skill folder>/scripts/vn-design.mjs` (copy the whole `scripts/` folder, not only that file).

`setup` copies the skill into the skills folder of your agent and each sample pack into your style packs folder
(`doctor` shows where it is). Name the agent with `--agent`, one or several (`--agent claude-code,cursor`) or `all`;
`setup --list` prints the id and the folder of every agent. Without `--agent` it
installs for Claude Code. Agents that read the same folder share one copy, and Claude Desktop, which takes a skill as an
uploaded zip, gets a `vn-design.zip` to upload (Customize, Skills). Other flags: `--target <skills folder>` for an agent
that is not in the list, `--packs a,b` for some packs only (or `none`), `--dry-run` to see what it would do, `--force`
to replace what is already there.

Then [turn on the MCP server in VN](#get-vn-and-turn-on-its-mcp-server) and [ask the agent for a video](#quick-start).

### Use it from your agent

One skill covers seven things; its `SKILL.md` sends the agent to the file for what you asked:

| You ask for | The agent reads |
|---|---|
| a new video from an idea, a topic or a script | `references/create.md` and `references/vn-native.md` |
| a new video from a style pack and your media | `references/produce.md` |
| short clips cut from a long video | `references/slice.md` |
| an explainer video from a script and a narration | `references/explain.md` |
| the same video as a reference video, made in VN one to one | `references/recreate.md` and `references/vn-native.md` |
| a change to a project that exists | `references/refine.md` |
| a new style pack, from a reference video or from a video you made | `references/make-pack.md`, `references/craft.md` and `references/vn-native.md` |

The skill is a folder of Markdown files and one bundled script, so it works with any agent
that can read a skills folder and run a command. It has been used with Claude Code.

## Commands

<details>
<summary><b>All commands</b> (click to expand)</summary>

The table shows the main flags only.

| Command | What it does |
|---|---|
| `doctor [--path produce\|make]` | checks Node, folders, skills, whether `vnd` is on PATH and (for pack making) ffmpeg |
| `setup [--agent <ids>\|all] [--target <skills folder>] [--packs <names>\|all\|none] [--force] [--dry-run] [--list]` | installs the skill for your agents (one copy where agents share a folder, a zip for Claude Desktop) and the sample packs into your style packs folder; `--list` shows each agent's folder |
| `pack init <name>` | creates an empty style pack |
| `pack check <pack> [--public]` | checks a pack against the spec; `--public` also checks it is safe to share |
| `pack brief <pack> [--variant <id>]` | short, stable summary of a pack for the agent |
| `pack merge <pack> <entries.json>` | adds or updates asset entries |
| `pack from-project <dump.json> [--tokens <tokens.json>] [--merge-static] [--out <file>]` | drafts a pack recipe from a VN project you built and checked: its colour clips, texts, stickers, overlays, keyframes, animations, transitions and music become blocks, its words one input per scene with a length limit for each word, its colours roles in `tokens` that a theme can change, its SVG overlays reusable files; what has no block yet is listed |
| `plan <pack> --inputs <file> [--facts <file>] [--variant <id>] [--theme <id>] [--mode single-project [--clips n]]` | steps, checkpoints, credits and uploads before anything starts; `--facts` gives facts you already have (a `timeline`, `callouts`, `pages`) so the counts follow them; `--mode single-project` plans one project that holds every clip |
| `build <pack> --stage <stage> --inputs <file> [--facts <file>] [--variant <id>] [--theme <id>] [--mode per-clip\|single-project]` | the VN calls of one stage; `--theme` builds in one of the pack's colour themes (`tokens/themes/<id>.json`) |
| `session classify` / `session overlap` | what to do after a VN error; which steps to skip after the user's edits |
| `verify-export --spec <file> --pack <pack> [--variant <id>]` | technical checks of the exported video |
| `metrics add <record>` / `metrics summary` | records and sums up production runs |
| `captions group --srt <file> [--max-words n] --out <file>` | joins the cues of a word-by-word caption file into groups of at most n words (3 by default), for a pack's captions |
| `analyze transcript <srt>` | word rate and sentences of a transcript |
| `analyze colors <image>` | colors at points and regions (needs ffmpeg) |
| `analyze video <file> --out <folder>` | every cut and transition of a video, with times, kind, direction and what VN can do about it, plus bars and frozen blocks, sound and tempo, camera path and changes of tone; `analysis.md` is a short file to read first (needs ffmpeg) |
| `analyze range <file> --start <s> --end <s> --out <folder>` | pictures of the frames that change in one stretch of a video, or numbers instead: where a colour is in each frame (`--follow`), its outline (`--trace`), brightness (`--curve`), colour grade (`--grade`), how a caption or sticker enters and leaves (`--cue`, with `--crop`) (needs ffmpeg) |
| `compare video --reference <video> --output <video> [--retime]` | how close a recreation is to its reference, frame by frame: a score, the timing offset, the frames that differ most with what to change in each, dropped frames and the colour grade; `--retime` gives the speed curve that matches your own clip to the reference shot (needs ffmpeg) |
| `svg audit <file or folder>` | checks SVG elements against the VN-first rule: a reason on the root (`data-vn-reason`), no words unless they change every frame, no background that fills the canvas |
| `project audit <dump.json>` | how editable a built VN project is: scenes made only of SVG, SVG files without a reason, the most overlay layers on screen at once, groups of still colour blocks that could be one SVG |
| `recolor <dump.json> --project <id> (--map <file> \| --pack <pack> --theme <id>)` | the VN calls that give a built project new colours, item by item, each with the tool VN takes for it (texts, colour blocks, SVG overlays and stickers; around keyframes where VN needs that) |
| `analyze timing --narration <file> --silences <file> [--chunks <file>] [--out <file>]` | when each sentence of a voice-over starts and ends, from its silences and VN's voice chunks |
| `explain sentences` / `explain pages` / `explain captions` | for an explainer video: the sentences of a script, the time of each page from the timing of the narration, the captions |
| `slice candidates` / `slice check` / `slice captions` | for a long video and its transcript: whole-sentence clip candidates, a check of the chosen clips, the captions of a clip |
| `analyze draft <pack> --measurements <file>` | writes token, open-question and source drafts from measurements |
| `analyze sheet <frames>` / `analyze board <pack>` | contact sheet of frames; the style board of a pack (needs ffmpeg) |
| `compare --reference ... --output ...` | brightness, detail, accent and region checks between frames (needs ffmpeg) |
| `guard` | repository checks (maintainers and CI) |
| `dev eval-report` / `dev snapshot-tools` | maintainers only: numbers of a comparison run from a Claude Code session; VN's tool list from a running server |
| `dev sequences <pack> [--variant <id>] [--write]` | maintainers only: checks a sample pack's example sequences against its recipe; `--write` regenerates them |

</details>

Every command prints JSON, except `doctor` and `setup`, which print text by default; add `--format text` or
`--format json` to choose. Exit code 0 is
success, 1 a failed check, 2 a usage or input error.

## Status and roadmap

Pre-alpha. Making a video from an idea is new: it is a skill file (`references/create.md`) and the agent writes
its own plan, because `vn-design plan` and `build` still need a pack with a recipe. Checking such a plan with the command line is next. The sample packs are built from the source of public templates or from our own designs; the
`verification.json` in each pack lists what was checked and what was not, and known gaps are written down in each pack's
README and `feasibility.json`, not hidden.

Reading a reference video is new too, and has limits:

- It reads pixels and sound, so it says what changed, when and how, not why. A boundary marked `uncertain` is one the frames
  did not settle: the agent looks before it decides.
- It was checked end to end on one reference video, a remake in VN scored with `compare video`; most tests use
  synthetic frames. There is no accuracy table yet.
- A transition that is a mask (stairs, lines, ink, sea) gets candidate presets from VN's written descriptions, not from
  renders. They are a starting point to check with `preview_frames`, and the cover SVG drawn from the measured wipe is the
  fallback.
- A video longer than about two minutes at 30 fps is read in parts (`--start`, `--end`).
- What VN does not draw (shaders, 3D, HTML inside an SVG) is named, not faked.

## Permissions

VN-Design runs only on your computer and never runs files from a style pack. In Claude Code,
you can let the agent run VN-Design itself without asking each time, for example by allowing
`node <skills folder>/vn-design/scripts/vn-design.mjs *`. Keep confirmations on for every other
command, and do not "always allow" anything inside a style pack's folder.

## FAQ

<details>
<summary>Can I remake someone else's video?</summary>

Only if you have the right to use it, and follow the rules of the platform you publish on. What the agent measures from a
reference (outlines, frames, numbers) stays in a work folder outside any style pack and is never added to this
repository; a pack ships only files you may license.

</details>

<details>
<summary>Does it need a video model, or cost credits?</summary>

No video model. Reading a reference needs ffmpeg and nothing else. VN credits are spent only by VN's own paid tools (its
voice, cloud captions, AI transitions, AI cutout); the plan lists them and what uploads your media before anything starts,
and the agent quotes each price before it calls.

</details>

<details>
<summary>Does the command line talk to VN?</summary>

No. The agent makes every VN MCP call. `vn-design` reads and writes local files only: it checks packs, plans a production,
turns a recipe into calls and measures videos.

</details>

## Documentation

- [The skill](skills/vn-design/SKILL.md) and its files: [make a video from an idea](skills/vn-design/references/create.md), [VN items first](skills/vn-design/references/vn-native.md), [SVG elements (only where VN cannot)](skills/vn-design/references/vn-svg.md), [from a style pack](skills/vn-design/references/produce.md), [remake a reference video](skills/vn-design/references/recreate.md)
- [Style pack specification](skills/vn-design/references/spec/style-pack.md)
- [Recipes](skills/vn-design/references/spec/recipes.md): the build block and its building blocks
- [Pack data files](skills/vn-design/references/formats/pack-files.md)
- [Production files](skills/vn-design/references/formats/production-files.md): sequences, facts, metrics
- [Analysis files](skills/vn-design/references/formats/analysis-files.md): cuts, measurements, compare results
- [Slice files](skills/vn-design/references/formats/slice-files.md): candidates, selections
- [Explainer files](skills/vn-design/references/formats/explain-files.md): scripts, pages, captions
- [Evals files](skills/vn-design/references/formats/evals-files.md): the A/B evaluation format

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and
[SECURITY.md](SECURITY.md). A new sample pack is the most welcome contribution: it must pass
`vn-design pack check <pack> --public`, ship only files you may license, and say plainly what
VN could not do.

## License

Apache-2.0. See [LICENSE](LICENSE). VN and CawCut are closed-source products and are not covered by this license;
vn-design does not include, modify or redistribute them. "VN" and "CawCut" are trademarks of their respective owners,
used here only to name the products vn-design works with, and do not imply endorsement. The background of the hero
image was generated with CawCut; the VN logo in it belongs to VN (VlogNow) and is used only to show what VN-Design works
with. The frames in "Three ways to make a video" were exported from VN videos made with VN-Design.
