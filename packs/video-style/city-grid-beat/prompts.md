# Prompts: city-grid-beat

## 1. Choosing the music

Only when the user brings no music of their own: search VN's music library
(`search_resources` kind `music`) for `{MOOD}` music with a steady, clear beat
between 100 and 130 BPM, at least 12 seconds long, free (not Pro). Show the user
the three best tracks with title, artist and license, and let them choose. With
their consent, record the chosen `id` in `reusable/vn-presets.json` as `music`.

## 2. Choosing the cell animation

Search `search_resources` kind `clip_animation`, slot `in`, for a short, clean
entrance (a quick zoom-in or fade). Avoid bounces and spins: the grid must read as
one photo. This is a low-stakes choice: pick the best fit (a plain fade is a safe
default), tell the user which one you picked, and use it for this run; they can
change it at the next stop. Record both the `id` and the `tool_value`
search_resources returns as `cell_in` (set_animation takes the `tool_value`) in
`reusable/vn-presets.json` only if the user agrees.

## 3. Title

Write the title the user gave, unchanged. If it is longer than 20 characters, ask
the user to shorten it; do not shorten it yourself.

## 4. Checkpoints

At each checkpoint, show the preview frames and ask the user to look at the
project in VN. Say what is next. Do not continue until the user says so, unless
they asked to run through without stops (see the working rules).

## 5. When VN cannot do something

Say so plainly and offer the alternative from the style card. Do not fake an
effect with a different one.
