# Motion craft

Sections of one skill, copied as they are; the line `<!-- upstream: ... -->` before each names its source. They were
written for another host: its files, tools, deliverables and export steps are not here and do not apply.

<!-- upstream: skills/motion-design/SKILL.md, section "Resolve the brief without stalling" -->
## Resolve the brief without stalling

Use the user's assets, references, script and previous decisions first. Resolve:
message and audience; destination/aspect; duration; exact copy; must-show assets;
visual direction; audio; and required output. Ask only when missing information
would change the story or make the result misleading. Otherwise choose a coherent
direction and state the meaningful assumption briefly. Do not impose three
style options or an approval round on a user who asked you to make the piece.

For an unconstrained short film, a useful starting point is 12–18 seconds,
16:9, 1920×1080, 30fps, no invented voiceover, and a replayable source. A portrait
social brief calls for 9:16. Existing brand, timing, platform and copy override
these defaults. Do not invent product claims, metrics, testimonials or assets.

Create a compact beat map as part of the existing plan, not a second document:
`time → viewer takeaway → focal object → transformation → copy/audio → exit`.
Time budget includes entrances, reading holds and exits. Choose a recurring
object, shape, line or typographic motif that connects the beats.

Example mechanism for a focus product (adapt, do not copy as a universal style):
scattered words orbit → one word attracts the others → orbit becomes a timer →
timer completes and becomes the wordmark. Each movement changes the meaning;
four unrelated title cards would lose the mechanism.

---

<!-- upstream: skills/motion-design/SKILL.md, section "Art direction before adding movement" -->
## Art direction before adding movement

Resolve one strong representative frame in the composition before expanding
all scenes. Choose the actual hierarchy, crop, type, palette, texture and focal
object. A weak still will not be rescued by particles, camera shake or effects.
When planning-only, describe this frame; do not create an artifact early.

- Use a specific visual premise tied to the subject. "Premium", "cinematic"
  and "modern" alone are not art directions. Define what fills the frame,
  where attention rests, the material language and the contrast structure.
- Typography is a graphic object. Compose with scale, alignment, line breaks,
  negative space and font character. Choose fonts that cover the actual
  language; use tested fallbacks and wait for font readiness before capture.
- Prefer a small palette with intentional contrast. No default neon gradient,
  glass cards, glowing orb or beige background independent of the brief.
- Choose one material/world logic: editorial ink, precise instrument, folded
  paper, tactile collage, vector geometry, painterly field, or another justified
  system. Carry its lighting, edges and textures through the film.
- A scene may be asymmetric, full-bleed or sparse. Avoid repeatedly centering
  a headline above three cards. Keep subtitles and platform chrome out of the
  focal area; use destination-specific safe margins, not one universal ratio.
- Supplied product screens and logos retain their proportions and content.
  Crop deliberately rather than stretching. Keep data axes, units and values
  correct through their entire animation.

---

<!-- upstream: skills/motion-design/SKILL.md, section "Choreograph attention" -->
## Choreograph attention

Choose the lead action and let supporting motion answer it. Offset independent
objects when that clarifies reading; move them together when collective motion
is the idea. Do not mechanically stagger every word or enforce a fixed moving
fraction of the screen.

Use three possible layers, not three mandatory effects:
1. Primary action carries the idea.
2. Secondary action conveys weight or causality: a trailing label, a shadow
   settling, an elastic edge, a reaction in a connected object.
3. Ambient motion provides life only when the scene needs it. Quiet scenes
   and reading holds may be genuinely still.

Timing and spacing have different jobs: timing places story beats; spacing
controls acceleration and weight between them. Suggested starting ranges:

| Job | Starting range | Shape |
| --- | --- | --- |
| Small accent / punctuation | 120–220ms | decisive snap, then settle |
| Main element arrival | 350–650ms | quick travel, controlled landing |
| Meaningful shape transformation | 600–1200ms | readable setup and resolution |
| Large reveal / camera move | 900–1800ms | sustained trajectory, clear destination |

These are film heuristics, not UI response-time limits. Fit distance, mass,
emotion and soundtrack. Use ease-out for an arrival, ease-in for a motivated
exit, and smooth acceleration/deceleration for a camera. Constant-speed travel
is appropriate for conveyors, clocks, scans and intentional mechanical motion.
Playful material can overshoot; precise instruments should not bounce by default.

- Give fast actions preparation and recovery. Anticipation may be tiny, but
  there should be a legible cause rather than an unexplained teleport.
- Change position on arcs when physical motion calls for it. Use straight
  paths for precision, direction or mechanical intent.
- Match-cut across shared shapes, track a moving object into the next scene,
  reveal through a meaningful mask, or use a clean cut. Choose transitions
  because of the relationship between beats, not a desire for variety.
- Preserve velocity and direction at hand-offs. Avoid accidental jumps in
  scale, lighting or object identity. Morph only where topology supports it;
  a designed match-cut is better than an unreadable mesh distortion.
- Alternate action and rest. Reserve the strongest transformation for the
  central idea; endless maximum intensity makes everything feel equal.
- Close intentionally: resolve the motif and hold the final message. Loops
  need matching start/end state AND velocity, without a duplicated pause.

---

<!-- upstream: skills/motion-design/SKILL.md, section "Choose a visual grammar" -->
## Choose a visual grammar

**Product / brand film:** build around a real benefit and a concrete action.
Use actual screens where available, isolate what changes, and carry the brand
motif into the closing frame. A slow camera move over a static page is supporting
footage, not the entire demonstration.

**Kinetic typography:** let words act out meaning through weight, tracking,
direction and transformation. Keep a stable reading window; do not rotate,
blur or scatter every line. Animate a phrase as a unit when word-by-word entry
would obstruct comprehension. Reveal timing is not reading time.

**Explainer / data:** choose spatial metaphors that preserve the causal model.
Show the object before transforming it; maintain labels while relationships
change. Reveal axes before values when the scale matters. If narrated, align
beats to actual supplied or generated audio timing, not guessed timestamps.
Do not add unrelated decoration to cover a weak explanation.

**Art / procedural scene:** distinguish a style's structure from surface noise.
Define marks, material, palette, composition and one characteristic movement.
Examples: a woodcut uses cut-line direction and layered ink; a painted night
uses coherent curved strokes and moving light; paper cutouts use plane depth,
edge shadows and hinged motion. Seed texture once and move it coherently;
regenerating every mark each frame causes flicker. Animate elements inside the
world, not only the camera between static paintings. Human identity and complex
anatomy should use suitable supplied/generated assets when tools allow; keep
silhouette, palette and lighting consistent. Never pretend those assets exist.

**3D / professional-tool task:** retain the user's existing AE, Blender or
Remotion project if specified and available. Read its state, edit the smallest
relevant scene, and retain editable layers/keyframes. A tool-specific pipeline
is justified by the desired result, not by the name of this skill. Do not make
installation of AE, Blender, a paid provider or a new framework the default.

---

<!-- upstream: skills/motion-design/SKILL.md, section "Quality while composing" -->
## Quality while composing

For each beat, account for focal point, motion cause, reading time and exit.
At a transition, account for both outgoing and incoming states and their overlap.
At the end, account for resolution, holding time and replay behavior.

Use these concrete defect-to-decision pairs while building:

| Defect | Better decision |
| --- | --- |
| Feels like a slideshow | Carry one object through a meaningful transformation |
| Everything competes | Choose the lead action; reduce or delay support |
| No sense of weight | Adjust travel time, acceleration, anticipation and settle |
| Text is unreadable | Shorten copy only if allowed; increase hold and contrast |
| Looks generic | Strengthen type, composition and the subject-specific motif |
| Painterly texture flickers | Seed and cache marks; move a coherent field |
| Sequence feels monotonous | Vary shot scale and action/hold rhythm with purpose |
| Looks busy but says little | Remove decorative motion and show the causal action |

Do not invent a numeric score to certify aesthetics. Report the usable artifact,
its duration/aspect, and any missing asset, audio or export capability succinctly.

