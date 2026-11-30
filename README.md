# vn-design

Style packs, build sequences and checks that let an AI agent create and edit real
VN video projects through the VN MCP server, while you
watch and adjust every step in VN Desktop.

> **Status: pre-alpha.** Interfaces and file formats will change. Not published to npm yet.

## What it is

- **Style packs**: reusable, checkable descriptions of a video style (tokens, inputs,
  acceptance checklist, what VN can and cannot reproduce).
- **A command-line tool** (`vn-design`, alias `vnd`): local, deterministic helpers that
  check packs, plan a production and generate the sequence of VN MCP calls. It never
  calls VN itself; the agent does, one step at a time.
- **An agent skill** that tells the agent when to run which command and how to work
  with you inside a shared VN project.

The output is always an editable VN project, never a burned-in video.

## Requirements

- Node.js 22 or later
- VN Desktop with its MCP server enabled (Windows or macOS)
- Optional: ffmpeg, for the `analyze` pixel, motion and contact sheet commands and `compare`

## Try it (from source)

```sh
npm ci
npm run bundle          # writes skills/vn-design/scripts/vn-design.mjs
```

Copy the folder `skills/vn-design` into your agent's skills folder (for Claude
Code: `~/.claude/skills/`), turn on the MCP server in VN Desktop, and ask the agent
for a video in the style of `packs/city-grid-beat`.

The one skill covers three things; its `SKILL.md` sends the agent to the file for
what you asked:

| You ask for | The agent reads |
|---|---|
| a new video from a style pack and your media | `references/produce.md` |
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
| `plan <pack> --inputs <file>` | steps, checkpoints, credits and uploads before anything starts |
| `build <pack> --stage <stage> --inputs <file> [--facts <file>]` | the VN calls of one stage |
| `session classify` / `session overlap` | what to do after a VN error; which steps to skip after the user's edits |
| `verify-export --spec <file> --pack <pack>` | technical checks of the exported video |
| `metrics add <record>` / `metrics summary` | records and sums up production runs |
| `analyze transcript <srt>` / `analyze cuts <cuts.json>` | word rate and sentences of a transcript; shot lengths from cut times |
| `analyze colors <image>` / `analyze motion <video>` | colors at points and regions; whether a video ever changes (needs ffmpeg) |
| `analyze timing --narration <file> --silences <file> [--chunks <file>] [--out <file>]` | when each sentence of a voice-over starts and ends, from its silences and VN's voice chunks |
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
- [Evals files](docs/formats/evals-files.md): the A/B evaluation format

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). VN and CawCut are
closed-source products and are not covered by this license.
