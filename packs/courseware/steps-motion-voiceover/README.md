# 风格包 steps-motion-voiceover

> 步骤式动态图形 + 旁白教程（无真人出镜）：暖白纸感背景、衬线标题 + 陶土色斜体关键词、拟真 UI 卡片、底部 1–3 词逐词字幕、纯人声无配乐、结尾评论关键词引流。
> 用途：风格参考，用来生成同类主题/风格的口播（旁白）视频，不是 1:1 复刻。风格卡顶部区分“核心风格（必须保留）”与“可调参数”。

## 先看哪个

| 文件 | 内容 |
|---|---|
| [style-card.md](style-card.md) | 风格卡：规则和参数 |
| [prompts.md](prompts.md) | 系统提示词（5 类） |
| [manifest.json](manifest.json) | 全部素材索引、输入、成本与隐私声明 |
| [tokens/tokens.json](tokens/tokens.json) | 颜色、字体、字号、位置的数值 |
| [checklist.json](checklist.json) | 验收清单（10 项） |
| [feasibility.json](feasibility.json) | 每个效果在 VN 里怎么做、状态 |
| [unrecovered.json](unrecovered.json) | 还没确认的问题 |
| [example/inputs.json](example/inputs.json) | 示例输入 |
| [04-captions/caption-spec.json](04-captions/caption-spec.json) | 字幕实测规格 |
| [06-transitions-fx/count-roll/count-roll-spec.json](06-transitions-fx/count-roll/count-roll-spec.json) | “So easy” 数字滚动的参数 |
| [07-audio/loudness.txt](07-audio/loudness.txt) | 参考视频的响度记录（只有数字，没有音频） |
| [reusable/vn-presets.json](reusable/vn-presets.json) | 已找到的 VN 预设（字体、转场）和需要自备的素材 |
| [reusable/animations/](reusable/animations/) | 两个自己渲染的动画 WebP（书签、评论条）和渲染脚本 `render_end.py` |

## 使用规则

1. 进成片的只用 `reusable/` 里的：VN 预设、自己的素材。参考视频的画面、人声、文字、账号不进成片。
2. 资源顺序：VN 预设 → 自己的素材 → AI 生成（先报价，征得同意）。
3. 本包没有 CawCut 层（`cawcut.enabled` 为 false），`prompts.md` 里写到 CawCut 的部分只是可选的外部流程说明。
4. `reusable/animations/` 里的两个 WebP 画面里写着样例文字（`VN`、`Full setup guide` 等），换主题时要用 `render_end.py` 改字重新渲染，不要直接当通用模板用。

## 状态

- 版本 0.1，2026-11-19 创建。只做风格包：未搭 VN 项目，未生成视频，没有冷启动验证（`verification.json` 没有记录）。
- 已完成：风格卡、5 组提示词、字幕规格、数字滚动参数、响度记录、VN 预设候选、两个结尾动画和渲染脚本。
- 未测试：VN 里各效果的可行性（`feasibility.json` 多数为 `untested`）；尚未用该风格包复刻过一条视频。
- 本包不附带风格板图片和参考帧。
- 注意：原片没有真人，“口播”指旁白；参考视频里的第三方缩略图/账号只作验收，不进成片，本包也不含它们。

## Windows 与 macOS

- `reusable/animations/render_end.py` 用 Python 3 和 Pillow（`pip install pillow`）；命令里的 `python3` 在 Windows 上换成 `python`（或 `py -3`）。字体文件夹作为第一个参数传入，不依赖系统字体位置。
- 两个 WebP 是现成的，不需要重新渲染就能用。
