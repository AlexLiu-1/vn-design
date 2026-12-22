# Through the Year - Year-in-Review Mini-Vlog Style Replication Pack v2.2

<p align="center"><img src="cover.gif" alt="The first 20 seconds of a year-in-review mini-vlog built only from VN colour blocks: a year knockout rolls to 2026 and zooms through the digits, a serif title card says And with that the 2026 season comes to an end, then colour blocks cut every 0.3 seconds under four corner labels" width="480"></p>

<sub>The cover is the first 20 s of a video built with this pack from VN's own colour blocks only (no footage, no photos), exported from VN.</sub>

Build a roughly 36-second year-in-review mini-vlog in VN: **year knockout roll-in opening -> zoom "through" the digits into the picture -> title card + narration -> fast cuts on the beat -> fade to black.**

**Pack name**: `through-the-year-recap` (kind `video-style`).

**Where to start**: `style-card.md` (the main document; it describes only the approach finally adopted). It opens with a block of instructions you can paste straight to the agent; section 0.4 says which parts are the core style and which can be changed.

## Files
| File | Contents |
|---|---|
| `style-card.md` | **Main document**: opening instructions -> core / adjustable parameters -> preflight -> rules -> what VN cannot do and the workarounds -> step-by-step flow -> self-check list -> pitfalls |
| `style-params.json` | Machine-readable parameters (timeline, zoom keyframes, title text list, fade to black, audio, footage handling, check thresholds) |
| `assets/` | Matte videos and images (below) |
| `tools/` | Scripts (below) |

## assets/
| File | Use |
|---|---|
| `year-roll-matte-2021-2026-poppins.mp4` | Rolling-year matte video (0.1-2.5 s) |
| `year-matte-2026-poppins.png` | Static matte, first zoom stage (2.5-4.7 s) |
| `year-matte-zoomB-poppins.png` | Second zoom stage matte (4.7-5.2 s), pre-rendered at 4.662x |

## tools/
| Script | What it does | Notes |
|---|---|---|
| `check_export.sh <export.mp4> [ffmpeg]` | **Post-export self-check**: duration/streams, whether the ending really is black (including 4 px edge strips), whether the intro mattes cover the picture on every frame (0.1-4.0 s), abrupt changes in the zoom window (3-6.5 s), loudness | needs an ffmpeg with the `scene` and `ebur128` filters |
| `beat_cut_check.js <audio.raw> <cuts.json>` | **Beat check**: music tempo, whether the cuts sit on the beat, lag and drift | needs node; usage is in the header comment |
| `lib.sh` | Shared helpers for the shell scripts (finds ffmpeg, picks the H.264 encoder, builds the clip index) | sourced, not run |
| `thumbs.sh` | One numbered thumbnail per source clip + the index list (`chrono.txt`, `list.txt`) | `SRC=<folder> [WORK=./work] [FF=...]` |
| `make_sheets.js` | Numbered contact sheets from the thumbnails | `--th-dir <thumbs> --out-dir <sheets>`; needs Node and ffmpeg |
| `make_slices.sh` | Landscape footage: cut 1080p / 30 fps / silent slices | `SRC=<folder> OPEN=<idx> END=<idx> MOMENTS="<idx list>" [OUT=./recap-slices]`; `LIST=1` prints the index list |
| `make_child_slices.sh` | Portrait footage: same, with a blurred background composited in | same variables as `make_slices.sh` |
| `gen.js` | Builds the `add_clips` lists (4 batches of at most 16) for both slice scripts | `node gen.js <slices-folder> <idx list> [--period 0.3859]` |
| `scan_photos.js` -> `sort_photos.js` -> `photo_sheets.js` -> `make_photo_composites.js` | Photos: read EXIF and size -> sort by capture date -> numbered contact sheets -> 1920x1080 composites | run in this order; usage is in each script's header; the first two need only Node, the others also ffmpeg |
| `make_roll.js` | Renders the rolling-year frame sequence (encode with ffmpeg afterwards) | when changing year/font; `--out-dir <folder> --font <.ttf>` |
| `make_matte.js` | Renders the static year matte | when changing year/font; `--out <png> --font <.ttf> [--text 2026]` |
| `make_zoom_matte.js` | Renders the second-stage zoom matte | when changing year/font; `--out <png> --font <.ttf> --px 0.58 --py 0.70 --s 4.66203` |
| `scan_matte.js <matte.png>` | Measures the base bar of the third digit on a matte image (the zoom point) | must be re-measured after changing font or year |
| `selftest.js` | **Self-test of the Node tools**: runs every one of them end to end in a temporary folder and checks the results | `node tools/selftest.js [--font <.ttf>]`; run it first on a new machine; it skips what lacks a font or ffmpeg |
| `lib/`, `package.json` | Helpers of the Node tools (PNG reader and writer, TrueType reader, path fill, ffmpeg and EXIF helpers); `package.json` marks the folder as CommonJS so the tools also run inside a clone of the vn-design repository | not run directly |

**No script contains a machine-specific path.** The shell scripts take folders from environment variables (`SRC`, `WORK`, `OUT`, `FF`) and find `ffmpeg` on PATH; the Node tools take every path as a parameter, and the matte scripts require `--font` (a bold geometric TrueType `.ttf` such as Poppins ExtraBold; the font is not included, and `.otf` files with CFF outlines are not supported). Use bash-style paths in the shell scripts (`/c/<your-folder>/clips`, no backslashes).

**Test status**
- Windows 10 with Git Bash and ffmpeg from CapCut 9.5 (the earlier build): the shell scripts and `gen.js` were run for real: `thumbs.sh` and `make_slices.sh` on 41 real landscape clips, `make_child_slices.sh` on synthetic portrait clips with dated file names, `check_export.sh` on a real export, `gen.js` with and without `--period` and with missing slices. Error messages for a missing ffmpeg, SRC or index were checked.
- The matte, roll, sheet and photo tools were **ported from PowerShell (System.Drawing) to Node** so that they run on Windows and macOS. They were run on macOS (Node 25, Homebrew ffmpeg) with Arial Bold as the test font: `node tools/selftest.js` passes all 13 checks, and the matte, the zoom matte, roll frames, contact sheets and composites (EXIF orientation 3, 6 and 8, big-endian and little-endian EXIF) were also looked at. The last roll frame is identical to the static matte.
- Not tested: the Node tools on Windows (run `node tools/selftest.js` there first); a render with Poppins ExtraBold; whether the new text layout equals the old GDI+ output to the pixel (the outlines and advance widths come from the font file, without kerning, so re-measure the zoom point with `scan_matte.js` after switching); the shell scripts on macOS and the `libx264` branch of the encoder selection.

## Platform notes (Windows / macOS)
**Windows**
- The Node tools need no PowerShell and no execution policy change: run them as `node tools/make_matte.js ...` from any shell.
- The `.sh` scripts need bash (Git for Windows / "Git Bash" works). Run them from Git Bash with bash-style paths (`/c/<your-folder>/clips`, no backslashes).
- Any normal ffmpeg build works. The encoder is chosen automatically (`libx264`, else `h264_mf`, which needs Windows Media Foundation).

**macOS**
- The shell scripts, `gen.js`, `beat_cut_check.js` and `sort_photos.js` use only standard tools and were written for the macOS default bash 3.2 and BSD tools (no `mapfile`, no `od -w`), but **have not been run on a Mac**. Install ffmpeg and Node.js (for example `brew install ffmpeg node`).
- The Node tools (`make_matte`, `make_roll`, `make_zoom_matte`, `scan_matte`, `make_sheets`, `scan_photos`, `photo_sheets`, `make_photo_composites`, `selftest`) run on macOS as they are; only ffmpeg (`brew install ffmpeg`) is needed for the sheet and photo ones. Run `node tools/selftest.js` to check them on your machine.
- Narration: the guide uses the Windows voice (Zira). On a Mac use VN's `generate_tts` (needs sign-in and credits, ask the user first), or try `say -o narration.aiff "text"` and `ffmpeg -i narration.aiff narration.wav` (not tested).
- This pack was measured and built with VN for Windows (0.6.4.282); VN for Mac has **not** been checked.

## Requirements
Windows or macOS, VN (MCP tools connected), bash (Git Bash on Windows) for the shell tools, ffmpeg with `scene`/`ebur128` filters and an H.264 encoder (`libx264` or `h264_mf`), node, your own font file (Poppins ExtraBold or similar), and a licensed piece of music.

## Notes
- This pack borrows only the structure, rhythm and layout of the sample; it contains none of the sample's footage, audio or narration recording. The main document keeps the sample's title and narration lines as examples; all of them can be replaced with your own text.
- Use music you are licensed to use; the VN music library's license field may be empty and you have to confirm it yourself. For footage that shows other people (especially minors) see section 8 of the main document.

## Status (honest version)

- Version 2.2: the PowerShell tools (matte, roll, contact sheets, photo scan, sheets and composites) were replaced by Node tools that run on Windows and macOS; `node tools/selftest.js` checks them. See `tools/` above.- **Colour-block and photo builds (VN 1.8.0 MCP on macOS, 2026-12-11)**: the whole video was also built with VN colour blocks for every picture (60+ `add_clips` colour clips), then again with 29 photos (each used two or three times, with different crops). Both were exported and passed `tools/check_export.sh` (black ending, covered intro edges, no jump at 4.7-5.3 s). What did not go well: the 98 BPM track used was cut every 0.3 s and did not lock to the beat (20 of 74 cuts within 50 ms of an onset), and the exported loudness was -15.2 LUFS with the peak at -0.6 dBFS. On this VN `set_keyframes` refused a y below 0, so the second half of the first zoom needs a third matte pre-zoomed 3x (see the pitfalls in `style-card.md`). No human listening check.
- Only 1 sample; 3 complete builds (41 landscape stock clips, 316 portrait family videos, 137 child growth photos), and a 4th run on the stock footage that followed the pack as written (export checked, one export). The exports were checked with the scripts above.
- **No human listening check** of the narration and mix; 9:16 is **unverified**; the zoom limit (about 8.4x) is an inference.
- Title cards and corner labels are VN text (the copy can be edited directly); the font size and position were measured on a black test project and checked in exports. The year inside the knockout opening is still a matte graphic, not text. "2026" uses Lora-Regular (the original PNG used Times New Roman, which is not in the VN font library).
- The sample's fast cuts were measured to follow the beat. Beat rule: **the cut point sits on the beat, at most 1 frame early**, beat markers are written at the cut positions, and the median lag from cut to onset measured on the export should be 0-33 ms. The photo project was aligned to this (median 20 ms) and so was the 4th stock-footage run (median 30 ms); the first stock-footage project uses the old arrangement (about 2 frames early); the portrait family-video project is not beat-locked.


---

## Spec v2 additions

This copy follows the style-pack spec v2 where that did not conflict with the existing pack. Compared with the earlier version of this pack: the pack folder and the main files were renamed to the spec names (`style-card.md`, `style-params.json`, version number moved into `manifest.json`), the status words in the VN capability table were changed to supported / approximate / impossible / untested, and the files below were added. Rules and measured values are unchanged.

New files:
| File | What it is |
|---|---|
| `manifest.json` | v2 manifest: kind, `vn` block (Pro, credits, uploads), `inputs` you replace, rights legend, file index |
| `source/source.json` | The sample's facts and the copyright note (the sample itself is not included) |
| `tokens/tokens.json` | Colours, fonts, type scale and positions, independent of output format |
| `prompts.md` | Agent prompts for building this style in VN, plus the human-in-the-loop rules |

### Cost and privacy statement
- Pro resources: none needed (built on a non-Pro, signed-in account).
- Credits: none by default; the optional cloud narration (generate_tts) costs 0.008 credit per character.
- Uploads: detect_beats on the first detection of the user's own music; the optional cloud narration. Footage with other people (especially minors) is processed locally only.
- CawCut: not used; this pack is complete without it.
- Verified: VN 0.6.4.282 (Windows), 2026-11-26; four builds; narration and mix not listened to.

### Metrics (spec section 9)
Similarity, first-pass rate, cost per video, number of human interventions: no baseline collected yet.
