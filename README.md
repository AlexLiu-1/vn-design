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
  <a href="https://vlognow.me/design">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#five-ways-to-make-a-video">Five ways</a> ·
  <a href="#make-with-style-packs">Style packs</a> ·
  <a href="#setup-in-detail">Setup</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<!-- TODO(DESIGN-03, DEV-04): community badges (Discord / Feishu / X) once the links exist. -->
<p align="center">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=flat"></a>
  <img alt="node" src="https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg?style=flat">
  <img alt="status" src="https://img.shields.io/badge/status-pre--alpha-orange.svg?style=flat">
  <img alt="agents" src="https://img.shields.io/badge/agents-any%20MCP%20agent-green.svg?style=flat">
</p>

---

## What is VN-Design

VN-Design is an open-source skill that lets an AI agent make video in **VN**, the photo and video editor by
[VlogNow](https://vlognow.me/download/) (macOS, Windows, Android and iOS). Give it an idea, a topic or a script: the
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

## Quick start

Three steps, about half a minute once VN is installed. You end up with a VN project and, when you export, an mp4.

**1. Get VN and turn on its MCP server.** Install [VN](https://vlognow.me/download/), open **Auto Edit**, then
**Config**, and turn on **MCP Server**. Keep VN open while the agent works. Details:
[Get VN](#get-vn-and-turn-on-its-mcp-server).

**2. Install VN-Design.** Paste this into your agent:

```text
Read https://github.com/cawcut/vn-design (README.md), install VN-Design for this agent.
```

or run one command yourself:

```sh
npx skills add cawcut/vn-design -g
```

The sample style packs come from a clone of the repository, see [Install VN-Design](#install-vn-design).

**3. Ask for a video.** Say what you want in plain words: pick a row from [Five ways to make a video](#five-ways-to-make-a-video)
and change the topic or the path.

<!-- TODO(DESIGN-07): three annotated screenshots of turning on the MCP server in VN (Auto Edit, Config, copy the configuration). Put them in a <details> so they do not take the first screen. -->

## Five ways to make a video

|  | Best for | Say this |
|---|---|---|
| **From an idea**<br><sub>[`create.md`](skills/vn-design/references/create.md)</sub> | A topic, an outline or a script, and no footage. The agent writes down the look, shows you the plan and builds each scene from VN's own items. | `Make a 30 second explainer about how tides form, 16:9, a clean white studio look, English voice.` |
| **In a style pack's look**<br><sub>[`produce.md`](skills/vn-design/references/produce.md)</sub> | Your own photos, clips or words in a look that is already worked out. [22 sample packs](#make-with-style-packs). | `Make a video in the style of city-grid-beat from this photo: /path/to/photo.jpg` |
| **Remake a reference video**<br><sub>[`recreate.md`](skills/vn-design/references/recreate.md)</sub> | A video you have the right to remake, rebuilt one to one as an editable VN project and scored against the original. | `Remake this video in VN one to one: /path/to/reference.mp4` |
| **Clips from a long video**<br><sub>[`slice.md`](skills/vn-design/references/slice.md)</sub> | A talk, a podcast or an interview cut into vertical clips that start and end on a sentence, with captions. | `Cut vertical clips from this talk, with captions: /path/to/talk.mp4` |
| **Explainer from a script**<br><sub>[`explain.md`](skills/vn-design/references/explain.md)</sub> | A script and your recording (or VN's voice): one page for each step, timed by the narration. | `Turn this script and my recording into an explainer video: /path/to/script.md /path/to/recording.m4a` |

The agent shows the plan before anything starts, asks before it spends credits, and stops after the rough cut, after
styling and before export. Every build is a normal VN project: open it in VN and change anything.

## Make with Style Packs

A style pack saves a look: the files, the recipe and the honest list of what VN can and cannot reproduce, so the next
video is made the same way and others can use it. Click a preview to open the pack.

<table>
<tr>
<td align="center" valign="bottom"><a href="packs/video-style/showreel-hud-promo"><img src="docs/assets/sample-showreel-hud-promo.webp" width="110" height="195" alt="The first 5 seconds of a vertical showreel promo: a black HUD screen with a typed terminal line and an orange dot, then an orange scene with the words MEASURE and BUILD in heavy type, then a cream scene with simple shapes and an italic serif word"></a><br><b>Showreel HUD promo</b><br><sub>a 15 s vertical promo on a 120 BPM beat</sub></td>
<td align="center" valign="bottom"><a href="packs/video-style/pendulum-spotlight-steps"><img src="docs/assets/sample-pendulum-spotlight-steps.webp" width="110" height="195" alt="A vertical explainer: an orange ball swings like a pendulum and a spotlight reveals the words CLAUDE CLONES THE viral hit, then a rounded timeline lists the steps of how it works with small switch and terminal widgets"></a><br><b>Pendulum spotlight steps</b><br><sub>a vertical explainer with no footage</sub></td>
<td align="center" valign="bottom"><a href="packs/video-style/bust-face-expressions"><img src="docs/assets/sample-bust-face-expressions.webp" width="195" height="110" alt="A flat bust-shot character in a red sweater on a dark navy background: her head tilts and her face changes between a smile, a wink, heart eyes and surprise while headwear pops up on her head, one piece after another"></a><br><b>Bust face expressions</b><br><sub>a character that changes face</sub></td>
<td align="center" valign="bottom"><a href="packs/video-style/body-pose-actions"><img src="docs/assets/sample-body-pose-actions.webp" width="195" height="110" alt="A flat full-body runner on a dark navy parkour course: an opening shot of the course, a speed vault over a box, a jump-up climb onto a tall block, a leap across a gap, a drop from a deck and a forward roll, cut in six shots"></a><br><b>Body pose actions</b><br><sub>35 actions from joint-angle tables</sub></td>
</tr>
<tr>
<td align="center" valign="bottom"><a href="packs/video-style/splitscreen-relay-montage"><img src="docs/assets/sample-splitscreen-relay-montage.webp" width="195" height="110" alt="A 16:9 montage on a black background: slanted coloured strips, then bands, columns and a grid of cells fill the frame one after another and cut to black, ending on a full-screen colour field"></a><br><b>Splitscreen relay montage</b><br><sub>a split-screen beat montage</sub></td>
<td align="center" valign="bottom"><a href="packs/video-style/beat-photo-stack"><img src="docs/assets/sample-beat-photo-stack.webp" width="195" height="110" alt="A dark 16:9 frame with white words in the four corners and a bracket on each side; a tilted photo lands in the centre every 0.2 seconds, each at a different angle, so a pile of photos grows, while soft streaks sweep sideways behind it"></a><br><b>Beat photo stack</b><br><sub>a pile of photos, one every 0.2 s</sub></td>
<td align="center" valign="bottom"><a href="packs/video-style/through-the-year-recap"><img src="docs/assets/sample-through-the-year-recap.webp" width="195" height="110" alt="A 16:9 year-in-review mini-vlog built only from VN colour blocks: a year knockout rolls up to 2026 and zooms through the digits, a serif title card says And with that the 2026 season comes to an end, then a different colour block cuts in every 0.3 seconds under four white corner labels"></a><br><b>Through the year recap</b><br><sub>a year in review, from colour blocks</sub></td>
<td align="center" valign="bottom"><a href="packs/courseware/signal-card-promo"><img src="docs/assets/sample-signal-card-promo-anim.webp" width="195" height="110" alt="A dark card with a big number, a row of names and an orange card with a large title"></a><br><b>Signal card promo</b><br><sub>cards with a very large title</sub></td>
</tr>
<tr>
<td align="center" valign="bottom"><a href="packs/courseware/split-panel-quotes"><img src="docs/assets/sample-split-panel-quotes-anim.webp" width="195" height="110" alt="A white panel above a blue one with a large quote across the seam"></a><br><b>Split panel quotes</b><br><sub>a quote across a two-colour seam</sub></td>
<td align="center" valign="bottom"><a href="packs/courseware/film-chapter-cards"><img src="docs/assets/sample-film-chapter-cards-anim.webp" width="195" height="110" alt="A wide film title card on a warm light-leak backdrop with a cream serif title"></a><br><b>Film chapter cards</b><br><sub>2.35:1 titles on a light-leak backdrop</sub></td>
<td colspan="2" align="center" valign="middle"><b>+ 12 more packs</b><br><sub>talking-head callouts, glitch and typed cards, charts, clip slicing, explainers, stickman scenes:<br>see <a href="#all-sample-packs">the full list</a></sub></td>
</tr>
</table>

<sub>Looping previews cut from videos made with the sample packs, exported from VN.</sub>

<!-- TODO(DESIGN-10): one 16:9 preview per pack, same size and tone (swiss-grid-stat-cards, panel-talk-clips, science-explainer and stickman-director-styles are missing). -->

### What you can make

| Video | How |
|---|---|
| An explainer from a topic, or from a script and your narration | [From an idea](skills/vn-design/references/create.md), [`science-explainer`](packs/courseware/science-explainer) |
| A vertical promo | [`showreel-hud-promo`](packs/video-style/showreel-hud-promo), [`pendulum-spotlight-steps`](packs/video-style/pendulum-spotlight-steps) |
| A beat edit or montage from your photos and music | [`beat-photo-stack`](packs/video-style/beat-photo-stack), [`splitscreen-relay-montage`](packs/video-style/splitscreen-relay-montage), [`city-grid-beat`](packs/video-style/city-grid-beat) |
| A year in review | [`through-the-year-recap`](packs/video-style/through-the-year-recap) |
| Title cards, quotes and chapter cards | [`signal-card-promo`](packs/courseware/signal-card-promo), [`split-panel-quotes`](packs/courseware/split-panel-quotes), [`film-chapter-cards`](packs/courseware/film-chapter-cards), [`glitch-title-cards`](packs/courseware/glitch-title-cards), [`typed-cursor-cards`](packs/courseware/typed-cursor-cards) |
| A talking head with stat callouts | [`swiss-grid-stat-cards`](packs/video-style/swiss-grid-stat-cards), [`swiss-stat-callouts`](packs/video-style/swiss-stat-callouts) |
| Vertical clips from a long talk | [`panel-talk-clips`](packs/clip-slicing/panel-talk-clips), [`talk-highlight-clipper`](packs/clip-slicing/talk-highlight-clipper) |
| Animated charts and data graphics | [`DataChart-Motion-Kit`](packs/video-style/DataChart-Motion-Kit) |
| A hand-drawn stick-figure explainer | [`Linework-Explainer-Kit`](packs/video-style/Linework-Explainer-Kit), [`stickman-director-styles`](packs/courseware/stickman-director-styles) |
| A character or a body-pose reference | [`bust-face-expressions`](packs/video-style/bust-face-expressions), [`body-pose-actions`](packs/video-style/body-pose-actions) |
| The same video as one you have, in VN | [Remake a reference video](skills/vn-design/references/recreate.md) |
| A change to a project that exists | [`refine.md`](skills/vn-design/references/refine.md), `vn-design recolor` |

<details id="all-sample-packs">
<summary><b>All 22 sample packs</b>, by what you want to make (click to expand)</summary>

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

Most AI video tools hand you a finished file. VN-Design gives you the file **and** the project behind it.

| | A typical AI video tool | VN-Design |
|---|---|---|
| What you get | an mp4, or code that renders one | an mp4 **plus** a VN project you can open and edit |
| Change one caption | regenerate or re-render | change it in VN |
| Keep editing on your phone | usually not possible | open the same project in VN for Android and iOS |
| You edited by hand, the agent goes on | your edits are often lost on the next run | the agent reads what you changed and works around it |

<!-- TODO(DESIGN-04): "one output, two results" infographic (an mp4 file icon vs mp4 + VN timeline), light and dark. -->
<!-- TODO(DESIGN-05): the same project open on VN desktop and VN mobile (needs real screenshots from product). -->

- **VN's own items come first.** Words are VN texts, colours are clips, shapes come from VN's library, motion is VN
  animations and keyframes. Only what VN cannot make (a figure that moves, a particle cloud, a chart that grows) is an
  animated SVG, with its reason written on it; `vn-design svg audit` checks that. What VN does not draw at all (shaders,
  3D, HTML inside an SVG) the agent tells you instead of faking.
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

### What is in this repository

| Piece | What it is |
|---|---|
| [Agent skill](skills/vn-design) | Markdown rules the agent reads: what to build with VN's own items, what as an SVG, and one file for each kind of video |
| Command line `vn-design` (alias `vnd`) | local helpers that check packs, plan a production, generate the sequence of VN MCP calls and measure a reference video; it never talks to VN |
| [Sample style packs](packs) | 22 packs that keep a look: files, recipe and the honest list of what VN can and cannot reproduce |
| [VN](https://vlognow.me/) and [VN MCP](https://vlognow.me/mcp) | not here: VN is a closed-source product, the editor the agent works in |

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

<details>
<summary><b>Remaking a reference video: what gets measured</b> (click to expand)</summary>

The agent measures a reference before it draws anything: a transition lasts 3 to 6 frames and a frame every half second
misses it. `vn-design analyze video` reads the whole file once and writes `analysis.md`, a short list (about 1k tokens)
the agent reads first. Then it lists each element of the reference and builds it from VN's own items (colour clips, texts,
shapes, animations, keyframes, transitions), draws an SVG only for what VN cannot make, and checks the result with
`compare video`. A remake you built this way can become a style pack with `vn-design pack from-project`. The file the agent
reads is [`references/recreate.md`](skills/vn-design/references/recreate.md). It needs ffmpeg.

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

</details>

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

VN-Design builds projects in **VN**, a photo and video editor by [VlogNow](https://vlognow.me/download/), through **VN MCP**:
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

Requirements:

- Node.js 22 or later
- [VN](#get-vn-and-turn-on-its-mcp-server) with its MCP server turned on (Windows or macOS)
- Optional: Python 3, for the packs that ship their own programs (`stickman-svg-layers`, `talk-highlight-clipper`; a few of their helper scripts can use Pillow or jieba); VN-Design itself never runs them
- Optional: ffmpeg, for the `analyze` pixel, motion and contact sheet commands and `compare`

**Skill only** (most people: no clone, no npm account). Use the [skills CLI](https://github.com/vercel-labs/skills):

```sh
npx skills add cawcut/vn-design -g
```

`-g` installs for you in every project; leave it out to install into the current project only. Without `-a` the CLI
installs for the agents it detects (or asks, on a terminal); name one or more with `-a claude-code`,
`-a claude-code codex`, or `-a '*'` for all (`npx skills add --help` shows the options). It copies the skill, including
its command line (a small entry file with a `groups/` and a `chunks/` folder next to it), into each agent's skills folder.
The sample style packs are not part of the skill.

**Clone** (for the sample packs, or to work on VN-Design):

```sh
git clone https://github.com/cawcut/vn-design.git
cd vn-design
npm ci
npm run bundle                                       # writes skills/vn-design/scripts/ (vn-design.mjs, groups/, chunks/)
node skills/vn-design/scripts/vn-design.mjs setup --agent claude-code    # or cursor, codex, ... or all; also the sample packs
```

To install only some packs, name them: `setup --agent claude-code --packs city-grid-beat,beat-photo-stack`.

In this README, `vn-design` means `node <this skill folder>/scripts/vn-design.mjs` (copy the whole `scripts/` folder, not only that file).

`setup` copies the skill into the skills folder of your agent and each sample pack into your style packs folder
(`doctor` shows where it is). Name the agent with `--agent`, one or several (`--agent claude-code,cursor`) or `all`;
`setup --list` prints the id and the folder of every agent. Without `--agent` it
installs for Claude Code. Agents that read the same folder share one copy, and Claude Desktop, which takes a skill as an
uploaded zip, gets a `vn-design.zip` to upload (Customize, Skills). Other flags: `--target <skills folder>` for an agent
that is not in the list, `--packs a,b` for some packs only (or `none`), `--dry-run` to see what it would do, `--force`
to replace what is already there.

Then [turn on the MCP server in VN](#get-vn-and-turn-on-its-mcp-server) and [ask the agent for a video](#five-ways-to-make-a-video).

## Commands

The command line reads and writes local files only. These are the ones you will use most; every command, with its
flags, is in [docs/cli.md](docs/cli.md).

| Command | What it does |
|---|---|
| `doctor` | checks Node, folders, skills, whether `vnd` is on PATH and (for pack making) ffmpeg |
| `setup [--agent <ids>\|all] [--packs <names>\|all\|none]` | installs the skill for your agents and the sample packs into your style packs folder |
| `pack check <pack> [--public]` | checks a pack against the spec; `--public` also checks it is safe to share |
| `plan <pack> --inputs <file>` | steps, checkpoints, credits and uploads before anything starts |
| `build <pack> --stage <stage> --inputs <file>` | the VN calls of one stage |
| `analyze video <file> --out <folder>` | every cut and transition of a video, with times, kind, direction and what VN can do about it, plus bars, sound, tempo and camera path; `analysis.md` is a short file to read first (needs ffmpeg) |
| `compare video --reference <video> --output <video>` | how close a recreation is to its reference, frame by frame (needs ffmpeg) |
| `svg audit <file or folder>` | checks SVG elements against the VN-first rule: a reason on the root (`data-vn-reason`), no words unless they change every frame, no background that fills the canvas |
| `verify-export --spec <file> --pack <pack>` | technical checks of the exported video |

Every command prints JSON, except `doctor` and `setup`, which print text by default; add `--format text` or
`--format json` to choose. Exit code 0 is success, 1 a failed check, 2 a usage or input error.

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

- [VN-Design on vlognow.me](https://vlognow.me/design)
- [The skill](skills/vn-design/SKILL.md) and its files: [make a video from an idea](skills/vn-design/references/create.md), [VN items first](skills/vn-design/references/vn-native.md), [SVG elements (only where VN cannot)](skills/vn-design/references/vn-svg.md), [from a style pack](skills/vn-design/references/produce.md), [remake a reference video](skills/vn-design/references/recreate.md)
- [Command reference](docs/cli.md): every command and flag
- [Style pack specification](skills/vn-design/references/spec/style-pack.md)
- [Recipes](skills/vn-design/references/spec/recipes.md): the build block and its building blocks
- [Pack data files](skills/vn-design/references/formats/pack-files.md)
- [Production files](skills/vn-design/references/formats/production-files.md): sequences, facts, metrics
- [Analysis files](skills/vn-design/references/formats/analysis-files.md): cuts, measurements, compare results
- [Slice files](skills/vn-design/references/formats/slice-files.md): candidates, selections
- [Explainer files](skills/vn-design/references/formats/explain-files.md): scripts, pages, captions
- [Evals files](skills/vn-design/references/formats/evals-files.md): the A/B evaluation format

## Community

- Bugs and feature requests: [GitHub Issues](https://github.com/cawcut/vn-design/issues)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). A new sample pack is the
  most welcome contribution: it must pass `vn-design pack check <pack> --public`, ship only files you may license, and
  say plainly what VN could not do.
- Security reports: [SECURITY.md](SECURITY.md)

<!-- TODO(DESIGN-03, DEV-04): add the Discord / Feishu / X links here once they exist. -->

## License

Apache-2.0. See [LICENSE](LICENSE). VN and CawCut are closed-source products and are not covered by this license;
vn-design does not include, modify or redistribute them. "VN" and "CawCut" are trademarks of their respective owners,
used here only to name the products vn-design works with, and do not imply endorsement. The background of the hero
image was generated with CawCut; the VN logo in it belongs to VN (VlogNow) and is used only to show what VN-Design works
with. The sample previews were exported from VN videos made with VN-Design.
