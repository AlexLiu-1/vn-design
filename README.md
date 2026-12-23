<h1 align="center" style="text-align:center">VN-Design</h1>

<h3 align="center" style="text-align:center">Your agent builds the video. You finish it in VN.</h3>

<p align="center" style="text-align:center">
  AI-made video that stays editable in VN: not just an mp4, but a project where every clip, caption, animated SVG and
  transition sits on the timeline, ready to change on your computer or your phone.
</p>

<!-- TODO(DESIGN-01): replace with the three-part hero (agent chat -> VN MCP -> VN timeline with every layer labelled), light and dark versions. Keep the current picture until then. -->
<p align="center">
  <img src="docs/assets/readme-hero.webp" alt="VN-Design as a conveyor belt: pictures and clips go into a machine labelled VN Design, vertical videos come out, and a robot arm packs them into boxes for TikTok, Instagram and YouTube." width="100%">
</p>

<p align="center" style="text-align:center">
  <a href="https://vlognow.me/design">Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#five-ways-to-make-a-video">Five ways</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<!-- TODO(DESIGN-03, DEV-04): community badges (Discord / Feishu / X) once the links exist. -->
<p align="center">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=flat"></a>
  <img alt="node" src="https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg?style=flat">
  <img alt="agents" src="https://img.shields.io/badge/agents-any%20MCP%20agent-green.svg?style=flat">
</p>

---

## What is VN-Design

VN-Design lets an AI agent make your video inside **[VN](https://vlognow.me/)** through [VN MCP](https://vlognow.me/mcp).
Give it an idea, a script, a reference video or your own clips. The agent picks a look, shows you the plan, then builds
the project from VN's own items: colour clips, texts, shapes, captions, animations, keyframes, transitions, effects and
voice.

The result is a VN project, not a flat file. Every clip, text and animation stays on the timeline for you to move,
restyle or delete, and you can change anything in VN.

## Quick start

Three steps, about half a minute once VN is installed. You end up with a VN project and, when you export, an mp4.

**1. [Get VN](https://vlognow.me/download/) and turn on its MCP server.** Install it, then open **Auto Edit** -> **MCP Server**
and turn it on. Keep VN open while the agent works. More about the server: [VN MCP](https://vlognow.me/mcp).

**2. Install VN-Design.** Paste this into your agent:

```text
Read https://github.com/cawcut/vn-design (README.md), install VN-Design for this agent.
```

or run one command yourself:

```sh
npx skills add cawcut/vn-design -g
```

The sample style packs are not part of the skill: clone this repository, then run `npm ci`, `npm run bundle` and `node skills/vn-design/scripts/vn-design.mjs setup` to install them.

**3. Ask for a video.** Say what you want in plain words: pick a row from [Five ways to make a video](#five-ways-to-make-a-video)
and change the topic or the path.

<!-- TODO(DESIGN-07): three annotated screenshots of turning on the MCP server in VN (Auto Edit -> MCP Server, copy the configuration). Put them in a <details> so they do not take the first screen. -->

## Made with VN-Design

A style pack saves a look: the files, the recipe and the honest list of what VN can and cannot reproduce, so the next
video is made the same way and others can use it. Click a preview to open the pack.

### Character

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/character/bust-face-expressions"><img src="docs/assets/sample-bust-face-expressions.webp" width="182" height="102" alt="A flat bust-shot character in a red sweater on a dark navy background: her head tilts and her face changes between a smile, a wink, heart eyes and surprise while headwear pops up on her head, one piece after another"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/character/body-pose-actions"><img src="docs/assets/sample-body-pose-actions.webp" width="182" height="102" alt="A flat full-body runner on a dark navy parkour course: an opening shot of the course, a speed vault over a box, a jump-up climb onto a tall block, a leap across a gap, a drop from a deck and a forward roll, cut in six shots"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Bust face expressions</b></sub><br><sub>a bust that changes face</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Body pose actions</b></sub><br><sub>35 joint-angle actions</sub></td>
</tr>
</table>

### Courseware and explainers

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/courseware/linework-explainer-kit"><img src="docs/assets/sample-linework-explainer-kit.gif" width="102" height="182" alt="A vertical 27 second explainer in a hand-drawn stick-figure look on warm paper: a two-line heading, a worried stick figure beside a yellow sticky note, a red forgetting curve drawn on axes, stacked review notes and a cheering figure, with a two-line caption at the bottom"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/courseware/pendulum-swing-wipe"><img src="docs/assets/sample-pendulum-swing-wipe-ink-dark.webp" width="102" height="182" alt="A vertical cream card with no footage and a voice-over: a pendulum string is the edge of a wipe that swaps one question phrase for the next, and the swing ends with a red dot landing on the full stop of the answer word."></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/courseware/pendulum-swing-wipe"><img src="docs/assets/sample-pendulum-swing-wipe-lime-glow.webp" width="102" height="182" alt="A vertical blue glow card with no footage: a pendulum with a rounded logo mark swings, its string wipes one bold question for the next, with sound effects on every half swing."></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/courseware/pendulum-spotlight-steps"><img src="docs/assets/sample-pendulum-spotlight-steps.webp" width="102" height="182" alt="A vertical explainer: an orange ball swings like a pendulum and a spotlight reveals the words CLAUDE CLONES THE viral hit, then a rounded timeline lists the steps of how it works with small switch and terminal widgets"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Linework Explainer Kit</b></sub><br><sub>stick-figure explainers</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Pendulum swing wipe</b></sub><br><sub>ink-dark: a voiced string wipe, a red dot ends it</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Pendulum swing wipe</b></sub><br><sub>lime-glow: a logo bob on a glow card, sound effects</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Pendulum spotlight steps</b></sub><br><sub>an explainer, no footage</sub></td>
</tr>
</table>

### Data charts

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-number-compare.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: a big number rolls up to 4.8M, a second number and a short bar appear, and a 15x ratio rolls in"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-progress-rank.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: six city bars grow in rank order with a 40 percent threshold line and the cities above it highlighted"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-line-trend.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: two lines fall over three years, the focus line ends with a minus 45 percent headline and a 4M label"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-rose-donut.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: five rose-donut sectors grow around a picture frame, with a rolling 52 percent headline bar"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>number roll and ratio compare</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>progress bars and ranking</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>timeline line trend</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>rose donut with a picture frame</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-diverging-bars.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: two sets of bars grow left and right of a centre line, with plus and minus value labels"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-donut-list.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: a donut ring with a rolling total in the centre and a four-row ranked list where the first row is highlighted"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-highlight-card.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: highlighted text lines on a dark card next to a tilted 70 percent sticker with a small caption"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-kpi-share-bar.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: four big numbers roll up above small progress bars, followed by a four-colour share bar"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>diverging bars</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>donut ring with a ranked list</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>highlight card with a tilted sticker</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>KPI numbers and a share bar</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-leaderboard-cards.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: two revenue cards where the lower card's value rolls past the other and the cards swap places, then a plus 9 percent badge pops"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-grouped-columns.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: two column series grow in three groups with value labels and a 1.4x output badge"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-paired-bars.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: before and after bars grow one metric at a time, then a delta pill appears under each pair"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-radar.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: a five-axis radar polygon scales in after its labels, and the lowest score gets a ring and a callout card"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>leaderboard cards that swap places</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>grouped columns</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>paired comparison bars</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>radar with a weak-spot callout</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-topk-list.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: four ranked words with percentage bars and a ringed 71 percent for the top word"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-stacked-area.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: three stacked areas wipe in from the left while a total counts up to 48K, then a legend and a note appear"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-gap-lines.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: two lines draw across the chart, the gap between them fills in and a bracket shows a plus 77 points badge"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/data-chart/datachart-motion-kit"><img src="docs/assets/sample-datachart-drop-arrows.gif" width="182" height="102" alt="A 16:9 then 9:16 data-chart demo in an orange-white theme: grey list-price columns stay tall while orange paid columns drop, with red arrows and percentage pills"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>top-k probability list</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>stacked area chart</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>two-line gap chart</sub></td>
<td width="25%" align="center" valign="top"><sub><b>DataChart Motion Kit</b></sub><br><sub>price drop arrows</sub></td>
</tr>
</table>

### Effects

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/diagrams-steps"><img src="docs/assets/sample-effects-diagrams-steps-split-triptych.webp" width="182" height="102" alt="A dark 16:9 page with a video card in the middle and a progress bar under it; two tilted tiles fan out from behind it and count up to 50 percent each, under a two-colour title"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/diagrams-steps"><img src="docs/assets/sample-effects-diagrams-steps-row-spotlight.webp" width="182" height="102" alt="A dark 16:9 page with a two-colour heading over four ranked rows, each with an icon, a name, a bar and a percentage; a green highlight box sweeps down the rows and locks onto the second one while the others dim and a tag appears"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/diagrams-steps"><img src="docs/assets/sample-effects-diagrams-steps-pan-trail.webp" width="182" height="102" alt="A dark 16:9 scene of three picture cards: a big picture settles into the first card, coloured tags and thin connectors appear, the view pans along the three cards and pulls back to a row under a heading"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/diagrams-steps"><img src="docs/assets/sample-effects-diagrams-steps-clip-sampler.webp" width="182" height="102" alt="A dark 16:9 page with a video player, a two-colour title and a short line; every 0.8 seconds the picture flashes and a still frame drops into the next of six numbered slots, with its time under it"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Split triptych</b></sub><br><sub>a video card between two counting tiles</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Row spotlight</b></sub><br><sub>a ranked list with a highlight box</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Pan trail</b></sub><br><sub>cards joined by connectors, panned along</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Clip sampler</b></sub><br><sub>a clip sampled into still frames</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/graphic-looks"><img src="docs/assets/sample-effects-graphic-looks-synthwave.webp" width="182" height="102" alt="A night sky with a violet haze over a perspective grid: a yellow-to-pink sun cut by thin stripes sits on the horizon and the grid scrolls toward it"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/graphic-looks"><img src="docs/assets/sample-effects-graphic-looks-brick-mosaic.webp" width="182" height="102" alt="Toy bricks in orange, violet, black and yellow drop in row by row from the bottom and build a pixel play button in a rounded frame with a progress bar"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/graphic-looks"><img src="docs/assets/sample-effects-graphic-looks-comic-panels.webp" width="182" height="102" alt="A cream comic page with ink speed lines cracks along slanted gutters into an orange panel with a black burst that says ACTION"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/graphic-looks"><img src="docs/assets/sample-effects-graphic-looks-blueprint.webp" width="182" height="102" alt="An orange video camera on a cream ground wipes into a navy blueprint sheet, where it is redrawn in white lines with dimensions and a label"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Synthwave</b></sub><br><sub>a neon horizon with a striped sun</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Brick mosaic</b></sub><br><sub>toy bricks build a play button</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Comic panels</b></sub><br><sub>a comic page cracks into an action burst</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Blueprint</b></sub><br><sub>a camera wipes into a blueprint sheet</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/logo-stings"><img src="docs/assets/sample-effects-logo-stings-spotlight.webp" width="182" height="102" alt="A soft spotlight searches a dark stage, then lands on a white app icon with a name under it"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/logo-stings"><img src="docs/assets/sample-effects-logo-stings-ink-bloom.webp" width="182" height="102" alt="A violet ink drop falls onto cream paper, blooms into a cloud and the logo with its name shows through it"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/logo-stings"><img src="docs/assets/sample-effects-logo-stings-flood-sting.webp" width="182" height="102" alt="A ring hops across a row of five app tiles and picks the logo, then a violet flood fills the screen behind the logo and its name"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/logo-stings"><img src="docs/assets/sample-effects-logo-stings-gravity-grid.webp" width="182" height="102" alt="A perspective grid sags into a well as an orange mass falls through it, then the logo and its name settle inside a glowing ring"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Spotlight</b></sub><br><sub>a spotlight lands on your logo</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Ink bloom</b></sub><br><sub>ink blooms into your logo</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Flood sting</b></sub><br><sub>a ring picks the logo, a flood follows</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Gravity grid</b></sub><br><sub>a mass bends a grid, the logo settles in</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/product-scenes"><img src="docs/assets/sample-effects-product-scenes-device-grows-around.webp" width="182" height="102" alt="A name types in on a dark page, a phone frame grows around it and the screen fills with a dashboard of charts and numbers"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/product-scenes"><img src="docs/assets/sample-effects-product-scenes-heat-drain-reveal.webp" width="182" height="102" alt="A glowing orange calendar rises, its heat drains down the grid and a clean dark month calendar remains"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/product-scenes"><img src="docs/assets/sample-effects-product-scenes-ai-image-grid.webp" width="182" height="102" alt="A prompt card types a request for a sailboat picture, four noisy tiles resolve into pictures and one grows into a large picture with its details"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/effects/product-scenes"><img src="docs/assets/sample-effects-product-scenes-macro-click.webp" width="182" height="102" alt="A close-up of an editor toolbar: the pointer clicks Publish, the button turns into a green v2 check and the view pulls back to the whole editor"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Device grows around</b></sub><br><sub>a phone frame grows around the app name</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Heat drain reveal</b></sub><br><sub>a glowing calendar drains to a clean grid</sub></td>
<td width="25%" align="center" valign="top"><sub><b>AI image grid</b></sub><br><sub>a prompt becomes a grid of pictures</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Macro click</b></sub><br><sub>a close-up click, then pull back</sub></td>
</tr>
</table>

### Montage and promos

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/montage/splitscreen-relay-montage"><img src="docs/assets/sample-splitscreen-relay-montage.webp" width="182" height="102" alt="A 16:9 montage on a black background: slanted coloured strips, then bands, columns and a grid of cells fill the frame one after another and cut to black, ending on a full-screen colour field"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/montage/beat-photo-stack"><img src="docs/assets/sample-beat-photo-stack.webp" width="182" height="102" alt="A dark 16:9 frame with white words in the four corners and a bracket on each side; a tilted photo lands in the centre every 0.2 seconds, each at a different angle, so a pile of photos grows, while soft streaks sweep sideways behind it"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/montage/through-the-year-recap"><img src="docs/assets/sample-through-the-year-recap.webp" width="182" height="102" alt="A 16:9 year-in-review mini-vlog built only from VN colour blocks: a year knockout rolls up to 2026 and zooms through the digits, a serif title card says And with that the 2026 season comes to an end, then a different colour block cuts in every 0.3 seconds under four white corner labels"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/promo/showreel-hud-promo"><img src="docs/assets/sample-showreel-hud-promo.webp" width="102" height="182" alt="The first 5 seconds of a vertical showreel promo: a black HUD screen with a typed terminal line and an orange dot, then an orange scene with the words MEASURE and BUILD in heavy type, then a cream scene with simple shapes and an italic serif word"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Splitscreen relay montage</b></sub><br><sub>a split-screen montage</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Beat photo stack</b></sub><br><sub>a growing pile of photos</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Through the year recap</b></sub><br><sub>a year in review</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Showreel HUD promo</b></sub><br><sub>a 15 s promo on the beat</sub></td>
</tr>
</table>

### Talking head

<table width="100%">
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/talking-head/talk-lime"><img src="docs/assets/sample-talk-lime-chart-reel.webp" width="182" height="102" alt="A 16:9 talking-head sample in an orange-black look, four effects one after another: a line that draws itself and tags its peak next to a round speaker window, a five-row ranking beside the speaker, five bars that rise with a growth tag, and four counting percentages with progress bars"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/talking-head/talk-lime"><img src="docs/assets/sample-talk-lime-signals.webp" width="182" height="102" alt="A 16:9 talking-head sample in an orange-black look: the speaker in a rounded window on the left, a two-colour title, and four percentages that count up with progress bars, one of them in the accent colour"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/talking-head/talk-lime"><img src="docs/assets/sample-talk-lime-growth.webp" width="182" height="102" alt="A 16:9 talking-head sample in an orange-black look: five bars rise one after another from grey through sand and amber to orange, the last one with a plus 328 percent tag, and a round speaker window at the right"></a></td>
<td width="25%" align="center" valign="bottom"><a href="packs/talking-head/talk-lime"><img src="docs/assets/sample-talk-lime-ranking.webp" width="182" height="102" alt="A 16:9 talking-head sample in an orange-black look: the speaker in a rounded window on the left and a five-row ranking with bars and scores sliding in, the first row highlighted"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Talk Lime</b></sub><br><sub>four chart looks in one video: line, ranking, bars, signals</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Talk Lime</b></sub><br><sub>four counting percentages with progress bars</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Talk Lime</b></sub><br><sub>five bars rise, the last one gets a growth tag</sub></td>
<td width="25%" align="center" valign="top"><sub><b>Talk Lime</b></sub><br><sub>a five-row ranking with a highlighted first row</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="bottom"><a href="packs/talking-head/talk-nametag-kit"><img src="docs/assets/sample-talk-nametag-kit.gif" width="102" height="182" alt="A vertical 24 second talking-head sample: a woman speaks to camera while eight different name cards slide in over the lower left one after another, from a thin accent line to a news bar, a rounded pill with a step number, a neon strip and an outlined frame, each showing a name and a job title"></a></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><sub><b>Talk nametag kit</b></sub><br><sub>14 name cards for talking heads</sub></td>
</tr>
</table>


<sub>Looping previews cut from videos made with the sample packs, exported from VN.</sub>

<!-- TODO(DESIGN-11): a 9:16 preview of packs/talking-head/talking-head-panel-kit (cut-out speaker, card panel) is still to be added to the Talking head group. -->

<!-- TODO(DESIGN-10): one 16:9 preview per pack, same size and tone (swiss-grid-stat-cards, panel-talk-clips, science-explainer and stickman-director-styles are missing). -->

## Five ways to make a video

|  | Best for | Say this |
|---|---|---|
| **From an idea** | A topic, an outline or a script, and no footage. The agent writes down the look, shows you the plan and builds each scene from VN's own items. | `Make a 30 second explainer about how tides form, 16:9, a clean white studio look, English voice.` |
| **In a style pack's look** | Your own photos, clips or words in a look that is already worked out. [sample packs](docs/sample-packs.md). | `Make a video in the style of city-grid-beat from this photo: /path/to/photo.jpg` |
| **Remake a reference video** | A video you have the right to remake, rebuilt one to one as an editable VN project and scored against the original. | `Remake this video in VN one to one: /path/to/reference.mp4` |
| **Clips from a long video** | A talk, a podcast or an interview cut into vertical clips that start and end on a sentence, with captions. | `Cut vertical clips from this talk, with captions: /path/to/talk.mp4` |
| **Explainer from a script** | A script and your recording (or VN's voice): one page for each step, timed by the narration. | `Turn this script and my recording into an explainer video: /path/to/script.md /path/to/recording.m4a` |

## Why VN-Design

Most AI video tools hand you a finished file. VN-Design leaves you a project you can keep editing.

| | A typical AI video tool | VN-Design |
|---|---|---|
| Change one caption | regenerate or re-render | change it in VN |
| Keep editing on your phone | usually not possible | open the same project in VN for Android and iOS |
| You edited by hand, the agent goes on | your edits are often lost on the next run | the agent reads what you changed and works around it |
| Reuse a look | write the prompt again and hope | save it as a style pack and apply it to new media |
| Check a remake | judge it by eye | a score against the reference, frame by frame, with what to change |

<!-- TODO(DESIGN-04): "one output, two results" infographic (an mp4 file icon vs mp4 + VN timeline), light and dark. -->
<!-- TODO(DESIGN-05): the same project open on VN desktop and VN mobile (needs real screenshots from product). -->

- **It says what VN cannot do.** Shaders, 3D and HTML inside an SVG are named, not faked, and every SVG carries its reason,
  which `vn-design svg audit` checks.
- **Open and local.** Packs, sequences and exports are plain files with a spec, every sample pack passes
  `pack check --public`, and each effect is marked supported, approximate or impossible, with how VN makes it.

<!-- TODO(DESIGN-06): 6-10 s animation: the user turns a caption red in VN, the agent reports it read the change and carries on without undoing it. -->

## How it works

1. **Say what you want.** An idea, a script, or a style pack with your own media. For an idea the agent writes down the
   look it will use (palette, type, captions, motion) and you can change it.
2. **Approve the plan.** The agent lists the VN calls, the checkpoints, what spends credits and what uploads your media
   (with a pack, `vn-design plan` prints it). Nothing starts until you agree.
3. **Build, stage by stage.** Each scene is built from VN's own items, one VN MCP call at a time. With a pack,
   `vn-design build` turns its recipe into the calls of one stage.
4. **Look and adjust.** At each checkpoint the agent shows preview frames. Open the project in VN, change what you like,
   and say go on.
5. **Export** from VN and check the file with `verify-export`.
6. **Keep the look.** Only when you ask, the agent saves what it made as a style pack.

<details>
<summary><b>Remaking a reference video: what gets measured</b> (click to expand)</summary>

The agent measures a reference before it draws anything: a transition lasts 3 to 6 frames and a frame every half second
misses it. `vn-design analyze video` reads the whole file once and writes `analysis.md`, a short list (about 1k tokens)
the agent reads first. Then it lists each element of the reference and builds it from VN's own items (colour clips, texts,
shapes, animations, keyframes, transitions), draws an SVG only for what VN cannot make, and checks the result with
`compare video`. A remake you built this way can become a style pack with `vn-design pack from-project`. The file the agent
reads is [`references/recreate.md`](skills/vn-design/references/recreate.md). It needs ffmpeg.

| It reads | You get |
|---|---|
| Cuts and transitions | the time, kind, direction and length of each; for a fade, dissolve, wipe, slide, flash, zoom, spin, whip, glitch or blur the `set_transition` preset of VN to use |
| A change no preset covers | first the nearest preset or a colour block or shape moved by keyframes; a wipe measured as a band, a jagged edge, block steps or a slanted edge also comes as a cover SVG, for when the shape of the edge matters; for a mask VN has, up to three candidate presets taken from VN's own descriptions, to check with `preview_frames`; `ai:custom` (credits) only when none fits |
| Bars and frozen blocks | the bars to crop and the logos or lower thirds that never move, to add once for the whole video |
| Motion in a stretch | the camera path as scale and position keyframes, the start of each item in a staggered row, brightness fades and flickers from a frame-by-frame curve |
| One caption or sticker | its first and last second, how it enters and leaves, its colours and the height of its letters (no OCR) |
| Sound and rhythm | the tempo, whether the cuts land on the beat, the loudest sudden sounds as candidates for a sound effect, freeze frames and the real frame rate |
| Colour grade | saturation, contrast, the black and white points and the warm or cool tint, for the reference and for your VN export |
| How close the remake is | one score, the timing offset, the frames that differ most and what to change in each ("drawn too far left by 8%"), the frames that drop out |
| Your own clip against a reference shot | `compare video --retime`: speed-curve points to copy into `set_clip_speed` and `freeze_frame` |

What it measures stays in a work folder, never in a style pack: see [the FAQ](#faq).

</details>

## Supported agents

**VN-Design works with any agent that supports MCP, can read a skills folder and run a command.** Each of them needs
[VN MCP turned on and connected](#quick-start).

<!-- TODO(DESIGN-13): replace with a logo wall (needs brand logo permissions), light and dark. -->
![The agents VN-Design supports, and any other agent that supports MCP, can read a skills folder and run a command](docs/assets/agents.webp)

<details>
<summary><b>The agents we list</b> (click to expand)</summary>

| Agent | Status | Agent | Status |
|---|:---:|---|:---:|
| [Claude Code](https://docs.anthropic.com/en/docs/claude-code) | ✅ Supported | [Claude Desktop](https://claude.ai/download) | ✅ Supported |
| [Codex CLI](https://github.com/openai/codex) | ✅ Supported | [DeepSeek Reasonix](https://github.com/esengine/DeepSeek-Reasonix) | ✅ Supported |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | ✅ Supported | [Raven](https://github.com/EverMind-AI/Raven) | ✅ Supported |
| [Cursor](https://www.cursor.com/cli) | ✅ Supported | [VS Code + GitHub Copilot](https://github.com/features/copilot) | ✅ Supported |
| [GitHub Copilot CLI](https://github.com/features/copilot/cli) | ✅ Supported | [OpenCode](https://opencode.ai/) | ✅ Supported |
| [OpenClaw](https://github.com/openclaw/openclaw) | ✅ Supported | [Antigravity](https://antigravity.google) | ✅ Supported |
| [Cline](https://github.com/cline/cline) | ✅ Supported | [Trae](https://www.trae.ai/) | ✅ Supported |
| [Kimi CLI](https://github.com/MoonshotAI/kimi-cli) | ✅ Supported | [Kiro](https://kiro.dev) | ✅ Supported |
| [Pi Agent](https://github.com/badlogic/pi-mono) | ✅ Supported | [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe) | ✅ Supported |
| [Hermes Agent](https://github.com/nousresearch/hermes-agent) | ✅ Supported | Any other MCP agent | 🟡 Should work |

</details>

## Permissions

VN-Design runs only on your computer: the command line reads and writes local files only, and the agent makes every VN MCP call. It never runs files from a style pack. In Claude Code,
you can let the agent run VN-Design itself without asking each time, for example by allowing
`node <skills folder>/vn-design/scripts/vn-design.mjs *`. Keep confirmations on for every other
command, and do not "always allow" anything inside a style pack's folder.

## FAQ

<details>
<summary>Can I remake someone else's video?</summary>

Only if you have the right to use it, and follow the rules of the platform you publish on. What the agent measures from a
reference (outlines, frames, numbers) stays in a work folder outside any style pack and is never added to this
repository; a pack ships only files you may license.

</details>

<details>
<summary>Does it need a video model, or cost credits?</summary>

No video model. Reading a reference needs ffmpeg and nothing else. VN credits are spent only by VN's own paid tools (its
voice, cloud captions, AI transitions, AI cutout); the plan lists them and what uploads your media before anything starts,
and the agent quotes each price before it calls.

</details>

## License

Apache-2.0. See [LICENSE](LICENSE). VN and CawCut are closed-source products and are not covered by this license;
VN-Design does not include, modify or redistribute them. "VN" and "CawCut" are trademarks of their respective owners,
used here only to name the products VN-Design works with, and do not imply endorsement. The background of the hero
image was generated with CawCut; the VN logo in it belongs to VN (VlogNow) and is used only to show what VN-Design works
with. The VN logo in `packs/effects/logo-stings/reusable/images/` also belongs to VN (VlogNow); it is included with VN's
permission as the default logo of that pack and is not covered by this license. The sample previews were exported from VN
videos made with VN-Design.
