# Comparing runs with and without vn-design

This folder holds the tasks for one question: does an agent that uses vn-design
make a better VN project, in fewer steps, than the same agent with only the VN
MCP server? The file format is described in
[docs/formats/evals-files.md](../docs/formats/evals-files.md).

## The two groups

| Group | What the agent has | Prompt |
|---|---|---|
| A, without | the VN MCP server (with its `get_guide`), none of the vn-design skills, no `vn-design` command | `promptWithout` |
| B, with | the same, plus the three vn-design skills and the `vn-design` command | `promptWith` |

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
4. Turn the session into a record (maintainers only):

   ```
   vn-design dev eval-report <session.jsonl> --record run.json \
     --pack city-grid-beat --pack-version 0.2 --vn-version <version> \
     --with-vn-design false --status done --passed C1,C2,C3 --failed C4
   ```

   `--with-vn-design` is `false` for group A and `true` for group B.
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

## What is published

Only summary numbers, with the date, platform, VN version and model. Session files
and the raw records of each run stay on the maintainer's computer in `evals/runs/`,
which git ignores.
