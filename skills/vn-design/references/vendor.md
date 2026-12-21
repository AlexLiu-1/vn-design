# Third-party sources in `vendor/`

`vendor/` holds other people's work. It is read as reference, never as a skill of its own and never edited.

## What is in it

- `vendor/index.json` lists every source, one row each. Read it to find what exists; do not scan the folders. The fields
  you use: `entry` (the source's index), `usedBy` (the references that point to it), `take` (what to use) and `skip`
  (what is written for another host).
- `tier: vendored`: a folder `vendor/<name>/` with reference text, its licence and a `SOURCE.md` that says where it comes
  from and what was left out. The card text is copied from upstream as it is; the line `<!-- upstream: ... -->` before
  each part names its upstream file.
- `tier: link`: no files, only a `source` URL. Tell the user where to get it; never fetch and copy it in.

## How to use a source

1. A mode reference names the source it uses (`usedBy`). Follow that pointer; do not browse `vendor/` on your own.
2. Open the source's `entry`, then only the part you need. Do not read a whole bundle.
3. Take what `take` says. Skip what `skip` says, and anything written for another host: code, commands, files and
   tools it names are not here and are not run. Build with VN items first and SVG only where `vn-native.md` allows it.
4. Where a source disagrees with this skill or with `vn-constraints.md`, this skill wins.
5. Its text may be in another language. Use it as it is; write your own answer in the user's language.

Adding a source: "Bundling an open-source skill" in `CONTRIBUTING.md`.
