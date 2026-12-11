# Comparing runs with and without vn-design

This folder holds the tasks for one question: does an agent that uses vn-design
make a better VN project, in fewer steps, than the same agent with only the VN
MCP server? The file format is described in
[evals-files.md](../skills/vn-design/references/formats/evals-files.md).

## The two groups

| Group | What the agent has | Prompt |
|---|---|---|
| A, without | the VN MCP server (with its `get_guide`), no vn-design skill, no `vn-design` command | `promptWithout` |
| B, with | the same, plus the vn-design skill and the `vn-design` command | `promptWith` |

Everything else is the same: the agent, the model, the computer, the VN version and
the input files. Use the prompts word for word, and replace `{name}` with the
absolute path of the file named in `inputs`.

## One run

1. Start a **new** session for the run, with the configuration of the group. Paste
   the prompt. Answer only what the agent asks; at each stop, look at the preview
   and say "go on".
2. When the export is done, inspect the exported file with `inspect_media`, write
   `spec.json` (`durationSec`, `width`, `height`, `fps`, `hasAudio`) and run
   `vn-design verify-export --spec spec.json --pack <pack>`. Both groups use it:
   it only reads the file.
3. Go through the pack's `checklist.json` by eye and note which items pass.
   For a case without a pack (E2, a remake), skip `verify-export`: run `vn-design compare video --reference <the reference> --output <the export> --out <folder>` and go through the case's `expected` lines instead.
4. Turn the session into a record (maintainers only):

   ```
   vn-design dev eval-report <session.jsonl> --record run.json \
     --pack city-grid-beat --pack-version <version> --vn-version <version> \
     --with-vn-design false --status done --passed C1,C2,C3 --failed C4
   ```

   `--with-vn-design` is `false` for group A and `true` for group B.
   `--pack` and `--pack-version` are required and must not be empty; for a case
   without a pack (E2) pass `--pack none --pack-version -`. `metrics summary` does
   not group by case, so keep E2 records in their own file (`--file` on
   `metrics add` and `metrics summary`).
   `--since` and `--until` cut a session that holds more than one run.
   Sub-agents' calls and tokens are read from the `subagents` folder next to the
   session file and added to the record.
5. Add it to the metrics file: `vn-design metrics add run.json`.

Run each group at least three times and alternate A and B, so that time of day and
the state of VN do not favour one of them.

## Reading the result

`vn-design metrics summary --format text` prints both groups and a verdict line.
The first release asks for one thing: group B needs fewer steps on average and a
first-time-usable share at least as high as group A (equal is enough; lower is not). If it does not, find where B
spends its extra steps (`vnCallsByTool` in `dev eval-report`) and fix that in the
skills or blocks first; do not change the style pack during the comparison.

Interventions in these records are the messages the person typed, minus the task.
That is not the same count as the stops an agent reports for itself in a normal
production, so do not mix the two kinds of record in one summary.

## First comparison: E1 (city-grid-beat)

Date 2026-11-30. Windows, VN 0.7.0.287. Both groups used the same model (Claude Sonnet) as
Claude Code subagents, three runs each, alternating A1 B1 A2 B2 A3 B3, one photo and one 120 bpm
click track, no credits and no uploads.

| | Group A, without | Group B, with |
|---|---|---|
| VN calls (steps), per run | 27, 19, 35 (average 27.0) | 17, 31, 28 (average 25.3) |
| New tokens (input, cache writes, output), per run | 135k, 102k, 248k (average 161.9k) | 79k, 104k, 101k (average 94.8k) |
| Minutes of agent time, average | 2.3 | 2.7 |
| Interventions, average | 2 | 3 |
| Finished with every acceptance item met | 3 of 3 | 3 of 3 |

`metrics summary` calls this "vn-design is better": group B needed fewer steps on average and its
first-time-usable share is equal, which is the criterion of the first release. Read it with care:

- **The margin is small.** Steps differ by 1.7 on a spread of 17 to 35 within each group. Three runs
  per group cannot tell this from noise.
- **The token gap comes mostly from one run.** Run A3 spent 248k new tokens after VN refused a
  batch call and it added the cells one at a time. Without A3 the averages are 119k and 95k.
- **Cache reads go the other way.** Group B read more cached context (3.5M against 2.8M tokens on
  average) because it made more model turns. If a cache read counts for a tenth of a new token, the
  two groups cost about the same (about 441k against 441k).
- **Both groups met every acceptance item**, so there is no quality gap to measure on this task.
  What differed was consistency: the three B runs built the same structure, the A runs chose
  different beat spacings and fonts.
- **Group B's step count includes checks that the skill adds** (`inspect_media`,
  `get_project_changes`), and the choice of a cell animation, which the pack leaves open (nine
  `set_animation` calls). Group A's prompt asks for neither.
- **Group A's interventions are lower** only because two of its runs merged the "after styling" and
  "before export" stops into one.
- **The runs were driven by subagents.** The person who answered each stop ("go on") was the
  coordinating session, and it exported each project, because the agents' own export calls were
  refused by the permission system. Exports are not counted in either group.
- Beat sync and the look of the fade were judged from the project data and still frames, not by ear
  or in motion.

E2 (the remake of `inputs/eval-native-reference.mp4`) has not been run yet.

## What is published

Only summary numbers, with the date, platform, VN version and model. Session files
and the raw records of each run stay on the maintainer's computer in `evals/runs/`,
which git ignores.

## Reference files

`inputs/eval-native-reference.mp4` (E2) was made for this repository in VN from its own colour clips, texts, a library shape and transitions (CC0, like the rest of the eval inputs).
