# 风格包 stickman-family

> **Stickman 火柴人叙事视频总包**：16 种画面材质（A 模型引擎 8 种、B 代码引擎 8 种）共用一套“一镜一事 + 旁白驱动 + 字幕与音效体系”的叙事骨架。类型：video-style。

素材来自开源仓库 `kaomei/stickman-video-director`（MIT）的公开样片和规范文档。**没有访问 stickmanly.com**（浏览器被组织策略拦截）。

## 先看哪个

| 文件 | 内容 |
|---|---|
| [00-style-board/family-board.jpg](00-style-board/family-board.jpg) | 一张图看懂 16 种风格 |
| [00-style-board/flow-v3.png](00-style-board/flow-v3.png) | 制作流程图 |
| [style-card.md](style-card.md) | 风格卡：核心 vs 可调、五段式骨架、16 种风格差异表、节奏/字幕/音频、VN 可行性、验收清单 |
| [prompts.md](prompts.md) | 5 组提示词（脚本、开场结尾、字幕转场、音频、角色锚点与画面）|
| [styles/](styles/) | 每个样片的实测数据（规格、响度、剪辑数、主色）|
| [04-captions/caption-spec.json](04-captions/caption-spec.json) | 各风格字幕位置与字体 |
| [07-audio/loudness.json](07-audio/loudness.json) | 31 个横屏样片的响度实测 |
| [tokens/tokens.json](tokens/tokens.json) | 配色、字体令牌 |
| [01-keyframes/](01-keyframes/) | 3 张推荐的生成参考图（A1.1、A2.1、A4 各一张，MIT 许可，可复用）|
| [tools/README.md](tools/README.md) | **入轨脚本** `vn_plan.py`：分镜表 → 可直接执行的 VN MCP 调用计划（算好所有数字）|
| [flow.md](flow.md) | **制作流程（14 步）**：Idea → 脚本 → 元素资产 → 配音 → 分镜 → 动画三级路线 → **20 秒样片（第一个 SCENE）** → 全片 → 导出；含流程图、资产清单和分镜表字段 |
| [characters/README.md](characters/README.md) | **角色问题先看这里**：去 https://stickmanly.com/ 找角色和姿势；结构、用法、权利边界（索引在 `library-index.json`）|
| [modules/product-launch/](modules/product-launch/README.md) | **产品发布片模块**：火柴人讲产品、设备图和界面在 VN 里叠；分镜语法、界面模板（`templates/`）、占位规则 |
| [pitfalls.md](pitfalls.md) | 踩过的坑：CawCut 网页覆盖、Storyboard 不能单格重跑、VN 字幕和音频的坑、成本 |
| [templates/HANDOFF-template.md](templates/HANDOFF-template.md) | 交接说明模板（长会话成本高，每 3–4 个场景换一次会话）|
| [cawcut/README.md](cawcut/README.md) | CawCut 层：关键帧先行 → 确认 → 视频的流程、费用与注意事项 |
| [manifest.json](manifest.json) | 素材索引、成本与隐私声明、可替换输入 |

## 怎么用

1. 先选风格（和引擎：A 视频模型生成 / B 代码合成）。
2. 用 `prompts.md` 组 1 写脚本（五段式、原速旁白预算），再按风格选字幕和音频规格。
3. **先静后动**：用组 6 在 CawCut 生成**宫格故事板关键帧**（把角色和剧情带进去），用户确认后切分（VN `crop`），再用 CawCut 或其他 AI 视频平台把关键帧做成视频。流程见 [cawcut/README.md](cawcut/README.md)。
4. 在 VN 里做后期：接片段、导入字幕、加音效，统一响度到 −16 ±1 LUFS。

## 使用规则

1. 本包的画面和文档来自 MIT 许可的仓库，可复用并保留许可声明；**样片的音乐可能是 CC BY 4.0，要按署名使用**；不要复制样片的故事、台词、账号标识（如 B5 样片左上角的账号名）和灵感频道的内容。
2. 资源顺序：VN 预设 → 自己的素材 → 本地工具 → AI 生成。耗积分的步骤先报价、得到同意。
3. 会上传用户媒体的步骤（云端识别、TTS、变声）执行前先问用户。
4. CawCut 是 VN 团队的产品，需要登录和积分，且**可选**：本包用它生成关键帧宫格和动画片段；没有它时，用户自己的素材仍可用。
5. 账号私有编号不进公开包；本包没有任何私有编号。

## 状态

- 版本 0.19，2026-11-27。
- **0.18 起第三条硬规则**：③ SVG 每个元素的**画布尽可能小**（`viewBox` 只框元素、叠加层 `frame` 用分数、底图拆成对象，`tools/tight_svg.py`），不要和视频画幅一样大。
- **0.17 起两条硬规则**：① 用 SVG 画镜头时**画的时候就拆图层**（会动或可能要动的元素各成一层，不动的放底图，只对元素做动效）；② **字幕默认一行**，长句在做 SRT 时就拆成语义短语（B5 除外）。细则见 `flow.md`、`style-card.md` 3.3 与第 5 节、`prompts.md` 组 8、`tools/split_captions.py`；一条做完的样片和脚本见姊妹包 [stickman-svg-layers](../stickman-svg-layers/README.md)。
- **已验证**：manifest 检查通过；关键帧已逐张目测；规格、响度、剪辑数、主色均由 ffmpeg 实测。
- **未验证**：没有做过 VN 冷启动运行（`vn.verification.cold_starts` 为 0）；0.15 的发布片（123 秒）是在已有背景下完成的，**没有导出、没有量成片响度**；VN 可行性表大部分“未测”；声音由用户试听，我没有听过。
- **已知缺口**：stickmanly.com 未访问；竖屏样片只有约 10 s 的验收片段；场景检测阈值会漏掉“画内逐步搭出”的节奏（B1/B3/B5）。

## Windows 与 macOS

- 文档里的命令写的是 `python3`：Windows 上换成 `python`（或 `py -3`），其余相同。`tools/` 里的脚本不依赖系统工具；`check_black_frames.py`、`panel_crops.py`、`vn_plan.py` 的字体测量需要 Pillow（`pip install pillow`）。
- 示例里的 `INBOX=~/Movies/VN/MCP/inbox` 是 macOS 位置；Windows 上换成 VN MCP 报告的收件文件夹。计划文件里的路径必须是绝对路径（Windows 是 `C:\...`）。

## 变更记录

- 0.19（2026-11-27）：黑帧检测改成纯 VN 方案（`extract_frame` + `tools/check_black_frames.py`，G 包样片 97 帧实测）；`flow.md` 实测对照同步。
- 0.18（2026-11-27）：新增第三条硬规则"SVG 元素画布尽可能小"：`flow.md` 三条硬规则、`style-card.md` 3.3、`prompts.md` 组 8、`pitfalls.md`、`tools/tight_svg.py`。来源：G 包样片《如何停止拖延》，30 个图层平均画布只占整幅画面 9%，画面与整幅画布完全一致。
- 0.17（2026-11-27）：把"SVG 画的时候就拆图层、字幕默认一行"写进硬规则。`flow.md` 新增「两条硬规则」并在动画章节引用；`style-card.md` 新增 3.3「SVG 画面与图层」判定表，字幕章节和验收清单补充；`prompts.md` 组 3 补一行字幕规则、新增组 8；`pitfalls.md` 补 3 条（字幕必须一行、TTS 文字不能换行、SVG 要一开始就拆图层）；`tools/` 新增 `split_captions.py`（语义拆分字幕 + `--check`）。来源：stickman-svg-layers 的一次完整制作。流程步骤和其他内容不变。
- 0.16（2026-11-27）：新增 4 个工具——`split_script.py`（脚本拆成旁白、屏幕文字、画面提示）、`chunk_srt.py`（长字幕切单行，英文 36 字符、中文 18 字）、`placeholders.py`（占位登记与核销）、`estimate.py`（积分区间预估）；各自在示例数据上测过。文档和流程不变。

- 0.15（2026-11-27）：按一条 123 秒的横屏产品发布片（A2.1 主体 + A2.2 开场）的实际做法更新。**P0**：横屏默认，宫格与分辨率对照表（2K=2752×1536，2×2 每格约 1376×768，2×3 横屏不可用）；每个场景一个独立 Storyboard 节点（Storyboard 不能单格重跑）；宫格切分改为找真实分隔线（`tools/panel_crops.py`，内缩 14 px、推近起点 1.012）；实测价格（Storyboard 3.7、角色图 1.4、TTS 约 0.13 积分/词）；登记验证状态。**P1**：混合风格与组 7 提示词；`火柴人只有细线手脚、不画表情`；`modules/product-launch/`（分镜语法、三张界面模板、占位规则、时间方法）；`tools/audio_segments.py`、`tools/check_audio_items.py`。**P2**：`pitfalls.md`、`templates/HANDOFF-template.md`、流程"实测对照"。入轨脚本的缺口列在 `tools/README.md`。

- 0.15（2026-11-27）：脚本不再输出 `---` 分隔行（`prompts.md` 组 1 的分段规则改为"不加分隔符，整段一个 TTS，需要切段时切成品音频"）；CawCut workflow 的 Script 系统提示词本来就没有这条，旧输出里的 `---` 是上次运行的残留。
- 0.14（2026-11-26）：用入轨脚本在 VN 1.8.0 里从零搭了一遍（项目 37），预览与手搭的项目 33 对上；修了 3 个问题（主轨越界 2 ms、居中标题对齐、示例表末页素材）；新增字幕高亮色 `activeWordColor`（1.8.0 起可由 MCP 设置）。
- 0.13（2026-11-26）：查清 SVG 书签被裁的原因（`fit: fill` 按框比例裁切）；VN MCP 用 `update_overlay fit: "fit"` 即可修好，入轨脚本对 .svg 默认 `fit: "fit"`；SVG 描边须在 viewBox 内。
- 0.12（2026-11-26）：VN 升到 1.8.0，复测 SVG 通过：`add_overlay` 可添加 .svg，`svgColors` 可改色；风格卡、流程和 `tools/README.md` 已更新。
- 0.11（2026-11-26）：按用户要求，角色问题统一引导去 https://stickmanly.com/（流程第 5a 步、风格卡素材表、提示词组 5、`characters/README.md`、workflow 的 LIBRARY PICK）。
- 0.10（2026-11-26）：火柴人本身就是主角，不再有单独的演讲者头像；CawCut workflow 改为由 Idea 选择或生成合适的火柴人（`Stickman design` 节点，含 `S-classic` / `S-bean` 与 LIBRARY PICK），角色图用文字生成；新增 `characters/`，记录用户提供的火柴人参考库的结构（只记结构，不含图片，许可未确认）。
- 0.9（2026-11-26）：CawCut workflow 里新增场景、道具两条独立的资产分支（不与其他节点相连）；视频首帧和 Character REF 换成标有 PLACEHOLDER 的占位图，等待确认的关键帧和用户的头像。
- 0.8（2026-11-26）：记录 SVG 在 VN MCP 1.7.0 的实测结果（不支持，`add_overlay` 拒绝 .svg）和“新版据用户确认支持、待升级复测”，并在 `tools/README.md` 写了复测步骤。
- 0.7（2026-11-26）：入轨脚本默认读 VN 自带字体文件（不用自己提供），并支持 VN 字幕样式预设（`captions.style_id`）；字体和字幕样式一律从 VN 资源库里选，id 记入配置。
- 0.6（2026-11-26）：流程 v3：先出元素资产（角色、场景、道具）再做分镜；先做约 20 秒样片（第一个 SCENE），确认后再做全片，报价关口分样片与全片两道；入轨脚本加 `--scene` 与资产引用检查；流程图换成 flow-v3.png。
- 0.5（2026-11-26）：新增入轨脚本 `tools/vn_plan.py`（含 2 个配置和示例分镜表）；对照 VN 项目 33 的手搭数字做了回归测试；尚未用计划在 VN 里从零搭一遍。
- 0.4（2026-11-26）：新增 `flow.md` 与流程图 `flow-v3.png`：前面加 Idea；配音先于动画；动画三级路线（VN 里做 → WebP/SVG → 询问后开 AI 视频），每镜单独决定；字幕文字取自脚本，不另开一条线；加报价关口、分镜表替换位、导出前自检；VN 入轨由脚本驱动。
- 0.3（2026-11-26）：在 CawCut 里搭出对应 workflow（由用户给的模板复制改成：旁白 → TTS、分镜清单 → 2×3 宫格、3 个静音视频节点）；记录一个 LLM 输出只能连 1 个下游的限制和整条 243 积分的预估；账号私有编号放 `local.json`（分享前删除）。
- 0.2（2026-11-26）：按用户要求加入 CawCut 层——先静后动：宫格故事板关键帧 → 用户确认 → VN `crop` 切分 → 视频生成；新增 `cawcut/README.md` 和提示词组 6；`cawcut.enabled=true`，默认标记 3 张干净帧作生成参考；VN 可行性表改为“VN 做后期，画面由 CawCut/外部平台生成”。
- 0.1（2026-11-26）：首版。16 种风格差异表、五段式骨架、5 组提示词、31 个横屏样片 + 9 个竖屏样片实测。
