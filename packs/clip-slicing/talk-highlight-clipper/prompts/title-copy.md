# Prompt C: title (after selection, before building the project; drafts only)

Purpose: write a two-row title draft for each selected clip, each with a checkable verbatim basis. **No publishing copy and no hashtags** (publishing is out of scope for this pack).
Variables: `{TRANSCRIPT}` (the clip's transcript, sentence by sentence), `{ROW1_MAX}`, `{ROW2_MAX}` (from `pack.json -> title.row1/row2.max_chars`), `{OUTPUT_LANGUAGE}`.

```text
Write a two-row title for one short clip. Use only what is said in the transcript below.

{TRANSCRIPT}

ROWS
- Row 1: a setup or a short quote, at most {ROW1_MAX} characters.
- Row 2: who + the concrete thing they said or did, or a number that is in the transcript, at most {ROW2_MAX} characters.

RULES
- Every claim must be supported by a verbatim quote from the transcript. Return that quote as title_quote.
- Do not guess the speaker's feelings or motives. Do not add numbers, names or facts that are not in the transcript.
- No urgency labels (BREAKING, JUST IN, LIVE), no questions the speaker did not ask, no clickbait the clip does not deliver.
- If the speaker is not named in the transcript, describe the role as said ("the host", "the guest") or leave the name out.
- If nothing in the transcript supports a title, return empty rows and an empty title_quote.
- Output language: {OUTPUT_LANGUAGE}. Return ONLY JSON.

OUTPUT
{"title_rows":["row 1","row 2"],"title_quote":"verbatim quote from the transcript","uncertainty":"what could make this title wrong"}
```

Agent-side handling:
1. Write the returned `title_rows` and `title_quote` back onto the clip's candidate (used by `build_plan.py --candidates`).
2. `qa_check.py plan` checks row length and that `title_quote` exists verbatim; if it fails, drop the title and **do not rewrite the quote to make it pass**.
3. No title by default; use one only when the user explicitly asks for titles. When adding a title use `add_text(type:"title")`, with a real newline for the line break.
