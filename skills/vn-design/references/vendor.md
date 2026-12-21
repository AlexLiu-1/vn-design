# Third-party sources in `vendor/`

`vendor/` holds other people's work. It is read as reference, never as a skill of its own and never edited.

## What is in it

- `vendor/index.json` lists every source, one row each: `name`, `tier`, `license`, `entry`, `usedBy`, `take`, `skip`.
  Read it to find what exists; do not scan the folders.
- `tier: vendored`: a folder `vendor/<name>/` with the reference material we took from the upstream repository, in its
  own language, its own licence file and a `SOURCE.md` (`Source:`, `License:`, `Commit:`, `Changes:`). We regroup it into
  a few bundle files and write an `index.md` that says where each card is; the card text itself is copied as it is, and a
  line `<!-- upstream: <path> -->` before each part names its upstream file. `SOURCE.md` lists what came from where and
  what was left out (code, assets and anything that needs upstream's own tools).
- `tier: link`: no files, only a `source` URL. Used where we may not redistribute it. Tell the user where to get it;
  never fetch and copy it in.

## How to use a source

1. A mode reference names the source it uses (`usedBy` in the row). Follow that pointer; do not browse `vendor/` on
   your own.
2. Open the source's `entry` (its index), then only the one file you need. Do not read the whole folder.
3. Take what the row says in `take`. Skip what `skip` says, and anything written for another host.
4. VN is the host here. Canvas, browser or export code in a source is not run; its notes on its own workflow do not
   apply. Build with VN items first and SVG only where `vn-native.md` allows it.
5. Where a source disagrees with this skill or with `vn-constraints.md`, this skill wins.
6. Its text may be in another language. Use it as it is; write your own answer in the user's language.

## Adding a source

See "Bundling an open-source skill" in `CONTRIBUTING.md`. The rows and folders are checked by `vn-design guard`.
