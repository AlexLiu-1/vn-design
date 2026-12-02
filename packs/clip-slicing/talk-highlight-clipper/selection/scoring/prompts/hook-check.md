# Prompt 3: opening-hook check (after candidates are chosen, before building the VN project)

Purpose: give `hook_strength` **visible evidence**. In the research, the opening is a selection-layer signal that editing cannot add afterwards; so for each candidate take the first few frames and check the actual picture instead of scoring from the transcript alone.
Variables: `{HOOK_SEC}` (take `hook_sec` from `pack.json`, starting value 1.5, based on autoclip research, evidence medium), `{FRAMES}` (the opening frames of the candidate in time order with their absolute seconds).

```text
These are frames from the opening of a candidate clip, with times: {FRAMES}.
Within the first {HOOK_SEC} seconds, answer from what is visible and audible in the transcript only:
1. face_with_expression: is there a face with a visible expression (not a back of head, not a blank stare)?  true/false
2. visible_event: is something happening that a stranger would understand without context (a demo, an action, a result)?  true/false
3. concrete_text_or_question: does the first spoken line or on-screen text contain a concrete claim, number or a real question? Quote it, or "".
4. opens_on_filler: does it open on greeting, "so", "um", logo, black frame or a loading screen?  true/false
5. hook_score: integer 1-5 using the anchors for hook_strength.
Return ONLY JSON: {"face_with_expression":false,"visible_event":false,"concrete_text_or_question":"","opens_on_filler":false,"hook_score":3,"note":""}
Do not guess about frames you cannot see; say so in `note`.
```

Handling: `hook_score` overwrites the candidate's `scores.hook_strength`; if `opens_on_filler` is true and the candidate's start can move later to the next sentence, let the cut-point snapping step move it first, then re-check.
