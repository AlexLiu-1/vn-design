# Prompt B: stage 2, extract highlights inside one chapter (appended to the scoring module's `selection/scoring/prompts/score-clips.md`)

Usage: first have `chapters.json` (prompt D / `chapters.py merge` / `import_autoclip.py`), then cut chapter windows with `windows.py split-chapters`.
Process **one chapter at a time**: fill the variables of the scoring module's `selection/scoring/prompts/score-clips.md` (`{CATEGORY}` = `interview_live`; the duration variables come from the `interview_live` category after `build_scoring_pack.py` has merged it), then append the block below after its TASK/RULES. The output JSON structure is unchanged, with a few extra keys.
`{CHAPTER_ID}` and `{CHAPTER_TITLE}` come from `chapters.json`; `{PER_CHAPTER_MAX}` comes from `pack.json -> chapters.highlights.per_chapter_max`; `{MIN_SEC}` and `{MAX_SEC}` come from the merged category's durations.

```text
STAGE 2: HIGHLIGHTS INSIDE ONE CHAPTER
- The rows belong to chapter {CHAPTER_ID} ("{CHAPTER_TITLE}"). Pick at most {PER_CHAPTER_MAX} highlights, and ONLY from rows of this chapter. Zero is a valid answer.
- A highlight is a complete unit with a setup AND a payoff. The line the viewer comes for (the payoff) must be INSIDE the pick: never end before it, never start after the setup it needs. Length between {MIN_SEC} and {MAX_SEC} seconds. If the best version is longer, choose the strongest self-contained part; if a title would promise words that fall outside the pick, change the title or the range.
- If the chapter has no highlight, return no candidates and say why: {"candidates":[],"chapter_note":{"chapter_id":"{CHAPTER_ID}","none_reason":"..."}}. Never add a weak pick just to fill the quota.
- Skip greetings, waiting-for-viewers talk, sponsor or product reads, giveaways, "please follow" calls, and dead air. If a pick would contain any of these, shorten it to the real content or drop it.
- Prefer a complete question + answer, or one person finishing one point. A host reading viewer comments is only a pick if the answer stands on its own without the comment being visible; otherwise set depends_on_live_chat=true.
- If this point was already made earlier in the transcript, set repeats_earlier_point=true instead of presenting it as new.
- Do not pick a section only because it is loud or contentious; if the spread comes only from the argument, set controversy_only=true.
- Add to every candidate: "chapter_id":"{CHAPTER_ID}", and flags promo_segment, dead_air_or_technical, depends_on_live_chat, repeats_earlier_point (true/false, honest). Leave sensitive_info_visible out: it is judged later from frames.
- Add "payoff_quote": a short verbatim quote of the row where the point lands. A script checks that it lies inside start..end.
- Add "title_quote": a short verbatim quote from the rows that the title rests on (it must also lie inside start..end). If no quote supports the title, make the title a plain description and set title_quote to "".
- Add "start_text" and "end_text": the verbatim text of the FIRST row and the LAST row you used. A script checks them against the cut points and catches off-by-one rows (using a row's end time as the start, or stopping one row early).
- Boundaries are snapped by a script afterwards; still choose start and end on complete sentences, and never end on the host's next question.
```

Notes:
- `chapter_id` is decided by the script (`chapters.py assign` recomputes it by largest overlap; the model's value is kept as `chapter_id_model`); a candidate that spans chapters is flagged `crosses_chapters`.
- `payoff_quote` and `title_quote` do not enter the `score_select.py` calculation: the first is checked by `snap_boundaries.py` (not inside the clip -> `boundary_complete=false`), the second by `qa_check.py plan`.
- `chapter_note.none_reason` is collected into `chapter_notes` by `windows.py merge-candidates` for use by `chapters.py coverage`; a chapter with neither highlight nor reason is judged MISS.
- A candidate near a window edge may be picked twice by neighbouring windows; de-duplication happens in `windows.py merge-candidates`, do not ask the model to do it.
