# tools：v0.1 脚本（第一条样片用的；新视频请用 `../engine/`）（标准库 Python 3，已在干净目录里重跑通过）

把整个 `tools/` 复制到新项目目录（例如 `~/Movies/<项目>/tools/`），脚本会在它的**上一级**生成 `svg/`、`layers/`、`captions.srt`（VN 只能读 Movies、Pictures 和它的工作区，所以放在 Movies 下）。**直接在包里运行会往包里写文件，别这样。**

| 脚本 | 作用 | 备注 |
|---|---|---|
| `make_svgs.py` | **共用零件**：颜色、线宽、`path/circle/rect`、`room()`（桌椅地面钟纸堆）、`seated()`、图标（手机、聊天气泡、铃铛、窗口）、箭头、便利贴；并生成场景 1 的整幅 SVG（旧版，无图层）| 换风格主要改这里 |
| `make_scene1.py`…`make_scene4.py` | 每个场景的镜头函数，返回命名图层 `[(名字, SVG 内容, 是否会动)]`；写出整幅合成图 `svg/sN_*.svg`、底图 `layers/*_base.svg`、元素图层 `layers/*_<元素>.svg`；`make_scene1.py` 和 `make_scene3.py` 另外写出旋转用的小图（钟的指针、计时器指针）| **换主题时改这几个文件**；`make_scene2.py` 里有 `standing()`、`floor()`、`layer_svg()` |
| `shot_times.py` | 按字数估算镜头起止（输入 VN 返回的大段起止）| 误差最大约 1 秒，仅作占位 |
| `measured_times.py` | 用**实测句子起止和逗号停顿**写 `shot_times.json` 和 `captions.srt` | 数据在脚本顶部的 `S`、`COMMA`，换主题时按 `analyze_audio` 的静音检测结果重填 |
| `make_srt.py` | 按估算时间生成字幕（旧）| 有实测数据就用 `measured_times.py` |
| `split_captions.py` | **规则 2 的工具**：把旁白按语义拆成单行短语（先逗号/顿号，再连接词，最后在"的/了/在"之后；"的话/的时候"不拆开；默认上限 14 个汉字），可按字数分配时间；`--check SRT` 检查有没有会换行或过长的条目（有则退出码 1）| `python3 split_captions.py "整句" [--max 14] [--times 起 止]`；`python3 split_captions.py --check captions.srt` |
| `tight_svg.py` | **规则 3 的工具**：读一份 `{名字: SVG 内部标记}`，算每个图层的包围盒（含描边内边距），输出紧凑 `viewBox` 的 SVG 和叠加层 `frame` 分数；坐标不变，只改 `viewBox` | `python3 tight_svg.py layers.json OUT_DIR` |
| `times_from_silence.py` | 通用版时间脚本：输入句子起止和 `analyze_audio` 的静音表，输出 `shot_times.json` 和单行字幕 `captions.srt`（用 `split_captions.py` 拆句）。给手画路线用；**从静音表映射到句子以 `engine/timing.py` 为准**（项目 40 上两者 17 句起点完全一致）| `python3 times_from_silence.py timing.json` |
| `check_black_frames.py` | **黑帧 / 空白帧检查**：读 VN `extract_frame` 取出的 `frame_*.png`，量每帧亮度（需要 Pillow）；有异常退出码 1 | `python3 check_black_frames.py <…_frames 文件夹> [--dark 100]` |
| `retime.py` | 把每个元素的关键帧按"镜头内偏移 × 新时长/旧时长"重算，输出 `retime_payload.json`（主轨片段、叠加层、关键帧）| 里面的元素清单 `E` 是这条样片的；换主题时按新镜头改 |

## 流程里怎么用

1. 画 SVG：`python3 make_scene1.py`（一个场景一个场景地跑，用户确认后再画下一个）。
2. 配音后导出纯音频 → `analyze_audio`（silence，−38 dB，0.2 s）→ 把结果填进 `measured_times.py` 顶部 → `python3 measured_times.py`。
3. `python3 split_captions.py --check ../captions.srt`（确认没有会换行的字幕）后，再 `python3 retime.py` → 按 `retime_payload.json` 调 VN：`add_clips`（主轨 `_base.svg`）→ `add_overlay`（叠加层，注意最后一个叠加层要比主轨短 0.01 秒以上）→ `set_keyframes`。
4. `captions.srt` → `import_srt`。

## 已知限制

- `retime.py` 不会自己调 VN：关键帧要由代理逐个 `set_keyframes`（这次 35 次）。
- 脚本里的坐标是 1920×1080 的绝对像素和 0–1 的叠加层分数；改画幅要重算。
- `measured_times.py` 只对这条样片的句子写好了；它是样例，不是通用工具。
