<h1 align="center" style="text-align:center">VN-Design</h1>

<p align="center" style="text-align:center">
  <b>AI-made video that stays editable in VN.</b>
</p>

<p align="center">
  <img src="docs/assets/readme-hero.webp" alt="VN-Design: AI-made video that stays editable in VN. A dark cinematic picture with light streaks and translucent panels." width="100%">
</p>

<p align="center" style="text-align:center">
  <a href="#what-it-can-make">What it can make</a> ·
  <a href="#platform-compatibility">Compatibility</a> ·
  <a href="#why-vn-design">Why</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#get-vn-and-turn-on-its-mcp-server">Get VN</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=flat"></a>
  <img alt="status" src="https://img.shields.io/badge/status-pre--alpha-orange.svg?style=flat">
  <img alt="agents" src="https://img.shields.io/badge/agents-any%20MCP%20agent-green.svg?style=flat">
</p>

> **Pre-alpha.** Interfaces and file formats will change. VN-Design is not published to npm; you run it from source, see [Install VN-Design](#install-vn-design).

---

## What is VN-Design

VN-Design is an open-source skill that lets an AI agent make video in VN. Give it an idea, a topic or a script: the
agent decides a look and builds the project step by step through [VN MCP](https://vlognow.me/mcp) from VN's own
items: colour clips, texts, shapes, captions, animations, keyframes, transitions, effects and voice, with an animated SVG
only for what VN cannot make itself (a figure that moves, a particle cloud, a chart that grows). Clips, overlays, texts,
animations and audio land on the timeline of VN, not in a flat file, so every part stays yours to move, restyle or
delete. You see the plan before anything starts, stop at each checkpoint and change anything in VN while the agent works.

That way of working is open and extensible. VN-Design is Apache-2.0 and gives you an agent skill, rules for what to build with
VN's own items and what as an SVG, bundled open-source skills, style packs to keep a look and share it, and a small command-line tool
(`vn-design`, alias `vnd`) with local helpers that check packs, plan a production, generate the sequence of VN MCP calls
and measure a reference video.

## What it can make

### From an idea

Tell the agent what the video should say, how long it is and which shape it has (16:9, 9:16, 1:1), and, if you like, a
voice and music. For example: *"Make a 60 second explainer about how tides form, 16:9, English voice, captions in English
and Chinese."* The agent writes down the look (palette, type, caption style, what
moves), shows it to you, lists the elements of each scene and builds the project in VN: a card for each scene, its
words as VN texts, its shapes and motion as VN items and keyframes, a drawn SVG only for a figure or a diagram VN cannot
make, VN's captions and, if you chose VN's voice, the voice. It asks before it spends credits and it stops after the
rough cut, after styling and before export. The skill is [`skills/vn-design`](skills/vn-design); the file the agent reads
for this is [`references/create.md`](skills/vn-design/references/create.md).

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-tides-explainer.webp" alt="An explainer frame: the Earth inside a stretched ring of ocean, the Moon to the right, a caption in English and Chinese"><br>
      <sub><b>How tides form</b>: a 60 s explainer from one sentence, VN's English voice, captions in English and Chinese</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-vn-design-tutorial.webp" alt="A tutorial frame: a stickman in a red beanie points at a glass timeline with coloured clips, a caption in English and Chinese"><br>
      <sub><b>VN-Design tutorial</b>: 45 s in a white studio look, the voice at 1.5x speed</sub>
    </td>
  </tr>
</table>

<sub>Frames of videos made from an idea, exported from VN: the figures and diagrams are animated SVGs over VN clips, the words are VN captions.</sub>

### From a style pack

The sample packs live in [`packs/`](packs), one folder for each kind of pack. A pack saves a look, with the files, the
recipe and the honest list of what VN can and cannot reproduce, so the next video is made the same way and others can use
it. Pick by what you want to make:

#### Talking-head videos

| Sample pack | You give it | You get |
|---|---|---|
| [`swiss-grid-stat-cards`](packs/video-style/swiss-grid-stat-cards) | a wide video of someone speaking, a title, captions, when each number is said | a light grid page, the speaker in a rounded frame with a shadow that moves to the free side at each stat card, an off-white intro, navy captions |
| [`swiss-stat-callouts`](packs/video-style/swiss-stat-callouts) | an upright video of someone speaking, captions, when each number is said | the speaker full screen with callouts that slide in, black-on-white captions, curtain wipes |

#### Cards and titles

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/assets/sample-signal-card-promo.webp" alt="A dark card with a big number, a row of names and an orange card with a large title"><br>
      <sub><b>signal-card-promo</b>: a big number, a row of names and an orange card</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/assets/sample-split-panel-quotes.webp" alt="A white panel above a blue one with a large quote across the seam"><br>
      <sub><b>split-panel-quotes</b>: a white and a blue panel with a quote across the seam</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/assets/sample-film-chapter-cards.webp" alt="A wide film title card on a warm light-leak backdrop with a cream serif title"><br>
      <sub><b>film-chapter-cards</b>: a 2.35:1 title card on a grainy light-leak backdrop</sub>
    </td>
  </tr>
</table>

<sub>Frames of videos made with the sample packs, exported from VN.</sub>

| Sample pack | You give it | You get |
|---|---|---|
| [`signal-card-promo`](packs/courseware/signal-card-promo) | a name and a headline for each of 3 to 6 cards, optionally music | a dark stage, a section number, a row of names with the lit one, an orange card with a very large title |
| [`split-panel-quotes`](packs/courseware/split-panel-quotes) | a name and a one-sentence quote for each of 3 to 6 cards, optionally music | white above and blue below, a large quote across the seam: black on the white, white on the blue |
| [`glitch-title-cards`](packs/courseware/glitch-title-cards) | a title and a line for each of 3 to 6 cards, optionally music | a near black screen with a faint grid and scanlines, a large title in a pale, a cyan and a magenta copy, small status texts around it, and three glitch bursts in each card |
| [`typed-cursor-cards`](packs/courseware/typed-cursor-cards) | a small line and a sentence for each of 3 to 6 cards, optionally music | a near black screen with soft light rays, a large white text typed out letter by letter with a block cursor, a small line under it |
| [`film-chapter-cards`](packs/courseware/film-chapter-cards) | a few titles, each with one short line, optionally music | wide 2.35:1 cards on a grainy light-leak backdrop with scratches, typewriter captions and a cream serif title |
| [`city-grid-beat`](packs/video-style/city-grid-beat) | a photo, a title, optionally music | one photo cut into a 3x3 grid whose cells appear on the beat |
| [`bust-face-expressions`](packs/video-style/bust-face-expressions) | a project name (the 15 s timeline is part of the pack) | a flat bust on a plain dark-blue background that tilts its head and changes expression as each of ten pieces of headwear pops in |

#### Clips and explainers

| Sample pack | You give it | You get |
|---|---|---|
| [`panel-talk-clips`](packs/clip-slicing/panel-talk-clips) | a long talking video and its transcript | 20 to 60 s vertical clips that start and end on a sentence, cropped around the speaker, with captions and a title: one VN project for each clip, or one for all |
| [`talk-highlight-clipper`](packs/clip-slicing/talk-highlight-clipper) | a local video you have the right to use | vertical clips found by chapter and score, two-line captions, an optional title and a QA list; needs Python 3, cloud transcription spends credits; no recipe, so `plan` and `build` do not apply |
| [`science-explainer`](packs/courseware/science-explainer) | a script of `# Title` pages and your recording (or VN's voice) | one page for each step on the main track, timed by the narration, with a title, captions and a dissolve between pages |
| [`stickman-director-styles`](packs/courseware/stickman-director-styles) | your own animated SVG scenes (one for each page), optionally a caption file and music | eight styles in one pack (`--variant`): minimal, colorful, classic-light, classic-dark, whiteboard (the pen draws the strokes), pixel (a crisp 8-bit grid), modern-studio (a white studio with glowing glass) and retro-tv (a grain and a vignette); each scene SVG is the stick-figure animation layer (per-frame character motion, `data-vn-reason` `group`), an exception kept for that complex motion, over a VN card of the style |
| [`stickman-svg-layers`](packs/video-style/stickman-svg-layers) | a storyboard (a JSON file) | layered SVG scenes drawn by the pack's Python engine, captions, sound effects and VN's voice (spends credits); its documents are in Chinese; no recipe, so `plan` and `build` do not apply |

A pack may
be written in any language. A pack of your own comes from a
reference video or from a video you made from an idea (see [the skill table](#use-it-from-your-agent)).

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

## Platform compatibility

**VN-Design works with any agent that supports MCP, can read a skills folder and run a command.** The agents below are the ones we list; each of them needs
[VN MCP turned on and connected](#get-vn-and-turn-on-its-mcp-server).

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

![The agents VN-Design supports, and any other agent that supports MCP, can read a skills folder and run a command](docs/assets/agents.webp)

## Why VN-Design

- **Agent-native, model-agnostic.** We do not ship an agent. Claude Code, Codex, Cursor or any other agent that supports
  MCP, can read a skills folder and run a command is the design engine; VN is the editor.
- **The result is a VN project.** Every clip, text, shape, caption and animation is an item on the timeline that you
  can retype, move, retime, recolour or delete. Nothing is rendered outside VN and nothing is burned in.
- **It measures before it draws.** A reference video is read frame by frame (cuts, transitions, camera, tone, sound), and a
  remake is scored against it with advice on what to change, so the agent fixes numbers and does not guess from stills.
- **VN's own items first, SVG where VN cannot.** Words are VN texts, colours are clips, shapes come from VN's library,
  motion is VN animations and keyframes. Only what VN cannot make (a figure that moves, a particle cloud, a chart that
  grows) is an animated SVG, with its reason written on it; `vn-design svg audit` checks that.
- **You stay in control.** The plan lists the calls, the checkpoints, what spends credits and what uploads your media
  before anything starts. You stop and look at each checkpoint in VN.
- **It tells the truth about VN.** Each effect is marked supported, approximate or impossible, with how VN makes it. A
  style pack never pretends a deviation away.
- **Local and checkable.** Packs, sequences and exports are plain files with a spec. Every sample pack passes
  `pack check --public`, and for every pack with a recipe the example sequences are generated and compared by tests.
- **Your edits survive.** After you touch the project in VN, the agent reads what changed and works around it instead of
  rebuilding.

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

## Quick start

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
its single-file command line, into each agent's skills folder. The sample style packs are not part of the skill: clone
the repository and run `setup` (below) to get them.

To install from a clone, or to work on VN-Design:

```sh
git clone https://github.com/cawcut/vn-design.git
cd vn-design
npm ci
npm run bundle                                       # writes skills/vn-design/scripts/vn-design.mjs
node skills/vn-design/scripts/vn-design.mjs setup --agent claude-code    # or cursor, codex, ... or all; also the sample packs
```

In this README, `vn-design` means `node <this skill folder>/scripts/vn-design.mjs` (the single-file copy).

`setup` copies the skill into the skills folder of your agent and each sample pack into your style packs folder
(`doctor` shows where it is). Name the agent with `--agent`, one or several (`--agent claude-code,cursor`) or `all`;
`setup --list` prints the id and the folder of every agent. Without `--agent` it
installs for Claude Code. Agents that read the same folder share one copy, and Claude Desktop, which takes a skill as an
uploaded zip, gets a `vn-design.zip` to upload (Customize, Skills). Other flags: `--target <skills folder>` for an agent
that is not in the list, `--packs a,b` for some packs only (or `none`), `--dry-run` to see what it would do, `--force`
to replace what is already there.

Then [turn on the MCP server in VN](#get-vn-and-turn-on-its-mcp-server) and ask the agent for a video:

```text
Make a 30 second explainer about how tides form, 16:9, a clean white studio look, English voice.
Make a video in the style of city-grid-beat from this photo: /path/to/photo.jpg
Remake this video in VN one to one: /path/to/reference.mp4
Cut vertical clips from this talk, with captions: /path/to/talk.mp4
Turn this script and my recording into an explainer video.
```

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

## Permissions

VN-Design runs only on your computer and never runs files from a style pack. In Claude Code,
you can let the agent run VN-Design itself without asking each time, for example by allowing
`node <skills folder>/vn-design/scripts/vn-design.mjs *`. Keep confirmations on for every other
command, and do not "always allow" anything inside a style pack's folder.

## Status and limits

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
with. The frames in "What it can make" were exported from VN videos made with VN-Design.
