# Prompts

This pack is a clip-slicing pack, so its prompt groups follow the clipping stages instead of the five video-style groups. The prompts are meant for the agent that drives VN. Each one lives in its own file so it can be pasted on its own. None of them contains a hard-coded duration: durations come from `pack.json`.

| # | Group | File | Stage (see `flow.md`) | Input | Output |
|---|---|---|---|---|---|
| 1 | Pre-filter (optional, very long live streams) | [prompts/segment-map.md](prompts/segment-map.md) | 4 | master SRT window | `exclude.json`: greetings, ads, chat reading, dead air, outro |
| 2 | Chapter map | [prompts/chapter-map.md](prompts/chapter-map.md) | 5 | SRT window | chapter JSON with a reason for every skipped gap |
| 3 | Highlight selection (live addendum) | [prompts/select-live-addendum.md](prompts/select-live-addendum.md) | 6 | one chapter window | 0-2 candidates per chapter with `payoff_quote`, `start_text`, `end_text`, `title_quote`, or a `none_reason` |
| 4 | Title and copy | [prompts/title-copy.md](prompts/title-copy.md) | 13 | selected clips | two-row title grounded in a quote, optional post copy |
| 5 | Collections (optional) | [prompts/collection-cluster.md](prompts/collection-cluster.md) | 13 | selected clips | 2-5 clips per theme, or zero collections |

Scoring and hook prompts live in the vendored scoring module: [selection/scoring/prompts/score-clips.md](selection/scoring/prompts/score-clips.md) (highlight scoring, used together with group 3) and [selection/scoring/prompts/hook-check.md](selection/scoring/prompts/hook-check.md) (opening check, stage 11).

## Rules shared by every prompt
1. Quote, never invent: every claim in a title or reason must be findable word for word inside the clip (`title_quote`), and the payoff (`payoff_quote`) must be inside the clip.
2. Report times as absolute source seconds; a pick stays inside one chapter.
3. Return nothing rather than pad: a chapter without a credible highlight returns a `none_reason`.
4. Use the unified spelling from `master.fixed.srt` for people, brands and terms; list any variant you still see for the user instead of changing it.
5. Do not invent a question card, a live badge or urgency wording.
