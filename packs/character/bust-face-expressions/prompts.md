# Prompts

Four sets: **A** for the agent building the video in VN, **B** for live footage of a person (made outside VN, optional; B1 with music is the default, B2 without music is the alternative), **C** for a separate music track (outside VN, optional, used when the music of B1 is not good) and **D** for the words to keep out of live footage. The default timeline is the 120 BPM one (`example/timeline-120bpm.json`); with the as-built timeline, replace the seconds below with the values of `example/timeline-as-built.json`. Variables are written `{VARIABLE}`.

## A. Building the video (the agent)

```text
Build the bust face expressions video from the pack's recipe: plan it first with the example inputs, then run the stages
setup, rough and style, one call at a time. If the user wants other effects or other timing, write facts.timeline first
(total_sec, intro, effects: when each starts, how long it lasts, its reaction and held expressions, its headwear; start
from example/timeline-120bpm.json), run plan with --facts and show the user the effects, times and call count before you
build. After the rough stage, and after the style stage, show preview frames with a sheet layout and wait for the user.

After every add, look at the layer order: the face must be above the head and the headwear above the face. VN puts a new
overlay on the lowest free row, so check get_project (the summary) and fix a wrong row with update_overlay; do not read an
SVG's source with get_items.

Say what VN cannot do (a real turn of the head, headwear hidden behind the head) and use the parallax of the recipe
instead. Do not claim an effect that was not made.
```

## B. Live footage of a person (outside VN; may cost money)

Use the user's own picture of the character as the reference picture: a three-view sheet or a single bust photo. Write `@image1` in the way the platform names a reference picture. With a three-view sheet keep the sentence in brackets that says the sheet is only a reference; with a single bust photo you can delete it. Live footage cannot show heart or star eyes, so these are asked for as "bright, delighted eyes" and "blissful".

The prompts come from a talk with an agent that had the reference animation (the one made from `timeline-120bpm.json`): the timeline was turned into actions and music by the second. If the timeline changes, change the seconds here too.

### B1. With music (default; worked in practice)

The video and the background music are made together. The music wishes were added to the prompt once the reference animation was there.

```text
Make the person in @image1 the star (keep exactly the face, hair, hair colour and clothes of the three-view sheet; the
sheet is only a reference, do not draw its three angles into the picture) and make a 15 second, 16:9 head-and-shoulders
video, with background music made together with it.

Picture and camera: fixed camera, no zoom or pan, straight on, eye level, head-and-shoulders. The person stays in the
middle with about a third of the picture free above the head. Plain deep navy background, soft studio light from the
front. No hat, headwear, hair accessory or glasses; no text, captions, watermark or graphics.

By time:
0-0.5 s: look at the camera and smile warmly, a greeting.
0.5-2.0 s: lean the head about 3 degrees to the left, then laugh with teeth showing; tilt about 7 degrees to the right, then straighten.
2.0-4.0 s: eyes wide, brows high, mouth a small circle (surprise); then a laugh, head 7 degrees to the left, straight again.
4.0-5.0 s: stay surprised, then wink the right eye at the camera, a small tilt to the right and back.
5.0-6.5 s: bright, blissful eyes and a sweet smile, head 7 degrees to the left, straight again.
6.5-7.5 s: sparkling, delighted eyes, then wink the left eye, a small tilt to the right and back.
7.5-9.0 s: one brow raised, a cool smirk, then wink the left eye, head 7 degrees to the left, straight again.
9.0-10.5 s: stick the tongue out playfully, then laugh, head 7 degrees to the right, straight again.
10.5-11.5 s: shy, the head a little down and the eyes to one side, closed-mouth smile, pink cheeks; then pout and blow a kiss.
11.5-12.5 s: blissful and delighted again, then wink the right eye, a small tilt to the right and back.
12.5-15.0 s: bright eyes that turn into a broad laugh; tilt 3 degrees to the right, then 7 degrees to the left, then straight, and hold a wide smile at the camera.

Natural, light and lively; expressions big but believable; never tilt more than 8 degrees; the face stays near the middle
and inside the picture; shoulders and body almost still, only the head and the face move.

Background music: cheerful Christmas style, 120 BPM, 4/4, a major key, a steady beat all the way. Instruments:
glockenspiel, sleigh bells, ukulele or pizzicato strings, a bouncy bass, claps and snare; brass and an "ooh" choir in the
second half; no lyrics.
Structure: 0-0.5 s a light pickup of glockenspiel and sleigh bells that lands on the first strong beat at 0.5 s;
0.5-4 s a light bed; 4-9 s add pizzicato and claps, a hopping groove; 9-12.5 s thicker, with short brass hits;
12.5-14 s the full band and the choir at the peak; at 14.0 s one bright final chord with a sleigh-bell sparkle that fades
out, ending at 15.0 s.
Accents: a clear accent at each of 0.5, 2.0, 4.0, 5.0, 6.5, 7.5, 9.0, 10.5, 11.5 and 12.5 s (glockenspiel, bells and
claps together), matching the change of expression in the picture.
No sung lyrics and the person does not speak; only a light laugh and the small sound of a kiss, quieter than the music.
```

### B2. Without music (alternative)

Delete "with background music made together with it" and the whole "Background music" paragraph from B1, and add at the end of the picture paragraph: "The person does not speak and there is no background music (music is added separately)." Everything else stays. Use it when you want to see the picture first, or when the music a platform makes is not good.

Notes:
- A video model rarely keeps exact times: after it is made, adjust the speed in VN so that each expression lands on its effect. Three clips (0-5 s, 5-10 s, 10-15 s) with the same reference picture and the same picture description are steadier than one.
- The accents of generated music can be tens of milliseconds off: check with VN's beat detection whether they fall on the switch points, and if not, nudge the time at which each effect appears.
- Before you use a photo of a real person, make sure you have the right to use their portrait, and note that some platforms limit reference pictures of real faces.

## C. A separate music track (outside VN; may cost money; the alternative when the music of B1 is not good)

```text
Cheerful Christmas instrumental, no vocals, 15 seconds, 120 BPM, 4/4, in G major.
Instruments: glockenspiel, sleigh bells, ukulele and pizzicato strings, a bouncy bass, claps and snare; brass and a
"ooh" choir in the second half.
Structure: 0-0.5 s a glockenspiel and sleigh-bell pickup that lands on the downbeat at 0.5 s; 0.5-4 s a light bed;
4-9 s add pizzicato and claps, a hopping groove; 9-12.5 s thicker, with short brass hits; 12.5-14 s the full band and
the choir at the peak; at 14.0 s one bright final chord with a sleigh-bell sparkle that fades out, ending at 15.0 s.
A clear accent at each of 0.5, 2.0, 4.0, 5.0, 6.5, 7.5, 9.0, 10.5, 11.5 and 12.5 s (glockenspiel, bells and claps together).
Steady tempo, no silence before 0.5 s, no long tail.
```

Check the real accents with VN's beat detection, then move the effects' switch points to them. Pair this track with B2.

## D. Words to keep out of live footage

```text
headwear, hat, headband, antlers, bow, beard, glasses, text, captions, watermark, logo, camera zoom, camera pan, people in the background, a big turn of the head, a side view, a head down more than 20 degrees, hands in the picture, the person walking
```
