Source: https://github.com/alchaincyf/huashu-art-motion
License: MIT, see LICENSE (copyright alchaincyf)
Commit: d861767d180008d27675819932070a670a3ae43f
Changes: upstream's references/ regrouped into the five files in references/; card bodies are copied as they are, in Chinese.

Each copied part is preceded by a line `<!-- upstream: <path> -->` that names its file in the upstream repository.

## Where each file comes from

- `references/art-styles-1.md`: the style cards `references/风格配方/01_*.md` to `19_*.md`.
- `references/art-styles-2.md`: the style cards `20_*.md` to `36_*.md` (there is no card 07).
- `references/explainer-grammars.md`: the nine cards in `references/动画语法/`.
- `references/craft-workflow.md`: `01-拆解`, `02-机制`, `03-一帧先行四条路线`, `04-纯代码绘制`, `05-节奏与配乐`, `06-口播驱动的艺术短片`, `07-正面经验`, `10-角色`, `11-长卷穿越片`, `镜头表模板`, `色板` and `角色精细度`, and `09-视频动画语法`. Of the last, only the overview, the choice table and the shared rules are kept (up to its section 四, the library and clip contract of upstream's own engine).
- `references/index.md`: written here: where each card is, with upstream's `风格配方/INDEX.md` copied under it.
- `LICENSE`: upstream's, unchanged.

## Left out

`SKILL.md`, `scripts/`, `assets/`, `schemas/`, `tests/`, the release files, and from `references/`: `08-风格作者规范`, `12-口播整片与经验回流`, `13-口播与语音复刻`, `capabilities`, `compatibility`, `images`, `口播API`, `风格配方/_转场_迁移测试` and `风格配方/_音轨_艺术史速通`. They describe upstream's own renderer, voice and delivery tooling.
