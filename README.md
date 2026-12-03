<h1 align="center" style="text-align:center">VN-Design</h1>

<p align="center" style="text-align:center">
  <b>Style packs that let an AI agent make real, editable video in VN.</b>
</p>

<p align="center" style="text-align:center">
  VN-Design turns a <i>style pack</i>, a checked and reusable description of a video look, plus your own media into a
  normal <a href="#get-vn-and-turn-on-its-mcp-server">VN</a> project. An agent such as Claude Code or Codex builds it
  step by step through <a href="https://vlognow.me/mcp">VN MCP</a>: clips, overlays, texts, animations and audio land on
  the timeline of VN, not in a flat file. You see the plan before anything starts, stop and look at each checkpoint, and
  change anything in VN while the agent works. Nothing is burned in, so every part stays yours to move, restyle or delete.
</p>

<p align="center">
  <img src="docs/assets/readme-hero.webp" alt="VN-Design: style packs for AI-made video that stays editable. A style pack goes to an agent, the agent works through VN MCP, and the result is a VN project." width="100%">
</p>

<p align="center" style="text-align:center">
  <a href="#get-vn-and-turn-on-its-mcp-server">Get VN</a> ·
  <a href="#platform-compatibility">Compatibility</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-can-make">What it can make</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

> **Pre-alpha.** Interfaces and file formats will change. VN-Design is not published to npm; you run it from source, see [Install VN-Design](#install-vn-design).

---

## What is VN-Design

AI video tools usually hand you a flat file. VN-Design hands the agent a **recipe** instead,
so the result is a normal VN project: clips, overlays, texts, animations and audio on the
timeline, every one of them still yours to move, restyle or delete.

- 🎞️ **Style packs**: reusable, checkable descriptions of a video style: tokens, inputs, an
  acceptance checklist, and an honest list of what VN can and cannot reproduce.
- 🧰 **A command-line tool** (`vn-design`, alias `vnd`): local, deterministic helpers that
  check packs, plan a production and generate the sequence of VN MCP calls. It never calls VN
  itself; the agent does.
- 🤖 **An agent skill**: tells the agent when to run which command and how to share a VN
  project with you without overwriting your edits.

The output is always an editable VN project, never a burned-in video.

## What it can make

The sample packs live in [`packs/`](packs), one folder for each kind of pack. Pick by what you
want to make:

### Talking-head videos

| Sample pack | You give it | You get |
|---|---|---|
| [`swiss-grid-stat-cards`](packs/video-style/swiss-grid-stat-cards) | a wide video of someone speaking, a title, captions, when each number is said | a light grid page, the speaker in a rounded frame with a shadow that moves to the free side at each stat card, an off-white intro, navy captions |
| [`swiss-stat-callouts`](packs/video-style/swiss-stat-callouts) | an upright video of someone speaking, captions, when each number is said | the speaker full screen with callouts that slide in, black-on-white captions, curtain wipes (not yet run on a real VN) |

### Cards and titles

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

### Clips and explainers

| Sample pack | You give it | You get |
|---|---|---|
| [`panel-talk-clips`](packs/clip-slicing/panel-talk-clips) | a long talking video and its transcript | 20 to 60 s vertical clips that start and end on a sentence, cropped around the speaker, with captions and a title: one VN project for each clip, or one for all |
| [`talk-highlight-clipper`](packs/clip-slicing/talk-highlight-clipper) | a local video you have the right to use | vertical clips found by chapter and score, two-line captions, an optional title and a QA list; needs Python 3, cloud transcription spends credits |
| [`science-explainer`](packs/courseware/science-explainer) | a script of `# Title` pages and your recording (or VN's voice) | one page for each step on the main track, timed by the narration, with a title, captions and a dissolve between pages |
| [`stickman-director-styles`](packs/courseware/stickman-director-styles) | your own animated SVG scenes (one for each page), optionally a caption file and music | eight styles in one pack (`--variant`): minimal, colorful, classic-light, classic-dark, whiteboard (the pen draws the strokes), pixel (a crisp 8-bit grid), modern-studio (a white studio with glowing glass) and retro-tv (a grain and a vignette); each scene is a looping SVG over a card of the style |
| [`stickman-svg-layers`](packs/video-style/stickman-svg-layers) | a storyboard (a JSON file) | layered SVG scenes drawn by the pack's Python engine, captions, sound effects and VN's voice (spends credits); its documents are in Chinese |

A pack may
be written in any language (the code and documents of this repository are English only), and a
pack of your own comes from a reference video (see [the skill table](#use-it-from-your-agent)).

## Platform compatibility

**VN-Design works with any agent that supports MCP.** The agents below are the ones we list; each of them needs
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
| Any other agent that supports MCP | ✅ Supported |

![The agents VN-Design supports, and any other agent that supports MCP](docs/assets/agents.webp)

## Why VN-Design

- **You stay in control.** The plan lists the calls, the checkpoints, what spends credits and
  what uploads your media before anything starts. You stop and look at each checkpoint in VN.
- **It tells the truth about VN.** Each effect in a pack is marked supported, approximate or
  impossible, with how VN makes it. A pack never pretends a deviation away.
- **Local and checkable.** Packs, sequences and exports are plain files with a spec. Every
  sample pack passes `pack check --public`, and its example sequences are generated and
  compared by tests.
- **Your edits survive.** After you touch the project in VN, the agent reads what changed and
  works around it instead of rebuilding.

## Quick start

### Get VN and turn on its MCP server

VN-Design builds projects in **VN**, a photo and video editor by VlogNow, through **VN MCP**:
a local MCP server inside VN that lets Claude Code, Codex or another MCP-compatible agent read
and edit VN projects and use VN's media tools. VN-Design needs both.

| Platform | Download |
|---|---|
| macOS | [VN on the Mac App Store](https://apps.apple.com/us/app/id1494451650) |
| Windows | [VN for PC](https://vlognow.me/download/pc/) |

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

```sh
git clone https://github.com/cawkit/vn-design.git
cd vn-design
npm ci
npm run bundle                                       # writes skills/vn-design/scripts/vn-design.mjs
node skills/vn-design/scripts/vn-design.mjs setup --agent claude-code    # or cursor, codex, ... or all; also the sample packs
```

`setup` copies the skill into the skills folder of your agent and each sample pack into your style packs folder
(`doctor` shows where it is). Name the agent with `--agent`, one or several (`--agent claude-code,cursor`) or `all`;
`setup --list` prints the id and the folder of every agent. Without `--agent` it
installs for Claude Code. Agents that read the same folder share one copy, and Claude Desktop, which takes a skill as an
uploaded zip, gets a `vn-design.zip` to upload (Customize, Skills). Other flags: `--target <skills folder>` for an agent
that is not in the list, `--packs a,b` for some packs only (or `none`), `--dry-run` to see what it would do, `--force`
to replace what is already there.

Then [turn on the MCP server in VN](#get-vn-and-turn-on-its-mcp-server) and ask the agent for a
video in the style of a pack, for example `city-grid-beat`.

### Use it from your agent

One skill covers five things; its `SKILL.md` sends the agent to the file for what you asked:

| You ask for | The agent reads |
|---|---|
| a new video from a style pack and your media | `references/produce.md` |
| short clips cut from a long video | `references/slice.md` |
| an explainer video from a script and a narration | `references/explain.md` |
| a change to a project that exists | `references/refine.md` |
| a new style pack from a reference video | `references/make-pack.md` |

The skill is a folder of Markdown files and one bundled script, so it works with any agent
that can read a skills folder and run a command. It has been used with Claude Code.

## Commands

<details>
<summary><b>All commands</b> (click to expand)</summary>

| Command | What it does |
|---|---|
| `doctor [--path produce\|make]` | checks Node, folders, skills, whether `vnd` is on PATH and (for pack making) ffmpeg |
| `setup [--agent <ids>\|all] [--target <skills folder>] [--packs <names>\|all\|none] [--force] [--dry-run] [--list]` | installs the skill for your agents (one copy where agents share a folder, a zip for Claude Desktop) and the sample packs into your style packs folder; `--list` shows each agent's folder |
| `pack init <name>` | creates an empty style pack |
| `pack check <pack> [--public]` | checks a pack against the spec; `--public` also checks it is safe to share |
| `pack brief <pack>` | short, stable summary of a pack for the agent |
| `pack merge <pack> <entries.json>` | adds or updates asset entries |
| `plan <pack> --inputs <file> [--mode single-project [--clips n]]` | steps, checkpoints, credits and uploads before anything starts; `--mode single-project` plans one project that holds every clip |
| `build <pack> --stage <stage> --inputs <file> [--facts <file>] [--mode per-clip\|single-project]` | the VN calls of one stage |
| `session classify` / `session overlap` | what to do after a VN error; which steps to skip after the user's edits |
| `verify-export --spec <file> --pack <pack>` | technical checks of the exported video |
| `metrics add <record>` / `metrics summary` | records and sums up production runs |
| `analyze transcript <srt>` / `analyze cuts <cuts.json>` | word rate and sentences of a transcript; shot lengths from cut times |
| `analyze colors <image>` / `analyze motion <video>` | colors at points and regions; whether a video ever changes (needs ffmpeg) |
| `analyze timing --narration <file> --silences <file> [--chunks <file>] [--out <file>]` | when each sentence of a voice-over starts and ends, from its silences and VN's voice chunks |
| `explain sentences` / `explain pages` / `explain captions` | for an explainer video: the sentences of a script, the time of each page from the timing of the narration, the captions |
| `slice candidates` / `slice check` / `slice captions` | for a long video and its transcript: whole-sentence clip candidates, a check of the chosen clips, the captions of a clip |
| `analyze draft <pack> --measurements <file>` | writes token, open-question and source drafts from measurements |
| `analyze sheet <frames>` / `analyze board <pack>` | contact sheet of frames; the style board of a pack (needs ffmpeg) |
| `compare --reference ... --output ...` | brightness, detail, accent and region checks between frames (needs ffmpeg) |
| `guard` | repository checks (maintainers and CI) |
| `dev eval-report` / `dev snapshot-tools` | maintainers only: numbers of a comparison run from a Claude Code session; VN's tool list from a running server |

</details>

Every command prints JSON; add `--format text` for a short human-readable view. Exit code 0 is
success, 1 a failed check, 2 a usage or input error.

## How it works

```text
  style pack ──► plan ──► build (one stage) ──► agent runs the VN MCP calls ──► VN project
  (files you      │          │                          │                          you edit
   can read)      │          │                          └─ you stop at each checkpoint
                  │          └─ rough cut → style → export, as a list of calls
                  └─ the number of calls, credits and uploads, before anything starts
```

1. **Pick a pack and give it your media.** The agent reads the pack's short brief, not the whole style card.
2. **Plan.** `vn-design plan` prints the calls, the stops, what costs credits and what uploads your media. Nothing starts until you agree.
3. **Build, stage by stage.** `vn-design build` turns the pack's recipe into the VN MCP calls of one stage. The agent makes each call and records the ids it gets back as facts.
4. **Look and adjust.** At each checkpoint the agent shows preview frames; you open the project in VN, change what you like, and say go on.
5. **Export** from VN, and check the file with `verify-export`.

## Permissions

VN-Design runs only on your computer and never runs files from a style pack. In Claude Code,
you can let the agent run VN-Design itself without asking each time, for example by allowing
`node <skills folder>/vn-design/scripts/vn-design.mjs *`. Keep confirmations on for every other
command, and do not "always allow" anything inside a style pack's folder.

## Status

Pre-alpha. The sample packs are built from the source of public templates or from our own designs; the
`verification.json` in each pack lists what was checked and what was not, and known gaps are written down in each pack's
README and `feasibility.json`, not hidden.

## Documentation

- [Style pack specification](docs/spec/style-pack.md)
- [Recipes](docs/spec/recipes.md): the build block and its building blocks
- [Pack data files](docs/formats/pack-files.md)
- [Production files](docs/formats/production-files.md): sequences, facts, metrics
- [Analysis files](docs/formats/analysis-files.md): cuts, measurements, compare results
- [Slice files](docs/formats/slice-files.md): candidates, selections
- [Explainer files](docs/formats/explain-files.md): scripts, pages, captions
- [Evals files](docs/formats/evals-files.md): the A/B evaluation format

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and
[SECURITY.md](SECURITY.md). A new sample pack is the most welcome contribution: it must pass
`vn-design pack check <pack> --public`, ship only files you may license, and say plainly what
VN could not do.

## Credits and lineage

- Several sample packs rebuild the layout, sizes and colours of templates of
  [html-video](https://github.com/nexu-io/html-video) (Apache-2.0) with VN's tools; no code,
  text or media of those templates was copied. Each pack's README and `source/source.json` name
  its source and licence.
- The background of the hero image was generated with CawCut; the VN logo in it belongs to VN (VlogNow)
  and is used only to show what VN-Design works with. The frames in "What it can make" were exported
  from VN videos made with the sample packs.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). VN and CawCut are closed-source
products and are not covered by this license.
