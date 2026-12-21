# 入轨脚本 `vn_plan.py`

把一份**分镜表**（JSON）算成一份**可直接执行的 VN MCP 调用计划**。它**不连接 VN**，也不处理令牌；只做两件事：

1. **提前算好所有数字**：页面时间、字幕分块与时间、标题左对齐的 x、进度条分段、数字滚动的关键帧、叠加层位置。
2. **按固定顺序列出调用**，让代理照着执行，不再临场摸索。

输出到 `--out` 目录：`plan.json`（有序调用，参数已填好）、`captions.srt`、`report.md`（数字 + 检查警告）。

## 用法

```bash
python3 -I tools/vn_plan.py build SHOT_TABLE.json \
  --profile tools/profiles/steps-tutorial.json \
  --out ./out --font-dir /path/to/fonts \
  --var INBOX=~/Movies/VN/MCP/inbox
```

- 用 `-I`（隔离模式）运行，只需 Python 标准库。**字体不用自己提供**：脚本默认读 VN 自带的字体文件（`/Applications/VN.app/Contents/Resources/FlowFontResources.bundle/FontResources`），标题宽度因此是精确的；VN 里「首次使用才下载」的字体要先在 VN 里用过才会出现，找不到时退回估算，`report.md` 会写明。也可用 `--font-dir` 或环境变量 `VN_FONT_DIR` 指定。需要 Pillow 才能算精确宽度。
- `--scene ID`：只为这个 SCENE 出计划（**20 秒样片 = 第一个 SCENE**）；时间会平移到从 0 开始，配音用 `trimStartSec` / `durationSec` 截出对应段。
- `--var NAME=VALUE` 替换分镜表里的 `${NAME}`，这样示例表里没有个人路径。

## 分镜表字段

顶层（另有 `assets`：`characters` / `scenes` / `props`，每项 `{id, path}`）：`title`、`canvas`、`aspect`、`background_image`（纸色底图）、`narration`（`path` + `segments: [{start,end,text}]`，**时间来自配音转写，文字用脚本原文**）、`shots`。

每个镜头：

| 字段 | 含义 |
|---|---|
| `id` / `kind` | 名称；`step` 会得到进度条、`STEP n` 标签、两行标题 |
| `start` / `end` | 秒，取自配音回写的时长；相邻镜头必须首尾相接 |
| `media` | `{"type":"bg"}`（纸色底）或 `{"type":"image","path":…,"crop":{…}}` |
| `title` | 标题行；用 `*…*` 标记强调词（陶土色斜体），如 `["Turn on","*MCP Server*"]` |
| `title_align` / `title_y` / `title_size` | 居中标题（如 `Save.`）、纵向位置、字号 |
| `title_inline` | 同一行拼接，如 `["So","*easy.*"]`，整体居中 |
| `count_to` / `count_at` | 数字滚动到 N、起始秒（终点必须等于步骤数）|
| `scene` | 所属 SCENE，`--scene` 按它挑镜头 |
| `uses` | 引用的元素资产，如 `["scene:desk","prop:phone"]`；不在 `assets` 里会警告 |
| `overlays` | `[{path, frame:{x,y,width,height}, start?, end?}]`，如可替换的截图卡片、动画 WebP |

## 字体和字幕样式：从 VN 资源库里选

配置里的字体、字幕样式都是 **VN 资源 id**，不是文件：
1. 用 VN MCP `search_resources` 选：`kind=font`（按用途、语言搜）、`kind=caption_style`（字幕模板样式，如 `default`、`shadow`、`black_fill`、`active_word`、`word_by_word`…）、需要时 `kind=text_template`（标题模板）。不确定时用 `includePreview` 出预览图让用户挑。
2. 把选定的 id 写进配置：`fonts.*`（如 `Inter-Bold`）、`captions.style_id`（如 `default`）。`override_style: false` 表示完全用该预设的字体和颜色，只设位置和字号；`true` 表示在预设上再改字体、颜色（本包 `steps-tutorial` 用的是自定义配色）。
3. 要注意：字幕预设的高亮色是固定的（如 `active_word` 是黄色），MCP 改不了；要改色得在 VN 里手动改一次。
4. 配置里记录资源目录版本（`search_resources` 返回的 catalog），以后资源库变了可以核对。

## 代理执行计划的规则

1. 按 `plan.json` 的顺序执行，每次调用的 `args` 已是最终参数。
2. 变量绑定：`create_project` 的 `projectId` → `$projectId`；`changedItemIds` 按顺序 → `$clip[0..]`；每个 `add_text` 的 `save_as` 名 → `$text[名]`；`import_srt` 返回的字幕 → `$caption[0..]`。
3. `import_srt` 的 `.srt` 要放在 VN 能读的文件夹（Movies 或其收件箱），先复制。
4. 每一步带上最新的 `expectedRevision`；遇到 `revision_conflict` 先读改动再重试，**不覆盖用户在 VN 里的改动**。
5. 最后执行 `preview_frames`，**逐帧看**，对照分镜表；检查没做的项要如实说。

## 已验证到什么程度

- **回归测试（2026-11-23 起）**：用示例分镜表生成，对照手搭的 VN 项目 33：标题 x 差 ≤ 0.006、字幕 49 块与手搭 SRT 完全一致、进度条分段和数字滚动关键帧一致。
- **从零搭一遍（2026-11-26，VN 1.8.0，新项目 37「VN MCP + Claude Code (plan run)」）**：按 `plan.json` 的顺序执行 44 个调用（建项目、背景、配音、13 个叠加层、22 个文字、4 组数字关键帧、字幕导入和样式、字幕动画、7 个转场、预览）。9 个时间点的预览和项目 33 对上：钩子页、So easy 与数字 1→4 滚动、4 个步骤页（进度条、STEP 标签、标题、截图卡片）、Save 书签、Comment 页。
- **这次跑出的问题（都已修）**：① 最后一个叠加层比主轨多 2 ms，被 VN 拒绝（`overlay would end after the main track`）——脚本现在把所有叠加层和文字截到主轨内；② 居中标题（`Save.`、`Comment`）对齐写成了 `left`——改为 `center`；③ 示例分镜表里最后一页误用了生成图当底，改成纸色底。
- **新发现（VN 1.8.0）**：`update_text` 新增 `activeWordColor`，可以设置字幕「当前词」的颜色（仅 `active-word` 一类动画）。教程配置现在设成陶土色 `#D46848`，不再需要在 VN 里手动改；预览里高亮词已是陶土色。
- **没做**：没有导出；音画同步没听；`stickman-captions` 配置和字幕预设（`style_id`）的计划参数没跑过；这次不是冷启动（同一个会话里做的）。

## 限制

- 只有 `steps-tutorial` 配置是在 VN 里验证过的；`stickman-captions` 的位置来自风格卡，未验证。
- 不处理动画 WebP/SVG 的渲染（见 `reusable/animations` 的思路，另行渲染后在 `overlays` 里引用）。
- 不连接 VN，没有令牌；VN MCP 不支持的批量（逐个 `add_text`、`set_keyframes`、`set_transition`）仍是逐条调用，脚本只保证参数一次算对。

## 0.15 新增小工具（标准库，用 `python3 -I` 运行）
| 工具 | 作用 |
|---|---|
| `panel_crops.py IMAGE ROWS COLS [INSET]` | 找宫格图真实分隔线，输出每格安全的 16:9 裁切（分数）。白底场景要核对 |
| `audio_segments.py INPUT.json` | 把句子对应到旁白的说话段（静音列表），按场景给出 `trimStart/End`、`atSec` 和每句时间；数量对不上时按字数估算并标 `estimated` |
| `check_audio_items.py ITEMS.txt` | 读 `get_project view=items include=["audio"]` 的文本，检查旁白有没有重叠，有则退出码 1 |

## 0.16 新增工具（都是标准库，`python3 -I`）
| 工具 | 作用 | 用法 |
|---|---|---|
| `split_script.py` | 把混写的脚本拆成 **旁白 / 屏幕文字 / 画面提示**：`[…]` 是画面提示（每个提示开一个场景），整行引号是屏幕文字（不念），其余是旁白；输出 `narration.txt`（给 Script 节点）、`scenes.json`、`summary.md`（词数和时长估算）| `split_script.py SCRIPT.txt --out DIR` |
| `chunk_srt.py` | 把长字幕切成单行短条：英文默认每行 ≤36 字符、中文 ≤18 字；优先在标点处切，时间按字数分；碎片短于 0.8 s 时允许行稍长（最多 +12 字符）| `chunk_srt.py IN.srt OUT.srt [--lang zh]` |
| `placeholders.py` | **占位登记表**：搭建时登记每一处编造的文案、数字、名称、图标，发布前逐条核销；`check` 有未处理项时退出码 1；`md` 出交接文档用的表格 | `placeholders.py placeholders.json add/list/resolve/check/md` |
| `estimate.py` | 运行前的**积分区间**预估：旁白词数、场景数等；用实测单价（Storyboard 3.7、角色图 1.4、TTS 约 0.13/词），TTS ±25%，其余 ±10%；不含视频节点 | `estimate.py --words 230 --scenes 9` |
| `make_share.sh` | 出**分享 zip**：排除 `local.json` 等，在副本上跑 `check_manifest --public`，提示可疑的编号，最后打包 | `tools/make_share.sh [输出目录]` |

示例：`example/launch-script-example.txt`（虚构产品的脚本）。

## 0.17 新增工具
| 工具 | 作用 | 用法 |
|---|---|---|
| `check_black_frames.py`（0.19）| **黑帧 / 空白帧检查**：读 VN `extract_frame` 取出的 `frame_*.png`（每 0.5 秒一帧），量每帧亮度，有异常退出码 1；不需要 ffmpeg（需要 Pillow）| `check_black_frames.py <…_frames 文件夹> [--dark 100]` |
| `tight_svg.py`（0.18）| **画布尽可能小**：读 `{名字: SVG 内部标记}`，算每个图层的包围盒（含描边内边距），输出紧凑 `viewBox` 的 SVG 和叠加层 `frame` 分数；坐标不变，只改 `viewBox` | `tight_svg.py layers.json OUT_DIR` |
| `split_captions.py` | **字幕默认一行**：把旁白按语义拆成单行短语（先逗号/顿号，再连接词，最后在"的/了/在"之后，"的话/的时候"不拆开，默认上限 14 个汉字），可按字数分配时间；`--check SRT` 检查有没有会换行或过长的条目（有则退出码 1）。和 `chunk_srt.py` 的分工：这个在**写字幕时**按语义拆，`chunk_srt.py` 批量切**已有** SRT | `split_captions.py "整句旁白" [--max 14] [--times START END]`；`split_captions.py --check captions.srt` |


## 入轨脚本还没覆盖的能力（0.15 的实测缺口）
这次发布片（横屏、旁白分段放置、宫格图当叠加层）手动搭完了，下面这些入轨脚本都**不支持**，是后续要补的：
1. **横屏配置**：字幕位置、标题栏、进度条的坐标全是竖屏的。
2. **"宫格第几格 → 叠加层 + 裁切"**：分镜表里直接写 `grid: {image, rows, cols, panel}`，脚本调用 `panel_crops` 算裁切并带推近关键帧。
3. **旁白分段放置表**：按场景写 `source_in/out`、`at`，并在加完后自动做重叠核对。
4. **字幕主文件**：从分镜表生成全片 SRT，重新导入时自动补 `update_text` 样式。
5. **无旁白段和音效**：快速问答等只有画面的段落、按事件点触发的音效。
6. **叠加物对齐**：给"空位"一个名字和比例坐标，设备图按名字放进去。

