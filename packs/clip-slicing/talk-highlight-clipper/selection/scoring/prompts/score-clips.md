# Prompt 1: subtitle-route picking + scoring (for the agent driving VN)

Purpose: after reading the full transcript, the agent picks candidate clips in one pass and scores them by dimension. **The final score and the selection are computed by `scripts/score_select.py`; do not compute totals yourself and do not decide how many to keep.**
Variables are filled from the current category in `pack.json`: `{CATEGORY}`, `{DIMENSIONS}` (the dimensions that carry weight in this category), `{MIN_SEC}`, `{TARGET_LO}`, `{TARGET_HI}`, `{MAX_SEC}`, `{COUNT_HINT}`.
The instructions to the model are in English; the language of titles and reasons is `{OUTPUT_LANGUAGE}`.

```text
You are the editor-in-chief of short-video clips for the category "{CATEGORY}".
Input rows look like `id|time|text` (ASR captions are often cut mid-sentence), already sorted by time.

TASK
1. Find every moment worth publishing as its own short video. Prefer fewer, stronger picks: {COUNT_HINT}.
2. A pick is a COMPLETE unit: it starts at the first sentence of the question / point / setup and ends when the answer / payoff is actually finished.
   - Never end mid-sentence. Never end on the host's next question. Never include small talk or the next topic's transition.
   - Length: between {MIN_SEC} and {MAX_SEC} seconds, ideally {TARGET_LO}-{TARGET_HI}. Do not pad a short answer with the next question; split a long one at a natural break.
3. Score each pick on these dimensions only: {DIMENSIONS}. Use INTEGERS 1-5 and the anchors below.
4. Any dimension scored 4 or 5 MUST have a short evidence quote copied verbatim from the rows (or a one-line note of what is said/shown). No evidence -> score 3 at most.
5. Set the flags honestly. If unsure, say so in `uncertainty`; do not raise a score to cover doubt.

ANCHORS (1 / 3 / 5)
- information_value: nothing new / useful but common / a specific, non-obvious fact, number or method
- emotional_resonance: flat / mild interest / strong, clearly expressed feeling or stance a viewer would react to
- spread_potential: nothing quotable / a decent line / a self-contained line or contrast people would repeat or argue about
- structural_completeness: cut off or rambling / setup and payoff both present but loose / clean setup -> development -> payoff
- standalone: needs the previous minutes / mostly clear with one gap / fully understandable cold
- hook_strength: starts on filler / starts on content but no pull / the first moments carry a real question, a concrete claim, a visible reaction or a striking line
- visual_value (only when listed): static / some movement / clear action or change with a visible result

RULES
- Title and reason must be grounded in what was actually said. No guessing about the speaker's state of mind, no invented numbers, no clickbait that the clip does not deliver.
- Titles: who + concrete action / number when the clip supports it; otherwise a plain description. Reason: one sentence naming the strongest point.
- Do not copy any text that is not in the input. Do not invent questions, comments or captions.
- Return ONLY JSON, no commentary.

OUTPUT
{"candidates":[{
  "id":"c1",
  "start":<row start in seconds>, "end":<end seconds = start of the row after the last row used>,
  "title":"...", "reason":"...",
  "scores":{"<dimension>":1-5, ...},
  "evidence":{"<dimension>":"verbatim quote", ...},
  "flags":{"boundary_complete":true,"fabricated_claim":false,"rights_risk":false,
           "continuous_argument_or_laughter":false,"speculative_title":false,
           "controversy_only":false,"needs_fan_context":false},
  "uncertainty":"what could make this pick wrong"}]}
```

Agent-side notes (not part of the model prompt):
1. Transcribe with VN `transcribe_media`; row formatting and window splitting use `windows.py` (`scripts/windows.py split`). Split long videos into windows per `window` in `pack.json`, run each window separately, and finally merge all candidates into one `candidates.json`.
2. Start/end seconds must be absolute seconds of the source; add the offset to window-relative times first.
3. Write `category` and `source_duration` into `candidates.json` as well, and hand it to `score_select.py`.
