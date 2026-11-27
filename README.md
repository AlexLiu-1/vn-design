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
- **Agent skills** that tell the agent when to run which command and how to work
  with you inside a shared VN project.

The output is always an editable VN project, never a burned-in video.

## Requirements

- Node.js 22 or later
- VN Desktop with its MCP server enabled (Windows or macOS)
- Optional: ffmpeg, for contact sheets and deep export checks

## Documentation

- [Style pack specification](docs/spec/style-pack.md)

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). VN and CawCut are
closed-source products and are not covered by this license.
