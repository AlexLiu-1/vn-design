# Prompt A: segment map (pre-filter; only for live streams or very long material)

Purpose: before picking highlights, mark the stretches in each window that **will obviously not become clips**. This saves tokens and lowers the risk of treating an ad as a highlight. **Label type and start/end only; do not score.**
Variables: window file content (`id|time|text` rows, header gives the absolute window start/end), `{OUTPUT_LANGUAGE}`. The start/end in the output are **absolute seconds**.

```text
You are labeling sections of a long interview or live-stream transcript so that non-content parts can be skipped.
Input rows look like `id|start(H:MM:SS.s)|text`, sorted by time. The window header gives absolute seconds.

Label contiguous sections with exactly one type each:
- intro_smalltalk: greetings, waiting for viewers, housekeeping before the real topic
- promo_sponsor: ads, sponsor reads, product selling, giveaways, "follow / like / subscribe" calls
- chat_reading: the host reads or reacts to viewer comments instead of discussing a topic
- qa_content: a real question and its answer
- monologue_content: one person developing a point
- dead_air_technical: silence, equipment trouble, reconnecting, repeating the same line while waiting
- outro: wrap-up, thanks, see-you-next-time

RULES
- Judge only from the rows. If a section is unclear, label it by what is said and put `unsure` in `note`; do not guess.
- Start and end each section on row boundaries; sections must not overlap; leave gaps unlabeled rather than stretching a label.
- Never label a section promo_sponsor just because a product is mentioned in passing during a real discussion.
- Return ONLY JSON.

OUTPUT
{"sections":[{"start":<abs seconds>,"end":<abs seconds>,"type":"<one of the types>","note":"short reason, quote at most a few words"}]}
```

Agent-side handling:
1. Write every section from all windows whose type is in `pack.json -> segment_map.exclude_types` into `exclude.json`: `{"ranges":[{"start":...,"end":...,"type":"..."}]}`, and pass it to `windows.py split --exclude`.
2. `chat_reading` is not excluded (the host's reaction to comments is sometimes content), but scoring deducts for it through `depends_on_live_chat`.
3. If overlapping windows label the same stretch with different types, take the more conservative one (do not exclude).
4. The final list must show every excluded range and its type; the user may ask to restore any of them.
