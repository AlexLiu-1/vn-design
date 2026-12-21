# engine：分镜表驱动的 SVG 火柴人引擎（v0.2，标准库 Python 3.11）

**一份 JSON 分镜表 → 合成图、底图、元素图层、单行字幕、VN 执行计划（`plan.json`，参数全部算好）。** 换主题只改分镜表，不改代码。对标 F 包的 `vn_plan.py`。

在包目录下运行（`python3 -m engine.<模块>`）；输出放到项目目录（例如 `~/Movies/<项目>/build`），不要写进包里。

| 模块 | 作用 |
|---|---|
| `svgkit.py` | 画布（`Canvas(w, h)`，坐标用 0–1 分数，尺寸用"1080 短边"的设计单位）、颜色令牌（来自 `tokens/tokens.json`）、线条/圆/矩形、整幅图 `doc()`、旋转用小图 `pivot_doc()` / `pivot_frame()` |
| `stickman.py` | 火柴人：**身体 × 手臂 × 腿**组合（4 × 13 × 7），按**髋部**定位，可缩放、翻转；按主题画成线条 / 帽子 T 恤 / 剪影，B1 可加表情；`hip_on_floor()` 让脚踩在地面线上 |
| `props.py` | 43 个道具和图标（桌椅、沙发、钟、计时器、山、台阶、门、手机、笔记本、杠铃、便利贴、对话框、想法泡、电量、大脑、铃铛、对勾、红叉、箭头、光线、火花、问号、汗滴、虚线、任意多边形 `poly`…）|
| `motions.py` | 15 个元素动效预设，每个绑定默认音效（落入→啵、滑动→呼、揭示→叮）|
| `timing.py` | 把 `analyze_audio` 的静音检测结果对到每句旁白和逗号停顿（实测）；或按字数估算（占位）|
| `build.py` | 分镜表 + 时间 → 全部文件和 `plan.json`、`report.md` |
| `lint_svg.py` | A1 规则检查：颜色只能是令牌、无 `<text>`、线宽在规定集合、路径不出画布、无渐变/滤镜 |
| `render.py` | 本地把 SVG 渲染成 PNG + 联络图（macOS `qlmanage` + 系统 ffmpeg），不用导进 VN 就能看 |
| `pose_sheet.py` | 生成姿势表和道具表：`reusable/pose-sheet/`（本包自己的"stickmanly"）|
| `tests/` | `python3 -m pytest -q engine/tests -c engine/tests/pytest.ini`（9 个测试，含用第一条样片的实测停顿验证时间映射）|

## 画风主题（v0.3）

同一份分镜表可以换画风：分镜表顶层写 `"style": "B1"`，或 `engine.build --style B1`。主题文件在 `tokens/themes/`（配色、线宽、火柴人变体、背景纹理、字幕和字体），引擎里的颜色都按"角色"写（`ink` / `red` / `blue` / `bg` 等），画的时候按主题换成具体颜色。对比图：`reusable/themes/compare.jpg`。

| 主题 | 画面 | 火柴人 | 背景（唯一允许的全画面 SVG）| 字幕 / 画内文字字体 |
|---|---|---|---|---|
| `A1-light`（默认）| 纯白底、黑线、红=干扰、蓝=专注 | 空心圆头无脸 | 无（主轨白色色块）| 思源黑体 Bold |
| `A1-dark` | 近黑底 `#0C0C0C`、白线、亮红亮蓝 | 同上（白线）| 无 | 思源黑体 Bold |
| `B1` 极简手绘 | 暖白纸 `#FDFDFC`、淡方格、线条轻微抖动（像手画）、线宽 ×0.8 | 头小、四肢长 1.1 倍（更细长）；**可以有表情**（分镜表 `"face": "neutral/happy/sad/worried/shock"`）| 64 px 淡方格 | 仓耳舒圆体 W05（VN MCP 没找到中文手写体，这是最接近的；英文用 Caveat-Bold）；字幕深墨字 + 纸色底 |
| `A2.1` 极简科技 | 近白影棚、浅灰透视地格、青蓝强调 | **红色针织帽 + 黄 T 恤 + 黑短裤**，细线四肢 | 透视地格（地平线 0.62）| 思源黑体 Bold；`glass_card` 道具 = 空白玻璃卡（界面、截图放在上面用 VN 叠）|
| `B3` 复古电视 | 近黑底、白剪影、克制的扫描线 | **实心白头、粗线四肢**（剪影）| 6 px 扫描线 | 仓耳与墨 W04（方正有力，像海报字）|
| `BP` 蓝图（v0.4）| 深蓝图纸 `#0E3F73`、白色细线（线宽 ×0.85）、淡青蓝=专注、珊瑚=干扰 | 同 A1 线条人，**髋、膝、肘加小圆关节**（像绘图人偶）| 32 px 网格，每 4 格加粗，内边框 | 思源黑体 Bold |
| `CB` 黑板粉笔（v0.4）| 墨绿黑板、粉笔白线（抖动 2.0）、粉蓝=专注、粉红=干扰 | 头小、四肢 1.05 倍，**可以有表情**（同 B1）| 粉笔灰痕（纯色椭圆，不用滤镜）+ 木框 | 仓耳舒圆体 W05（同 B1，未找到中文粉笔体）|
| `IT` 图标信息图（v0.4）| 暖纸 `#F7F4EC`、深蓝实心人形、红蓝点缀（线宽 ×1.25）| **实心圆头与躯干分离、粗圆头四肢**（洗手间标识式图标人）| 48 px 点阵（很淡）| 思源黑体 Bold |

- 表情只在允许表情的主题（B1）里画，其他主题自动忽略 `face`，所以同一份分镜表可以通用。
- A2.1 里衬衫在手臂下、短袖在手臂上；帽子不画绒球（A2 锚点）。
- 背景纹理是一整张全画面 SVG（规则 3 的例外：纹理本来就铺满画面），在 `plan.json` 里作为最底下的叠加层，从头到尾一次加；纯色背景直接用主轨色块。
- 加新主题：复制一个 `tokens/themes/*.json` 改配色和参数；要新的火柴人画法或背景纹理，在 `stickman.figure` 的 `variant` 或 `svgkit.background_svg` 里加一个分支。
- v0.4 新增 BP、CB、IT：都只在本地渲染和 `lint_svg` 检查过（0 问题），没进过 VN。对比图 `reusable/themes/compare.jpg`（8 种，生成脚本 `tools/make_compare.py`）。
- 已验证：5 个主题都能生成全片、`lint_svg` 0 问题（按各自的配色检查）；A2.1（场景 1）、B3、B1（各 1 个镜头）在 VN 测试项目里显示正确。A1-dark 只在本地渲染过。

## 一条视频怎么跑

```bash
cd ~/Movies/StylePacks/stickman-svg-layers
B=~/Movies/<项目>/build
# 1. 静态关键帧（不需要配音）：一个场景一个场景地出图给用户确认
python3 -m engine.build <分镜表>.json --out $B --scene 1
python3 -m engine.lint_svg $B/layers
python3 -m engine.render $B/composites --sheet $B/scene1.jpg
# 2. 配音后（VN generate_tts，文字一整行）→ 导出纯音频 → analyze_audio silence(-38 dB, 0.2 s) → 存成 silences.json
python3 -m engine.timing <分镜表>.json --silences silences.json --vo-end <旁白结束秒> -o $B/timing.json
# 3. 样片关口：第一个场景端到端
python3 -m engine.build <分镜表>.json --timing $B/timing.json --out $B/scene1 --scene 1
# 4. 全片
python3 -m engine.build <分镜表>.json --timing $B/timing.json --out $B/full
```

然后代理**按 `plan.json` 的顺序**调用 VN MCP（见下"执行计划的规则"）。

## 分镜表（JSON）

```json
{
  "title": "…", "canvas": {"w": 1920, "h": 1080},
  "narration": ["整句旁白一。", "整句旁白二。"],
  "shots": [
    {"id": "1.1", "scene": 1, "sentences": [0],
     "base":   [ {"prop": "floor"}, {"figure": {"x": 0.27, "floor": 0.796, "arms": "down"}}, {"prop": "mountain", "x": 0.68, "y": 0.796} ],
     "layers": [ {"name": "qmark", "elements": [{"prop": "question_mark", "x": 0.31, "y": 0.17}],
                  "motions": [{"preset": "drop_in", "at": 0.3}]},
                 {"name": "flag", "elements": [{"prop": "flag", "x": 0.68, "y": 0.3056}], "motions": []} ],
     "texts":  [ {"content": "懒", "x": 0.43, "y": 0.33, "size": 44, "color": "red", "at": 0.4} ]}
  ]
}
```

- `narration`：**每句一项**，送 TTS 时连成一整行。`sentences`：这个镜头对应哪几句（镜头从第一句前 0.12 秒开始）。
- `base`：不动的东西（**规则 1**）。`layers`：会动或**可能要动**的元素，每层一个名字；`motions` 为空也照样拆层（以后加动效不用重画）。
- 元素：`{"prop": 名字, "x", "y", "s", …道具参数}` 或 `{"figure": {"x", "y" 或 "floor", "body", "arms", "legs", "s", "flip", "col"}}`。坐标都是画布分数。道具和姿势的名字见 `reusable/pose-sheet/INDEX.md`。
- **要旋转或缩放的层**加 `"pivot": [x, y]`（旋转/缩放中心，分数）和 `"box": [宽, 高]`（设计单位，要装得下元素）；引擎会生成以 pivot 为中心的小图并算好叠加层 `frame`。全画面层做缩放/旋转时 `report.md` 会警告。
- `texts`：画内文字（VN 文字项，不进 SVG），淡入，可加 `rotation`。
- 颜色写 `ink` / `red` / `blue`（令牌），不要写 hex。

## 动效预设（`motions.py`）

| 预设 | 做什么 | 默认音效 | 常用参数 |
|---|---|---|---|
| `drop_in` | 从上方落下并淡入 | 啵 | `dy` 0.05、`dur` 0.3 |
| `pop_from` | 从偏移处弹回原位并淡入 | 啵 | `dx`、`dy` |
| `fade_in` / `fade_out` | 淡入 / 淡出 | 无 | `dur` |
| `scale_pop` | 由小放大回弹（只用于 pivot 层或画面中心的元素）| 叮 | `start` 0.5 |
| `slide_in` | 偏移处出现后滑入原位 | 呼 | `dx` 0.12 |
| `slide_to` | 从原位滑到新位置并停住 | 呼 | `dx`、`dy` |
| `jiggle` | 左右快抖，回到原位 | 无 | `amp` 0.004、`count` |
| `tremble` | 持续发抖 | 无 | `amp` 0.003、`dur` |
| `blink` / `breathe` | 透明度起伏 | 无 | `low`、`period`、`count` |
| `walk` | 向右走并带起伏 | 无 | `dx`、`steps`、`step` |
| `rotate` | 绕中心旋转（pivot 层）| 无 | `deg`、`dur` |
| `grow` | 从 1 放大到 `to`（pivot 层，pivot 放在物体底部）| 无 | `to`、`dur` |
| `drip` | 落下并淡出，重复 | 无 | `count` |

`at` = 相对镜头起点的秒数；同一层的多个动效按时间合并，后一个从前一个停下的位置继续。每个预设都可以用 `"sfx": null / "pop" / "whoosh" / "bling"` 改音效；"叮"超过 2 次 `report.md` 会警告。**没有整幅画面入场/出场/转场的预设。**

## 两条路线（`--route`）

| | `files`（默认）| `inline` |
|---|---|---|
| 主轨 | 每镜的 `_base.svg` | 白色色块 |
| 元素 | `add_overlay`（每次最多 30 个）| 每层一次 `add_svg`（SVG 源码直接进 VN，可用 `update_svg` 按 id 改）|
| 调用数 | 少 | 多（每层一次）|
| 适合 | 镜头多 | 镜头少、要在 VN 里随手改 |

## 执行计划的规则（代理）

1. 先 `get_project_changes`（有人在 VN 里改过就先告诉用户）；**一个 VN 项目同一时间只让一个会话动**。
2. 按顺序执行 `calls`；`save` 的名字绑定返回的 id（`add_overlay` 的 `changedItemIds` 按顺序对应 `save` 列表）；参数里的 `$名字` 换成对应 id，`$projectId` 换成项目编号。
3. 带 `for_each` 的步骤（隐藏带声音的长字幕）要先 `get_project view=captions` 拿到那几条的 id 和起止；**在 `import_srt` 之前做**。`$gain` 在量完响度前用 1.0。
4. 最后的 `preview_frames` 要逐帧看；动效手感要看连续播放（导出样片或用户在 VN 里看），并如实说明。

## 已验证到什么程度（2026-11-27）

- 9 个单元/集成测试通过；第一条样片的实测停顿喂给 `timing.from_silences`，17 句的起点和手工结果完全一致，逗号停顿也对上。
- 示例分镜表（`examples/procrastination/`，《如何停止拖延》）16 个镜头全部生成、`lint_svg` 0 问题、本地渲染联络图已目视检查。
- **没在 VN 里执行过 `plan.json`**：同一时间项目 40 正被另一个会话使用，为避免冲突没有跑；pivot 层（旋转/缩放）的 `frame` 计算只在本地验证过。
- 竖屏（`canvas` 1080×1920）能生成，但姿势和道具是按横屏设计的，没有做过竖屏构图。
