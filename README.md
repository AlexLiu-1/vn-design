# vn-design

Style packs, build sequences and checks that let an AI agent create and edit real
VN video projects through the VN MCP server, while you
watch and adjust every step in VN Desktop.

> **Status: pre-alpha.** Interfaces and file formats will change. Not published to npm yet.
> A trial build (0.1.4) is a `.tgz` you install with npm: see "Try it" below.

## What it is

- **Style packs**: reusable, checkable descriptions of a video style (tokens, inputs,
  acceptance checklist, what VN can and cannot reproduce).
- **A command-line tool** (`vn-design`, alias `vnd`): local, deterministic helpers that
  check packs, plan a production and generate the sequence of VN MCP calls. It never
  calls VN itself; the agent does, one step at a time.
- **An agent skill** that tells the agent when to run which command and how to work
  with you inside a shared VN project.

The output is always an editable VN project, never a burned-in video.

## What it can make

| Kind of video | Sample pack | What you give it | What you get |
|---|---|---|---|
| A short styled video | `city-grid-beat` | a photo, a title, optionally music | one photo cut into a 3x3 grid whose cells appear on the beat |
| Short clips from a long video | `panel-talk-clips` | a long talking video and its transcript | 20 to 60 s vertical clips that start and end on a sentence, cropped around the speaker, with captions and a title: one VN project for each clip, or one project that holds them all |
| An explainer video | `science-explainer` | a script of `# Title` pages, and your recording of it (or VN's voice) | one page for each step on the main track, timed by the narration, with a title, captions and a dissolve into the next page |
| A talking-head video with stat callouts | `swiss-stat-callouts` | an upright video of someone speaking, its captions (grouped by `captions group`), and when each number is said | the speaker full screen with callouts that slide in (a white panel with a red bar, a full-screen charcoal takeover, a side note), black-on-white captions of a few words, curtain wipes and a brand line, in the Vignelli look (not yet run on a real VN) |
| A wide talking-head video with stat cards | `swiss-grid-stat-cards` | a wide video of someone speaking, a title and a line for the intro, its captions (grouped by five words with `captions group`), and when each number is said | a light grey page with a fine navy grid, the speaker in a frame that moves to the free side at each card, gold-edged stat cards (a number and a label, with a bar or a row of squares), an off-white intro and navy captions (one run on VN for Windows, see its `verification.json`) |
| Section cards promo | `signal-card-promo` | a name of one word and a headline of a few words for each of 3 to 6 cards, and optionally your music | a dark stage, a big section number, a row of section names with the lit one, an orange card with a rounded corner and a very large title, every card the same length (one run on VN for Windows, see its `verification.json`) |
| Quote cards | `split-panel-quotes` | a name and a one-sentence quote for each of 3 to 6 cards, and optionally your music | white above and blue below with a large quote across the seam (black on the white, white on the blue), the name at the bottom left and two small marks at the right (one run on VN for Windows, see its `verification.json`) |
| Film title cards | `film-chapter-cards` | a few titles, each with one short line, and optionally your music | wide 2.35:1 cards on a warm grainy light-leak backdrop with thin scratches, small typewriter captions along the top and the foot, and a cream serif italic title on the left with a CHAPTER line above and an italic line under it; every card the same length, fading in and out (one run on VN for Windows, see its `verification.json`) |
| A stick-figure explainer | `stickman-svg-layers` | a storyboard (a JSON file) | layered SVG scenes drawn by the pack's Python engine, with one line of captions, sound effects and VN's voice (spends credits); the pack's documents and sample are in Chinese |
| Highlight clips from a long interview or live stream | `talk-highlight-clipper` | a local video you have the right to use | vertical clips found by chapter and score, with two-line captions, an optional title and a QA list; needs Python 3, and cloud transcription spends credits |

A style pack may be written in any language (the repository's code and documents are English only). A pack of your own comes from a reference video (see the last row of the table under "Try it").

## Requirements

- Node.js 22 or later
- VN Desktop with its MCP server enabled (Windows or macOS)
- Optional: Python 3, for the packs that ship their own programs (`stickman-svg-layers`, `talk-highlight-clipper`; a few of their helper scripts can use Pillow or jieba); vn-design itself never runs them
- Optional: ffmpeg, for the `analyze` pixel, motion and contact sheet commands and `compare`

## Try it

**From a trial build** (a `vn-design-<version>.tgz` file, not published anywhere):

```sh
npm install -g ./vn-design-0.1.4.tgz
vn-design --version
```

Then copy the skill (`<npm root -g>/vn-design/skills/vn-design`) into your agent's skills
folder and the sample packs you want (`<npm root -g>/vn-design/packs/<kind>/<pack>`) into your style
packs folder, as described under "From source" below.

**From source:**

```sh
npm ci
npm run bundle          # writes skills/vn-design/scripts/vn-design.mjs
```

Copy the folder `skills/vn-design` into your agent's skills folder (for Claude
Code: `~/.claude/skills/`), copy the packs in `packs/<kind>/` you want (`video-style/city-grid-beat`,
`clip-slicing/panel-talk-clips`, `courseware/science-explainer`, `video-style/swiss-stat-callouts`, `video-style/swiss-grid-stat-cards`, `courseware/signal-card-promo`, `courseware/split-panel-quotes`, `courseware/film-chapter-cards`, `video-style/stickman-svg-layers`, `clip-slicing/talk-highlight-clipper`) into your style packs folder (each pack folder by itself, not its kind folder) (`vn-design doctor`
shows where it is), turn on the MCP server in VN Desktop, and ask the agent for a video in
the style of a pack, for example `city-grid-beat`.

The one skill covers five things; its `SKILL.md` sends the agent to the file for
what you asked:

| You ask for | The agent reads |
|---|---|
| a new video from a style pack and your media | `references/produce.md` |
| short clips cut from a long video | `references/slice.md` |
| an explainer video from a script and a narration | `references/explain.md` |
| a change to a project that exists | `references/refine.md` |
| a new style pack from a reference video | `references/make-pack.md` |

## Commands

| Command | What it does |
|---|---|
| `doctor [--path produce\|make]` | checks Node, folders, skills, whether `vnd` is on PATH and (for pack making) ffmpeg |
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

## Permissions

vn-design runs only on your computer and never runs files from a style pack.
In Claude Code, you can let the agent run vn-design itself without asking each
time, for example by allowing `node <skills folder>/vn-design/scripts/vn-design.mjs *`.
Keep confirmations on for every other command, and do not "always allow"
anything inside a style pack's folder.

## Documentation

- [Style pack specification](docs/spec/style-pack.md)
- [Recipes](docs/spec/recipes.md): the build block and its building blocks
- [Pack data files](docs/formats/pack-files.md)
- [Production files](docs/formats/production-files.md): sequences, facts, metrics
- [Analysis files](docs/formats/analysis-files.md): cuts, measurements, compare results
- [Slice files](docs/formats/slice-files.md): candidates, selections
- [Explainer files](docs/formats/explain-files.md): scripts, pages, captions
- [Evals files](docs/formats/evals-files.md): the A/B evaluation format

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). VN and CawCut are
closed-source products and are not covered by this license.
