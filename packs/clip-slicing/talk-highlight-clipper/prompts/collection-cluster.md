# Prompt E: collection clustering (after selection, scoring and snapping)

Purpose: from the **already selected** highlights (or chapters), find collections that can be watched back to back. AutoClip does "keyword pre-clustering plus one LLM call"; in testing it had three problems, and this prompt avoids each:
- Its preset theme list is about live streams and finance (investing, live interaction, cultural differences...), so interview content misses it and gets forced into "emotions and relationships"; **the collection summary no longer matches the content**.
- When clustering fails it falls back to a "highest scoring clips" collection, which is a leaderboard, not a theme collection.
- The prompt says 2-5 collections while the default cap in code is 10; the two places disagree.

This prompt: themes are taken **only from the clip content**; **zero collections is a valid answer**; the count cap is defined in one place only, `pack.json -> collections.rules`.
Variables: the clip list (below), `{MIN_CLIPS}`, `{MAX_CLIPS}`, `{TITLE_MAX_CHARS}`, `{SUMMARY_MAX_CHARS}`, `{TOTAL_MAX_SEC}`, `{OUTPUT_LANGUAGE}`.

Input (one JSON line per clip, from the selected rows of `result.json` plus title/reason/theme):
`{"id","title","summary","theme","start","end","duration","score","standalone"}`

```text
You are grouping short video clips from ONE interview into collections that a viewer would happily watch back to back.

RULES
- A collection has {MIN_CLIPS} to {MAX_CLIPS} clips that share ONE theme or ONE story line. If you cannot say the shared
  theme in a single plain sentence that every clip supports, they do not belong together.
- Derive themes only from the clips' own titles, summaries and themes. Do not use a preset topic list and do not invent a topic.
- Return ZERO collections if no group is clean. Do not pad, do not build a "top scored clips" collection, do not force a leftover clip into a group.
- Use each clip in at most one collection.
- Order: chronological (source time) by default. Use a different order only if it makes a clearer arc
  (setup, development, payoff) and state it in order_reason; otherwise leave order_reason empty.
- Total length of a collection must stay within {TOTAL_MAX_SEC}.
- Title: at most {TITLE_MAX_CHARS} characters, plain, says what the collection is about. Summary: at most
  {SUMMARY_MAX_CHARS} characters, says what the viewer gets. Both must be supported by the clips; no hype words, no
  claim about feelings or motives that the clips do not state.
- Add title_quote: a short verbatim line from one of the clips that the title rests on, or "" if the title is a plain description.

Return ONLY JSON.

OUTPUT
{"collections":[{"id":"k1","title":"...","summary":"...","theme":"...","clips":["c2","c5"],"order_reason":"","title_quote":""}],
 "left_out":[{"id":"c3","reason":"no clip shares its theme"}]}
```

Agent-side handling:
1. Save the output as `collections.json` and run `build_collections.py` (it validates count, unknown ids, overlap, duplicates, length, order, reuse). **A collection that fails validation does not enter the plan**; it is listed under `rejected`. Send it back for a redo; do not hand-edit it into passing.
2. Show `left_out` to the user as well; zero collections is a normal result.
3. Ask the user to confirm that each collection's theme holds: the script checks structure only, not content.
4. A claim in a collection title must be findable verbatim in `title_quote` or in the clip text, the same rule as single-clip titles in `qa_check.py plan`.
