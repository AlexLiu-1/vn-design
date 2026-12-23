# Prompts

Variables use {VARIABLE}. If VN cannot make something, say so; do not fake it.

## Confirm the theme
"Ask for: topic in one sentence, audience, brand name, number of swings (4 to 8), devices (desktop only or desktop plus phone), a dark page or not, language, and the voice route (VN voice, which spends credits, or the user's own recording, which is free). Repeat the choices back in a short table and wait for a yes."

## Write the script
"Write {COUNT} swings for the topic {TOPIC} for {AUDIENCE}. For each swing give: a spoken line of at most 8 words in {LANGUAGE}; a before headline and an after headline, each two lines of at most 14 characters, in capitals; a page colour from {COLOUR_TOKENS} for each; a short footer line. Make each after headline answer or turn the before headline. Alternate light and dark pages only if the user asked for a dark page. Output script.json in the format of workflow/production-flow.md. Do not reuse words from any reference video."

## Quote the voice
"Add up the characters of all spoken lines, multiply by the voice's price per character, and tell the user the credits and their balance. Say the text is sent to VN's server. Do not call generate_tts until the user says yes. Repeat for cloud word times once the voice exists."

## Storyboard table
"Run the engine's storyboard command and show a table: swing id, start, end, direction, before colour, after colour, headline. Ask the user to approve or to shorten a line when a swing is under 0.9 s."

## Sound
"Use VN's own sound effects: a whoosh at each swing start and a click at each cut. Keep them 15 to 20 dB under the voice. Say which ids you used."

## Build
"Build the scaffold from layout.json, then each swing's items, set the masks first and the keyframes after, from geometry.json (at most 50 keyframes per call). After each swing, preview the middle of the sweep and compare the wipe edge with the rope."

## Check
"At t0, the middle, sweepEnd and 0.05 s either side of every colour cut: is the rope the same length, is the logo inside the window, is the wipe edge on the rope, are all four corners round with the backdrop showing? Zoom on each corner. List what is not right and fix it before showing the user."

## Export
"After the user's yes, export at 1080, inspect the file, measure loudness, and tell the user what was checked and what was not."
