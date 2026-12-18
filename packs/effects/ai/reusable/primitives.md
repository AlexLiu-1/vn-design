# Primitives of the ai pack

Small ways of making a move in VN that every scene of this pack uses, each tried once in VN 0.7.0.300 (Windows) and seen in preview frames. A scene's build recipe says where each is used; this file says how it is made.

| Primitive | Made with | Tried |
|---|---|---|
| Typed line | a VN text with the text animation `typewriter-cursor` (`set_animation` `textAnimation`, `durationSec` is the typing time); the block cursor follows the last letter and is gone when the line is complete | yes |
| Idle block | one SVG overlay, a rectangle whose `opacity` is animated with `calcMode="discrete"`, `values="1;0;1"`, `dur="1s"`, `repeatCount="indefinite"`; `add_svg` `durationSec` says how long it blinks | yes |
| Button that changes shape | two SVG overlays on the same frame; the first (a wave) `opacity` 1 to 0 in 0.4 s, the second (a send arrow) `opacity` 0 to 1 and `width`/`height` from 0.6 to 1 of its size in 0.5 s with a custom easing `[(0.5, 1.15), (0.8, 0.98)]` | yes |
| Spinner that becomes a check mark | one SVG: a group with an arc and `animateTransform rotate` (repeating) hidden by `<set attributeName="display" to="none" begin="T">`, and a group with a circle and a tick path (`stroke-dasharray` 52, `stroke-dashoffset` animated 52 to 0 over 0.4 s) shown by `<set ... to="inline" begin="T">` | yes |
| Counting timer | one SVG with a `<text>` for each value, each shown for a step by `<set attributeName="visibility" to="visible" begin="..." dur="...">`, the last with `fill="freeze"`; root `data-vn-reason="per-frame"`; one call for any number of steps | yes |
| Line reveal | `set_mask` shape `rectangle` on a text (`x` 0, `y` 0.5, `width` 0.02, `height` 1.2), then `set_keyframes` of `mask` (`x` 0 to 0.5, `width` 0.02 to 1); the mask is set before the keyframes | yes |
| Mono face | `import_fonts` on `reusable/fonts/JetBrainsMono-Regular.ttf`, then `font: "JetBrainsMono-Regular"` in `add_text`; `font-family="JetBrains Mono"` in an SVG; VN keeps its own copy of the font | yes |

## Idle block (SVG)

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-vn-reason="undrawable">
  <rect id="caret" x="40" y="15" width="22" height="70" fill="#E6EDF3">
    <animate attributeName="opacity" values="1;0;1" keyTimes="0;0.5;1" calcMode="discrete" dur="1s" repeatCount="indefinite"/>
  </rect>
</svg>
```

## Spinner and check mark (SVG)

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-vn-reason="undrawable">
  <g id="spin">
    <circle cx="50" cy="50" r="30" fill="none" stroke="#30363D" stroke-width="8"/>
    <path d="M50 20 A30 30 0 0 1 80 50" fill="none" stroke="#58A6FF" stroke-width="8" stroke-linecap="round"/>
    <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="0.8s" repeatCount="indefinite"/>
    <set attributeName="display" to="none" begin="1.5s"/>
  </g>
  <g id="done" display="none">
    <set attributeName="display" to="inline" begin="1.5s"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke="#3FB950" stroke-width="8"/>
    <path d="M36 52 L46 62 L66 40" fill="none" stroke="#3FB950" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="52" stroke-dashoffset="52">
      <animate attributeName="stroke-dashoffset" from="52" to="0" begin="1.5s" dur="0.4s" fill="freeze"/>
    </path>
  </g>
</svg>
```

Change `begin="1.5s"` to the second the step finishes, counted from the start of the overlay.

## Counting timer (SVG)

Steps of 0.15 s; the same pattern for any list of values. The last value stays (`fill="freeze"`).

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 160" data-vn-reason="per-frame">
  <g font-family="JetBrains Mono" font-size="90" fill="#E6EDF3" visibility="hidden">
    <text x="20" y="110">0<set attributeName="visibility" to="visible" begin="0s" dur="0.15s"/></text>
    <text x="20" y="110">10<set attributeName="visibility" to="visible" begin="0.15s" dur="0.15s"/></text>
    <text x="20" y="110">100<set attributeName="visibility" to="visible" begin="1.5s" dur="0.5s" fill="freeze"/></text>
  </g>
</svg>
```

## Limits seen

- `add_text` `fontSize` is VN's own number: about 13 to 54 is the range of its presets, and 30 already fills most of a 16:9 line.
- `set_mask` refuses an item that already has keyframes: set the mask first.
- `add_svg` reports `durationSec` as the whole project; the overlay's own length is the one you pass.
- A custom mask shape needs VN Pro and has straight edges; this pack uses the rectangle only.
