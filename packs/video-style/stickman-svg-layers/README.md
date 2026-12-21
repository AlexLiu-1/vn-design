# 风格包 stickman-svg-layers

> **SVG 分层火柴人讲解片**：白底黑线无脸火柴人，红蓝两色表意；画面全部由 Claude 写 SVG（**v0.2 起由分镜表驱动的引擎 `engine/` 生成**，也可直接用 VN MCP 的 `add_svg` 画；都零积分）、按元素拆成图层，在 VN 里只对元素做动效（不做整幅转场）；VN 预设声音 + 单行字幕 + 少量音效。类型：video-style。

In English: this is a script-driven pack (its Python engine turns a storyboard into layers) whose layered SVGs are the drawn artwork itself, an exception to the VN-native-first rule.

这个包从一条**完整做过一遍的视频**（《如何提高专注度》，16:9，52 秒，中文）整理而来，v0.2 加了一个**分镜表驱动的引擎**：写一份 JSON 分镜表，引擎生成紧凑画布的图层、单行字幕和参数算好的 VN 执行计划，换主题只改分镜表。它是 F-stickman-family 的姊妹包：F 走"AI 生成关键帧 → CawCut/AI 视频"，本包走"SVG 分层 + VN 元素动效"，画面不花积分、角色一致性完全可控，代价是画面简单、动效只有元素级。**不用 CawCut。**

## 先看哪个

| 文件 | 内容 |
|---|---|
| [00-style-board/style-board.jpg](00-style-board/style-board.jpg) | 一张图看懂成片：16 个镜头各一帧（含字幕与画内文字）|
| [flow.md](flow.md) | **制作流程（v0.2，14 步）**：三条硬规则、每步工具、确认点、积分；样片关口；时间怎么定；第一条样片的记录 |
| [engine/README.md](engine/README.md) | **引擎**：分镜表格式、动效预设（带默认音效）、两种执行路线、执行计划的规则、已验证到什么程度 |
| [examples/procrastination/storyboard.json](examples/procrastination/storyboard.json) | 示例分镜表《如何停止拖延》（16 镜头）|
| [reusable/themes/compare.jpg](reusable/themes/compare.jpg) | **8 种画风对比**（A1 浅、A1 深、B1、A2.1、B3、BP 蓝图、CB 黑板、IT 图标信息图，从上到下），同一份分镜表；旧的 5 种版本留在 `compare-v0.3-5styles.jpg` |
| [reusable/pose-sheet/](reusable/pose-sheet/INDEX.md) | 姿势表（4 身体 × 13 手臂 × 7 腿，156 种）和道具表（43 个），本包自己的「stickmanly」 |
| [templates/HANDOFF-template.md](templates/HANDOFF-template.md) | 交接说明模板（每 3–4 个场景换一次会话）|
| [style-card.md](style-card.md) | 风格卡：风格假设、核心 vs 可调、缩减规则、令牌、VN 可行性（全部实测）、节奏/字幕/音频数字、元素动效配方 |
| [prompts.md](prompts.md) | 5 组提示词：脚本、开场结尾、SVG 分层与动效、字幕与时间、音频 |
| [pitfalls.md](pitfalls.md) | 踩过的坑：TTS 换行、字幕共用样式、旋转中心、时间估算误差…… |
| [examples/script-focus.md](examples/script-focus.md) | 示例脚本（SCENE/SHOT/TIME/VISUAL/MOTION/VO 格式）+ 送 TTS 的整行文字 |
| [tools/README.md](tools/README.md) | v0.1 的手写脚本（第一条样片用的）、`split_captions.py`、`tight_svg.py` |
| [01-keyframes/composites/](01-keyframes/composites/) | 16 个镜头的整幅静态 SVG |
| [reusable/layers-example/](reusable/layers-example/) | 第一条样片的图层 SVG（全画面画布，是规则 3 之前的做法，仅作留档；白底已去掉，由主轨色块给出）|
| [reusable/vn-presets.json](reusable/vn-presets.json) | 用到的 VN 预设（声音、字幕样式、字体、音效）|
| [tokens/tokens.json](tokens/tokens.json) | 2.1 设计令牌：颜色、字体、画幅。线宽、人物、字幕、音频目标等完整测量值在 [tokens/measured-values.json](tokens/measured-values.json) |

## 三条硬规则

1. **画 SVG 时就拆图层，不是事后。** 会动的元素、以及可能以后要做动效的元素，画的时候就各自成层；确定不动的放进底图。细则见 `style-card.md` 的 0.2「图层拆分判定表」。
2. **字幕默认一行，多行要拆。** 长句在做 SRT 时就拆成语义短语（每条约 ≤14 个汉字），不让 VN 换行；`tools/split_captions.py` 自动拆并 `--check` 检查。

3. **每个 SVG 元素的画布尽可能小，不要和视频画幅一样大。** `viewBox` 只框住元素本身，叠加层 `frame` 用对应分数；底图也拆成对象；引擎自动做（`engine/bbox.py`）；手画的 SVG 用 `tools/tight_svg.py`。

（这三条也已写进姊妹包 `F-stickman-family`。）

## 怎么用（换主题）

1. 读 `flow.md`、`pitfalls.md`、`engine/README.md`。
2. 用 `prompts.md` 组 1 写脚本，同时写分镜表 JSON（照 `examples/procrastination/storyboard.json`），用户确认脚本。
3. 报价（只有 TTS 花积分），让用户听 3 个候选声音；配音时**文字写成一整行**。
4. 导出纯音频 → 静音检测 → `python3 -m engine.timing`。
5. 一个场景一个场景地 `python3 -m engine.build --scene N` → `engine.lint_svg` → `engine.render`，联络图给用户确认。
6. **样片关口**：场景 1 的 `plan.json` 在 VN 里端到端执行，用户连续看一遍。
7. 全片 build → 按 `plan.json` 执行 → 响度 → 用户看（**先 `get_project_changes`**）→ 导出和自检。

## 使用规则

1. 本包没有第三方参考素材；画面、脚本、脚本里的比喻都是这条样片的内容，换主题时不要照抄。
2. 资源顺序：VN 预设 → 自己生成的 SVG → 本地工具。耗积分的步骤（TTS）先报价、得到同意；不用 CawCut。
3. **配音会把旁白文字发到 VN 云端**，执行前要问用户。
4. 用户会在 VN 里直接改项目，回来先读变更再动；**一个 VN 项目同一时间只让一个会话动**。
5. 发布用 VN 预设声音和音效之前，请确认 VN 的授权条款。

## 状态

- 版本 0.3.2，2026-11-27。
- **v0.3.1 第二条样片已跑通并导出**：《如何停止拖延》（16:9，48.1 秒，中文）走 `add_svg` 手画路线，53 个紧凑画布叠加层、30 条单行字幕、17 个音效；导出 1080p 30 fps 实测 −16.4 LUFS / −1.0 dBTP；配音 1.63 积分。用户在 VN 里看过，认为没问题。**黑帧检测已做（VN `extract_frame` 97 帧 + `check_black_frames.py`，无黑帧）。仍未做**：连续播放听音效位置、冷启动（同会话做的）。运行笔记见 `pitfalls.md`「第二次完整运行」。
- **v0.3 画风已验证**：5 个主题都能生成全片，`lint_svg` 按各自配色 0 问题；A2.1（场景 1）、B3、B1 各镜头在 VN 测试项目里显示正确（背景纹理、填色衣帽、手绘抖动、表情）；17 个测试通过。A1 深色只在本地渲染过；B1 没有中文手写字体（VN MCP 没搜到，空搜索≠没有，请在 VN 里确认）。
- **v0.2 引擎已验证**：11 个测试通过（含用第一条样片的实测停顿回测时间映射：17 句起点与手工结果一致）；示例分镜表 16 镜头生成、`lint_svg` 0 问题、本地联络图目视检查；场景 1 的 `plan.json`（紧凑画布图层 + 关键帧）在 VN 测试项目里执行，位置与合成图一致。
- **v0.2 未验证**：没有用引擎做完一整条视频；`inline` 路线、字幕和音效步骤、pivot 层的旋转/缩放没在 VN 里跑过；竖屏只能生成，没做过构图。
- **v0.1 已验证（VN 1.8.0）**：SVG 底图与叠加层、元素关键帧（位移、透明度、缩放、绕自身中心的旋转）、单行字幕、画内文字、隐藏带声音的长字幕且声音保留、预设音效、响度 −16.2 LUFS / −1.2 dBTP（导出纯音频实测）；`tools/` 在干净目录里重跑通过。
- **未验证**：没有冷启动运行（`vn.verification.cold_starts` 为 0）；动效只抽帧看过，没连续播放，声音由用户试听；竖屏版没做；Helen Sun 声音没有重试。
- **已知缺口**：门只能"滑入"，不能真摆动；火柴人的手和表情靠画内文字补足；按字数估算时间最大差约 1 秒（要用实测停顿）。

## Windows 与 macOS

- 文档里的命令写的是 `python3`：Windows 上换成 `python`（或 `py -3`），其余相同。
- `engine/render.py`（出 PNG 和对比图）要 macOS 的 qlmanage 和系统 ffmpeg；`engine/pose_sheet.py` 的 PNG 只在 macOS 上出，其他系统只出 SVG。Windows 上把 `plan.json` 放进 VN 里看，用 VN MCP 抽帧。
- `tools/make_compare.py`、`tools/check_black_frames.py` 需要 Pillow（`pip install pillow`）；`make_compare.py` 的中文字体在 macOS 和 Windows 上自动找，找不到时把字体文件作为第三个参数。
- 文档里写成 `~/Movies/...` 的是 macOS 位置；Windows 上用 VN MCP 报告的文件夹（`get_workspace`）。计划文件里的路径必须是绝对路径（Windows 是 `C:\...`）。

## 变更记录

- 0.4（2026-11-27）：新增 3 个画风主题：BP 蓝图（网格底图 + 关节人偶）、CB 黑板粉笔（抖动白线 + 灰痕 + 木框 + 表情）、IT 图标信息图（实心图标人 + 点阵）。`svgkit.background_svg` 加 `blueprint` / `chalkboard` / `dots` 三种底图；`stickman.figure` 加 `joints` 选项和 `pictogram` 画法；测试 21 个通过；8 种画风对比图。这三个主题还没进过 VN。

- 0.3.2（2026-11-27）：黑帧检测改成纯 VN 方案：`extract_frame` 抽帧 + 新增 `tools/check_black_frames.py`（项目 40 实测 97 帧无黑帧）；`flow.md` 第 14 步、`style-card.md` 的 VN 可行性表和验收清单、`pitfalls.md` 同步。

- 0.3.1（2026-11-27）：并入项目 40 的运行笔记（`pitfalls.md` 新增「第二次完整运行」一节；新增 `examples/motion_plan_project40.py`：紧凑画布下用绝对中心算关键帧）；`manifest.json` 的 `vn.verification.runs` 记为 2。

- 0.3（2026-11-27）：加画风主题：A1 深色、B1 极简手绘（纸 + 方格 + 抖动线 + 表情）、A2.1 极简科技（帽子 T 恤火柴人 + 透视地格 + 玻璃卡）、B3 复古电视（剪影 + 扫描线）。颜色改为按角色写、由 `tokens/themes/*.json` 解析；`lint_svg` 按文件的主题检查配色；背景纹理作为唯一的全画面层；新增 6 个测试和对比图。
- 0.2（2026-11-27）：加分镜表驱动的引擎 `engine/`：零件库（姿势 4×13×7、43 个道具）、15 个动效预设（绑定默认音效）、实测停顿 → 每句时间（`timing`）、分镜表 → 紧凑画布图层 + 单行字幕 + `plan.json`（`build`）、A1 规则检查（`lint_svg`）、本地渲染联络图（`render`）、姿势/道具表（`pose_sheet`）、11 个测试；流程改为先配音量时间再画、加样片关口；新增交接模板；示例分镜表《如何停止拖延》。规则 3（画布尽可能小）由另一个会话写入，引擎按它实现（底图每个对象单独成层）。
- 0.1（2026-11-27）：首版。从《如何提高专注度》的完整制作过程整理：14 步流程、风格卡、5 组提示词、踩坑清单、工具脚本、16 镜头的 SVG 与图层、示例脚本。用户在 VN 里把字幕字号改成 11.2、微调了画内文字，已按最终值写入风格卡。


## 使用前须知

- **需要**：Python 3（`engine/`、`tools/` 里的程序，Windows 上用 `python -I`）、已装好的 vn-design 和打开 MCP 服务的 VN 桌面端。
- **计划**：这是自带引擎的包，`vn-design plan` 不生成它的 VN 调用，只列出包声明的积分和上传步骤。运行包里的 Python 程序前，智能体要先告诉你要运行哪些，你同意后才运行；请只运行来自可信来源的包。
- **费用和上传**：旁白用 VN 的 TTS，约 0.008 积分一个字，并把旁白文字发到 VN 云端。画面、字幕、音效免费。
