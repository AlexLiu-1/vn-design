# Prompts: science-explainer

## 1. The script

Ask the user for the outline: the idea to explain and the steps. If they have no script, write one: a heading for
each step (`# Title`, a few words that say the point) and one to four plain sentences for each page, to be read
aloud. Write numbers and symbols as they are said. Show the script and let the user change it before anything is
timed: it is the one thing the video follows.

## 2. The narration

Ask whether the user will record it. With a recording, `analyze timing` needs the sentences of
`explain sentences`. Without one, the narration is VN's voice: the plan lists the quote and the upload of the
text, and the user agrees before it runs. Put the whole text on one line, with no line breaks.

## 3. Pictures

Ask for a picture only for a page that needs one: the narration points at something. A page without a picture is
a colour card, and that is fine. Never invent a chart or a formula; VN has none.

## 4. Choosing the voice and the font

Search VN's voices (`search_resources` kind `tts_voice`) and fonts only when they are needed. Pick one that fits,
tell the user which, and use it for this run; record the ids in `reusable/vn-presets.json` only if they agree.

## 5. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the project in VN. Say what is next. Do
not continue until the user says so, unless they asked to run through without stops (see the working rules in `skills/vn-design/references/vn-constraints.md`).

## 6. When VN cannot do something

Say so plainly and offer the alternative from the style card: a transition between pages instead of an animation inside a page,
the user's own picture instead of a chart.
