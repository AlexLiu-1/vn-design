# Changelog

## 1.1.1
Smaller package, same content in use.

* The package shrinks from 9.8 MB to about 3.6 MB as a zip (the folder from 22 MB to 8 MB unpacked): the contact sheets are 48-colour PNG pictures in `sheets/` (no SVG copies), and the figure folder ships only the files a project uses directly.
* New `--lean` build of `linework_fig.py` and `linework_actions.py` (the pack ships a lean build). It leaves out the still copies (`presets/`, `marks/`, `hands/`, `actions-still/`), the one-SVG-per-pose folder `poses/` and the contact sheets; arm, leg and body pose data is in `library.json` instead. A build without `--lean` still writes everything (the sheets as SVG go to `sheets/` or to `--sheets <folder>`).
* Actions are sampled 15 times a second (at most 36 samples a loop) with a lighter limb outline, about 40 per cent smaller files with the same motion.
* `tools/make_manifest.py` refreshes the asset list in `manifest.json` from the files on disk.
* `verification.json` records the runs in VN that verified the pack.
* Contact sheets are named `sheet-<name>.png` (no more `.svg.png`).

## 1.1.0

In the vn-design repository: the contact sheets are written to `sheets/` and no longer to `reusable/figure-library/` (a pack's SVG check only accepts single elements there); `vn.min_version` names a version for each platform; the voice input has the type `text`.
More expressions, poses and actions.

* Faces: 16 new expressions (skeptical, smirk, wink, embarrassed, bored, sleepy, dizzy, scared, scream, disgusted, hopeful, bawling, aha, focused, silly, speechless) and 2 lip-sync mouths (`speak`, `speak-wide`): 37 faces. Head turns now cover 12 faces.
* Marks: 8 new (lightbulb, heart, zzz, dizzy-stars, music-note, ellipsis, gear, shine): 21 marks.
* Poses: 21 new arm poses (51), 11 new leg poses (24), 4 new body types (bow, crouch, arch, lie: 9 bodies), 4 new hands (ok, peace, palm, shush: 11 hands). Arms and legs of the new poses are built from angles, so limbs keep their length. Poses that are not at floor level put the lowest foot on the floor automatically.
* Presets: 49 new (88): emotions (18), gestures (18) and body types (13), each with an animated copy.
* Actions (new): 30 multi-keyframe loops (social, work and study, effort and sport, everyday life) and 5 extra gaits (sneak, jog, shuffle, march, skip), as animated SVG overlays with a still copy. They include props (ball, phone, book, pointer, apple, barbell), a rope, a ladder and thrown objects, and they change the face during the loop.
* New engine module `linework_actions.py`; `linework_fig.py` calls it when it builds the library. `sheet-poses.svg` is split into `sheet-arms-1`, `sheet-arms-2` and `sheet-legs-bodies`; new contact sheets for the new presets and the actions.
* New sample script `example/sample/gen_action_preview.py` builds a 38 s reel of all expressions and actions (checked and exported in VN 1.9.0).
* The self-test now also rebuilds the figure library and checks its counts and that every SVG is well-formed.
* `overhead_clasp` (a draft name) is not part of the release; `stretch_up` is the arms-overhead pose.

## 1.0.0
First public release.

* Production workflow: topic, narration script, credit quote and decision, voice and word times, storyboard, draw script, compile with gates G1-G8, build in VN, QA.
* Engine (Python standard library): figures with 19 faces, head turns, 30 arm poses, 13 leg poses, 39 acting presets, walking and running cycles, finger-level hands, 13 annotation marks, props and furniture, hand-drawn charts, and a compiler that anchors every beat to a spoken word.
* Figure lines taper (thin ends, fuller middle); a gesture is carried by one key hand while the other hand rests.
* Local motion on figures, props, marks and charts (SVG animation that plays in VN and in exports).
* Worked 30 s knowledge explainer and a 15 s sample with a motion-preview shot.
* Works on macOS and Windows: UTF-8 file access, no stored paths, relative imports.
