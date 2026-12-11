# Contributing to VN-Design

Thanks for wanting to help. Most of VN-Design's value lives in files an agent reads, not in code: the skill's
references, the style packs and the open-source skills bundled with it. So most contributions are one folder or one file,
and you do not need to know TypeScript to make a good one.

The project is pre-alpha and interfaces still change. For anything larger than a pack or a fix, open an issue first so we
can agree on the shape before you write it.

## What you can contribute

| You want to add | Where it goes | Usual size |
|---|---|---|
| A style pack | `packs/<kind>/<name>/` | one folder |
| A fix or a new mode for the skill | `skills/vn-design/SKILL.md`, `skills/vn-design/references/` | one or two files |
| Someone else's open-source skill | `skills/vn-design/skills/<name>/` | one folder, kept as it is |
| A coding agent for `setup` | `src/setup/agents.ts`, `test/setup.test.ts` | one entry and a test |
| A command, a check or a fix in the CLI | `src/`, `test/` | a focused pull request |
| A correction to the docs | `README.md`, `docs/` | one file |

## Local setup

You need Node.js 22 or later and npm. To try a change end to end you also need VN (VN for Mac or VN for PC) with its MCP server on, and a
coding agent that supports MCP.

```sh
npm ci
npm run lint        # Biome
npm run typecheck   # tsc
npm test            # Vitest
npm run guard       # private data, internal names, bundled licences, skill frontmatter
```

`npm run format` applies the formatter and the safe lint fixes. `npm run bundle` rebuilds the single-file CLI that ships
inside the skill (`skills/vn-design/scripts/vn-design.mjs`); it is committed, because `npx skills add` copies the skill
from the repository, and a test fails when it no longer matches `src/`. Run it when you change `src/`, then
`node skills/vn-design/scripts/vn-design.mjs setup --packs none --force` to install your copy of the skill for your
agents. Leave out `--packs none` only if you want the sample packs reinstalled too: with `--force` they replace the
copies in your style packs folder, including any you changed.

## Adding a style pack

- Put it in `packs/<kind>/<name>/` and make it pass `vn-design pack check --public`.
- Every media file names its origin and its licence. Add only media you have the right to redistribute; describing a look
  needs no licence, shipping a file does.
- A pack may be written in any language.
- Show it working: a few preview frames, or a short clip of a project built from it, in the pull request.

## Changing the skill

- `SKILL.md` routes the agent to one reference file per mode. A new reference must be linked from `SKILL.md`, and every VN
  tool a reference names must be listed in `vn.tools` in the frontmatter; `npm run guard` checks both.
- Write for the agent: what to do, in order, with the tool names and the stops for the user. Say plainly what VN cannot
  do; never describe an effect VN does not have.
- Try the change with a real agent and VN, and say in the pull request which VN version and which agent you used.

## Bundling an open-source skill

VN-Design can ship other people's skills as they are:

- Copy the whole folder, unchanged and in its own language, into `skills/vn-design/skills/<name>/`. It is part of the
  `vn-design` skill and installed with it, not as a skill of its own.
- Keep its own licence file, and add a `SOURCE.md` with three lines: `Source:` (the URL), `License:` and `Commit:` (the
  commit or tag you copied). `npm run guard` fails without them.
- Its licence must let us redistribute it as it is; name the licence in the pull request so a maintainer can check it.
- Point to it from the reference that uses it. Where it disagrees with VN-Design's own rules, VN-Design's rules win.

## Adding a coding agent

Add an entry to `AGENT_LIST` in `src/setup/agents.ts` with the folder the agent reads user-level skills from, taken from
the agent's own documentation. Set `confirmed` to `inferred` when the documentation does not state the path for your
platform, and add a case to `test/setup.test.ts`.

## Code style

[Biome](https://biomejs.dev/) formats and lints the code (`biome.json`): 2-space indent, double quotes, semicolons,
trailing commas, 120-column lines. CI fails on any Biome diagnostic. The rules below are not all machine-checked;
reviewers apply them.

**Modules**

- TypeScript in strict mode, ES modules. Relative imports end in `.js`; Node built-ins use the `node:` prefix; types are
  imported with `import type`.
- Named exports only, no default exports.
- No runtime dependencies: the CLI must work with Node alone. A new dev dependency needs a reason in the
  pull request.

**Names**

- Files: lowercase kebab-case (`pack-files.md`, `check/data.ts`).
- Functions and variables: `camelCase`. Types and interfaces: `PascalCase`. Fixed module-level values:
  `UPPER_SNAKE_CASE`.
- JSON stored in a pack follows the spec and uses `snake_case` (`spec_version`). JSON printed by the CLI uses
  `camelCase` (`specVersion`).
- Check rule ids are `area.snake_case` (`asset.outside_pack`) and never change once released.

**Structure**

- The CLI never calls VN. Commands compute from local files only; the agent makes every VN MCP call.
- One responsibility per file; keep functions small and pure where possible.
- Side effects (files, processes, environment, output) go through explicit paths or the `Io` interface, so tests control
  them. No global state besides the command registry.
- Commands return a `CommandResult`; nothing writes to stdout or stderr directly.

**Errors and messages**

- A mistake by the caller (bad option, missing folder, invalid input file) throws `UsageError` and exits with code 2. A
  failed check is data (a `Problem` with a rule id), not an exception.
- Code, comments and CLI messages are in English (`npm run guard` checks the globs in `englishOnly` of
  `guard.config.json`). Messages
  start lowercase, have no trailing period, and name the offending value. Tests pin message text, so treat it as
  interface.
- Don't swallow errors. Where a missing file is an expected case, say so in a comment.

**Paths and platforms**

- Build file-system paths with `node:path`. Paths stored in packs or printed by the CLI use `/`.
- Code must behave the same on Windows and macOS; CI runs both.

**Comments**

- Every exported function has a one-line doc comment saying what it is for.
- Comments explain why, not what. No commented-out code.

## Tests

- Tests first: every behaviour change comes with a test that failed before the change.
- Vitest. One behaviour per test; the name states the behaviour.
- Use real files in temporary folders; don't mock the file system.
- Strings that would trip `guard` (sample user paths, tokens, text in other scripts) are assembled at runtime or written
  with `\u` escapes.

## Private data

Never commit absolute user paths, tokens, e-mail addresses, `local.json`, run folders or metrics files. Recorded VN
responses used as test fixtures replace project ids, paths and user names with placeholder values containing the word
`fixture`. `npm run guard` checks this.

## Commits and pull requests

- One concern per pull request. Keep unrelated formatting out of it.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, ...).
- In the description: what changed, why, how you tested it, and for anything that touches VN, the VN version and the
  agent you used. Screenshots or preview frames help for packs and skill changes.
- All checks in [Local setup](#local-setup) pass before you ask for review.

## Reporting bugs

Open an issue with:

- the output of `vn-design --version` and `vn-design doctor`,
- your operating system, VN version and coding agent,
- the pack and the command (or the VN call) that went wrong, with its JSON output,
- what you expected, and a preview frame or screenshot if it is about how the video looks.

Remove private paths, project ids and tokens before you paste anything.

## Security

Do not open a public issue for a security problem. See [SECURITY.md](SECURITY.md).

## What we don't accept

- Runtime dependencies, or a CLI that calls VN, renders video or sends data anywhere.
- Media, fonts or code you do not have the right to redistribute.
- Skill text that promises what VN cannot do, or that spends credits or uploads the user's media without asking.

## Code of conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

VN-Design is licensed under Apache-2.0 (see [LICENSE](LICENSE)). As section 5 of that license says, a contribution you
submit is under the same license unless you state otherwise. A bundled skill keeps its own licence.
