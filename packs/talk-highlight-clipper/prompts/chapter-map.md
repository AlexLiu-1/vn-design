# Prompt D: chapter map (first step of the chapter-first mode)

Purpose: split a long interview or live stream into **time-ordered chapters that cover the whole video** (one topic each). The chapters serve two later steps:
1. Each chapter is a **search window for highlights** (`windows.py split-chapters`), smaller and more on-topic than a 60-minute window.
2. Chapter title, theme and one-sentence summary are the **raw material for collection clustering** (prompt E).

The idea comes from AutoClip's two-step "outline, then time points" (coverage first, cut at topic boundaries, merge anything too short), done here in one pass and **without scoring or picking highlights**.
If you have an AutoClip project you can skip this prompt and read its result with `import_autoclip.py` (optional bridge; its chapters are usually long and titles may be missing, see `docs/autoclip-analysis.md`).

Variables: window file content (`id|time|text`, header gives the absolute window start/end), `{CHAPTER_MIN_SEC}`, `{CHAPTER_TARGET_SEC}` (a range), `{CHAPTER_MAX_SEC}`, `{OUTPUT_LANGUAGE}`. All of them come from `pack.json -> chapters`; **do not hard-code numbers in the prompt**.

```text
You are splitting a long interview or live-stream transcript into consecutive chapters (one topic each).
Input rows look like `id|start(H:MM:SS.s)|text`, sorted by time. The header gives absolute seconds.

TASK
Cover the whole window with chapters. Each chapter is one self-contained topic: one story, one answer, one argument.

RULES
- Coverage first: every stretch of real content belongs to some chapter; do not skip the opening or the ending.
  Greetings, ads, giveaways, reading comments and dead air may be left out (leave a gap) - never stretch a chapter over them.
- Cut where the topic changes (a new question, a new story, an explicit switch such as "next ..." / "by the way ..."),
  at a row boundary. Never cut in the middle of a story or an argument.
- Length: each chapter should be about {CHAPTER_TARGET_SEC} long, never shorter than {CHAPTER_MIN_SEC} (merge it into
  the neighbour it belongs with) and never longer than {CHAPTER_MAX_SEC} (split at the best inner topic change).
- Every stretch you leave out must be listed in `skipped` with a short reason (greeting, sponsor read, giveaway, reading
  comments, dead air, goodbye). A stretch that is neither in a chapter nor in `skipped` counts as a coverage hole.
- Opening teaser: if the opening is a montage of lines that are spoken in full later in the transcript, make it its own
  chapter with "teaser_repeat": true. It is not searched for highlights; the full version later is the real content.
- Judge only from the rows. No outside knowledge, no guessing at what the speaker "really means".
- Names: copy a person's name the way most rows spell it; if rows disagree, use the majority spelling and add the other
  spellings to `name_variants`.
- Do NOT score, rank or pick highlights here.

FOR EACH CHAPTER GIVE
- start, end: ABSOLUTE seconds (the first row's start, the last row's end)
- title: a plain description in {OUTPUT_LANGUAGE}, no hype words, no claim that the rows do not support
- summary: one sentence
- theme: one to three words for what the chapter is about (taken from the rows, not from a preset list)
- subtopics: two to four short phrases
- first_text / last_text: the verbatim text of the first and the last row used (a script checks them)
- name_variants: [] unless rows disagree on a name
- teaser_repeat: false unless the rule above applies

Return ONLY JSON.

OUTPUT
{"chapters":[{"start":<abs seconds>,"end":<abs seconds>,"title":"...","summary":"...","theme":"...",
 "subtopics":["..."],"first_text":"...","last_text":"...","name_variants":[],"teaser_repeat":false}],
 "skipped":[{"start":<abs seconds>,"end":<abs seconds>,"reason":"..."}]}
```

Agent-side handling:
1. One JSON per window. When merging, sort by `start`; where windows overlap, a chapter belongs to the window that contains its midpoint. Do not ask the model to de-duplicate.
2. Merge into `chapters.json` with `python3 -I scripts/chapters.py merge ch_w1.json ch_w2.json --srt master.srt --pack pack.json --out chapters.json`. Optionally add `--silences silences.json`, where `silences.json` is a VN `analyze_audio(include:["silence"])` result saved as-is. The script handles window overlap, snaps boundaries to cue boundaries (preferring real pauses), closes small gaps, merges chapters that are too short and lists every gap (a long gap with no reason in `skipped` is marked NEEDS REVIEW). `id` values are numbered by time (`ch1...`).
3. Read the script output: `tiled` (share of the video covered by chapters), the gap list, and `WARN first_text/last_text` for chapters whose text does not match the transcript; send those back for a redo.
4. Multiple spellings of a person's name should already be unified on the SRT with `windows.py fix-names` before chapters are made (flow.md section B). If you still see several spellings here, read them as the unified standard spelling and list the missed variants for the user.
