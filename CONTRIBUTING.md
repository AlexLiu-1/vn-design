# Contributing to vn-design

Thanks for your interest. The project is pre-alpha, so interfaces change often;
open an issue before starting large work.

## Setup

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run guard
```

`npm run format` applies the formatter and safe lint fixes.

Node.js 22 or later is required. Runtime dependencies are not allowed: the
published package must work with Node alone. Development tools go in
`devDependencies`.

## Rules

- **English only** in everything committed: code, comments, docs, skills, CLI
  messages, commit messages. The one exception is a style pack under `packs/`,
  which may be written in any language. `npm run guard` fails on text in
  another language anywhere else (`languageAllow` in `guard.config.json`).
- **Tests first.** Every behavior change comes with a test that failed before
  the change.
- **No private data.** Never commit absolute user paths, tokens, e-mail
  addresses, `local.json`, run folders or metrics files. Recorded VN responses
  used as test fixtures must replace project ids, paths and user names with
  placeholder values containing the word `fixture`. `npm run guard` checks this.
- **The CLI never calls VN.** Commands compute from local files only; the agent
  makes every VN MCP call.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).

## Code style

[Biome](https://biomejs.dev/) formats and lints the code (`biome.json`): 2-space
indent, double quotes, semicolons, trailing commas, 120-column lines. CI fails on
any Biome diagnostic. The rules below are not all machine-checked; reviewers
apply them.

**Modules**

- TypeScript in strict mode, ES modules. Relative imports end in `.js`; Node
  built-ins use the `node:` prefix; types are imported with `import type`.
- Named exports only, no default exports.
- No runtime dependencies. A new dev dependency needs a reason in the pull request.

**Names**

- Files: lowercase kebab-case (`pack-files.md`, `check/data.ts`).
- Functions and variables: `camelCase`. Types and interfaces: `PascalCase`.
  Fixed module-level values: `UPPER_SNAKE_CASE`.
- JSON stored in a pack follows the spec and uses `snake_case`
  (`spec_version`). JSON printed by the CLI uses `camelCase` (`specVersion`).
- Check rule ids are `area.snake_case` (`asset.outside_pack`) and never change
  once released.

**Structure**

- One responsibility per file; keep functions small and pure where possible.
- Side effects (files, processes, environment, output) go through explicit
  paths or the `Io` interface, so tests control them. No global state besides
  the command registry.
- Commands return a `CommandResult`; nothing writes to stdout or stderr directly.

**Errors and messages**

- A mistake by the caller (bad option, missing folder, invalid input file)
  throws `UsageError` and exits with code 2. A failed check is data (a
  `Problem` with a rule id), not an exception.
- Messages are English, start lowercase, have no trailing period, and name the
  offending value. Tests pin message text, so treat it as interface.
- Don't swallow errors. Where a missing file is an expected case, say so in a
  comment.

**Paths and platforms**

- Build file-system paths with `node:path`. Paths stored in packs or printed by
  the CLI use `/`.
- Code must behave the same on Windows and macOS; CI runs both.

**Comments**

- Every exported function has a one-line doc comment saying what it is for.
- Comments explain why, not what. No commented-out code.

**Tests**

- Vitest. One behavior per test; the name states the behavior.
- Use real files in temporary folders; don't mock the file system.
- Strings that would trip `guard` (sample user paths, tokens, CJK text) are
  assembled at runtime or written with `\u` escapes.

## Style packs

Sample packs under `packs/` must pass `vn-design pack check --public`, and every
asset must name its origin and license. Only add media you have the right to
redistribute.
