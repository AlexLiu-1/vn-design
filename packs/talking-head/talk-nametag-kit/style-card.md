# 口播名牌包 talk-nametag-kit · 风格卡 v0.1

> 一个口播视频里的人物介绍卡（Lower Third）。先看画面里人和物在哪，把卡放到最不挡主体的位置，按画幅定大小和时长，换上姓名和头衔，做成可以在 VN 里继续编辑的项目。
> 数据来源标记：**[measured]** 工具读数或参考画面量出的比例；**[seen]** 看预览帧；**[inferred]** 推断；**[chosen]** 作者的决定；**[unconfirmed]** 没验证。

## 0. 何时使用

**适合**：口播、访谈、课程开场、产品介绍里，需要给出镜人加姓名和头衔的 16:9 或 9:16 视频。

**不适合**：多人同框需要各自加牌；方形、竖版 4:5 或超宽画幅（没有量过）；需要真实磨砂玻璃、斜切模板（VN 的配方块做不到，见第 3 节）。

**必须保留的核心风格**（改了就不是这个包）
- 位置顺序：左下三分位，其次左上，再次左中；竖屏只用左下或左上，**不居中、不压胸口**。
- 横幅比例随画幅：16:9 约 0.33 宽 × 0.15 高，9:16 约 0.53 宽 × 0.085 高，面积占画面 3–6%。
- 底板先进、文字晚 0.1–0.4 s 进、同一时刻结束，出场淡出 0.25 s。
- 全部是 VN 原生项，可编辑：颜色块、文字、遮罩、关键帧；没有 SVG，没有烧录。

**可调参数**：卡片风格（14 种）、卡片位置（左下／左上／左中的 left 和 bottom）、开始时间和时长、姓名、头衔、徽章文字、首字母、深色背景主题。

### 0.1 生成流程（agent 做的事）
1. 识别画面：抽 3–5 帧（卡片出现的时间段里），找出人物主体框、手势范围和重要物品，记成"占用区域"。
2. 判断位置和时长：按第 4 节的顺序挑第一个不被占用的区域，得到 left、bottom；按公式算开始时间和时长；记成 `card.*` 事实。
3. 选卡面：按第 0.2 节的表，按视频的画面风格和内容选一种（整段视频只用一种）。
4. 更换文案：写姓名、头衔、徽章文字、首字母，检查字数；长了就缩短，实在放不下才按比例缩字号。
5. 生成：`vn-design build` 逐阶段（setup、rough、style）执行，每个阶段结尾看预览帧。
6. 质检：对照 checklist C1–C10；深色画面换 dark-bg 主题；再看一遍占用区域。
7. 导出：导出后检查文件，记一次运行到 verification.json。

### 0.2 卡面风格怎么选（14 个变体）
| 变体 | 用在什么视频 |
|---|---|
| `minimal-line`（极简线条） | Bright, calm talking head (creator, interview, course intro); a thin accent line and clean type that stay out of the way |
| `news-bar`（新闻色块条） | Interview, news, commentary: a red name block next to a white title block; loud and clear (an approximation of VN's slanted name-bar template) |
| `dark-card`（深色圆角卡） | General purpose on mid-tone or bright footage; a dark rounded card with a serif name; calm and a little premium |
| `pill-step`（胶囊步骤条） | Tutorials, step-by-step and playful explainers: a yellow pill with a number badge; friendly and bold |
| `avatar-card`（头像卡） | Guests, creators and testimonials: a white card with an avatar circle and initials; friendly, easy to read on any footage |
| `editorial-blocks`（双层编辑块） | Magazine, fashion and brand talk: a solid block with condensed capitals over a colour block; high contrast, graphic |
| `neon-tech`（霓虹科技条） | AI, software, gadgets and launch videos: a deep blue strip with a cyan edge, wide futuristic name and a typed title |
| `cinematic-serif`（电影衬线） | Documentary, brand film and long interviews: a translucent card with an italic serif name, a gold rule and spaced capitals |
| `tag-stack`（标签叠卡） | Interviews, podcasts and panels: a small label (role or topic) on top of a dark card with an italic name and an accent underline |
| `outline-frame`（描边框） | Fashion, travel, lifestyle and art: a light frosted box drawn with a thin outline and a bold serif name; airy and elegant |
| `marker-highlight`（荧光笔高亮） | Vlogs, education and short-form creators: the name is highlighted like a marker stroke, with a plain title under it; lively and informal |
| `social-handle`（社交账号条） | Short-form and creator videos: a white pill with name and @handle plus a coloured follow chip; friendly and social |
| `swiss-badge`（瑞士方块徽章） | Design, architecture, business and product talks: a square accent block with big initials beside a dark panel with a condensed name; sharp and modern |
| `hud-brackets`（取景框角标） | Gaming, gadgets, engineering and sci-fi explainers: two pairs of corner brackets frame a spaced name and a small caps title, no fill |

选择规则（inferred）：明亮日常、创作者、课程 → `minimal-line`、`dark-card`、`avatar-card`、`marker-highlight`、`outline-frame`；访谈、播客、新闻、评论 → `news-bar`、`editorial-blocks`、`tag-stack`；短视频、账号介绍 → `social-handle`；设计、商业、产品 → `swiss-badge`；科技、AI、数码、游戏 → `neon-tech`、`hud-brackets`；纪录片、品牌片 → `cinematic-serif`；教程步骤 → `pill-step`。背景很暗时加 `--theme dark-bg`。

## 1. 设计 token

完整数据在 `tokens/tokens.json`，这里只列名称。

**颜色**（每种风格自己的角色，选了哪个变体就只用它的角色）
| 角色 | 值 | 来源 |
|---|---|---|
| `a_accent` | #FF5A36 | chosen |
| `a_name` | #1B1B1B | chosen |
| `a_title` | #1B1B1B | chosen |
| `b_red` | #D92B1A | chosen |
| `b_white` | #FFFFFF | chosen |
| `b_name` | #FFFFFF | chosen |
| `b_title` | #D92B1A | chosen |
| `b_line` | #FF8A1A | chosen |
| `c_panel` | #0F1419 | chosen |
| `c_name` | #FFFFFF | chosen |
| `c_title` | #E8E8E8 | chosen |
| `d_pill` | #FFD23F | chosen |
| `d_badge` | #1B1B1B | chosen |
| `d_tag` | #FFD23F | chosen |
| `d_name` | #1B1B1B | chosen |
| `d_title` | #2B2B2B | chosen |
| `e_card` | #FFFFFF | chosen |
| `e_accent` | #FF5A36 | chosen |
| `e_initials` | #FFFFFF | chosen |
| `e_name` | #111111 | chosen |
| `e_title` | #555555 | chosen |
| `f_block` | #111111 | chosen |
| `f_accent` | #FF5A36 | chosen |
| `f_name` | #FFFFFF | chosen |
| `f_title` | #FFFFFF | chosen |
| `g_panel` | #0A0F1F | chosen |
| `g_accent` | #00E5FF | chosen |
| `g_name` | #FFFFFF | chosen |
| `g_title` | #7FDBFF | chosen |
| `h_panel` | #1A1A1A | chosen |
| `h_gold` | #D9B26F | chosen |
| `h_name` | #FFFFFF | chosen |
| `h_title` | #FFFFFF | chosen |
| `t_tag` | #FFB400 | chosen |
| `t_tagtext` | #111111 | chosen |
| `t_card` | #12161C | chosen |
| `t_name` | #FFFFFF | chosen |
| `t_title` | #D0D0D0 | chosen |
| `t_line` | #FFB400 | chosen |
| `o_fill` | #FFFFFF | chosen |
| `o_line` | #1B1B1B | chosen |
| `o_ink` | #1B1B1B | chosen |
| `o_sub` | #1B1B1B | chosen |
| `m_marker` | #FFE14A | chosen |
| `m_name` | #111111 | chosen |
| `m_title` | #1B1B1B | chosen |
| `s_pill` | #FFFFFF | chosen |
| `s_chip` | #FF3B6B | chosen |
| `s_chiptext` | #FFFFFF | chosen |
| `s_name` | #111111 | chosen |
| `s_handle` | #555555 | chosen |
| `w_accent` | #FF4D2D | chosen |
| `w_panel` | #141414 | chosen |
| `w_initials` | #FFFFFF | chosen |
| `w_name` | #FFFFFF | chosen |
| `w_title` | #B5B5B5 | chosen |
| `k_line` | #00A3FF | chosen |
| `k_name` | #FFFFFF | chosen |
| `k_title` | #7FDBFF | chosen |
| `k_shadow` | #000000 | chosen |

**字体**（都在 VN 字库里，没装的 VN 第一次使用时下载）
| 字体 | VN 字体名 |
|---|---|
| Poppins | Poppins-Bold |
| Julius Sans One | JuliusSansOne-Regular |
| Playfair Display | PlayfairDisplay-SemiBold, PlayfairDisplay-SemiBoldItalic, PlayfairDisplay-Bold |
| Inter | Inter-Regular, Inter-SemiBold, Inter-Bold |
| Peace Sans | PeaceSans |
| Open Sans | OpenSans-SemiBold, OpenSans-ExtraBold, OpenSans-Regular, OpenSans-ExtraBoldItalic |
| Bebas Neue | BebasNeueBold |
| Zen Dots | ZenDots-Regular |
| Play | Play-Regular |

**字号**：每种风格的姓名和头衔字号都是按"姓名 9 个字符、头衔 16 个字符"做的 [chosen]；字数多了，字号乘 9/n 和 16/n（最小保留 70%，再长就改短文案）。字号单位是 VN 文字面板的数值，同一字号在 16:9 和 9:16 里占画面宽度的比例相同，所以竖屏的字号约是横屏的 1.4–1.5 倍。

**间距（位置基准）**
| 画幅 | 卡片左边 | 卡片底边 | 来源 |
|---|---|---|---|
| 16:9 | 0.04 | 0.83 | [measured] 参考横屏画面 |
| 9:16 | 0.05 | 0.795 | [measured] 参考竖屏画面 |

## 2. 素材与输入
| 输入 | 内容 |
|---|---|
| talk_video | 一段口播视频（16:9 或 9:16，至少 3 秒） |
| name | 姓名，最多 20 个字符；建议 9 个字符以内 |
| title | 头衔或一句话介绍，最多 30 个字符；建议 16 个字符以内 |
| tag | 可选，徽章文字（pill-step 用，默认 "01"） |
| initials | 可选，头像里的首字母（avatar-card 用，默认 "AB"） |

事实 `card.*`（agent 写，不是用户输入）：`aspect`（"16:9" 或 "9:16"）、`left`、`bottom`、`startSec`、`durationSec`、`nameChars`、`titleChars`。样例见 `example/facts.card.json`。

## 3. 在 VN 里怎么做
| 效果 | 状态 | 做法 |
|---|---|---|
| 圆角板、圆形徽章 | supported | 颜色块加 set_mask（矩形圆角或圆） |
| 板和文字错峰进出 | supported | set_animation；文字晚进，同时结束 |
| 打字头衔并完整停留 | supported | typewriter-cursor 加不透明度关键帧 |
| VN 文字特效（斜切名牌模板、蓝色描边发光） | impossible | 配方块不支持文字特效：news-bar 用两个色块近似，neon-tech 用青色文字阴影代替发光 |
| 真实磨砂玻璃 | impossible | 半透明深色或白色底板代替 |
| 头像照片 | approximate | 只做强调色圆和首字母，照片要用户手动加 |
| 位置识别 | supported | agent 看画面判断，不是测量 |

## 4. 位置、尺寸、时长规则

**位置顺序** [chosen，参考画面量出的比例 measured]
1. 左下三分位（默认）：16:9 的 left 0.04、bottom 0.83；9:16 的 left 0.05、bottom 0.795。底边留约 0.17 和 0.20，不贴屏幕底。
2. 左上：left 同上，bottom 约 0.14（16:9）、0.14（9:16），在人物头顶以上、没有主体的空处。
3. 左中：只用于 16:9，bottom 约 0.55，左边是空墙或空窗、没有植物书架等背景主体时才用。
4. 竖屏不用左中，也不居中、不压胸口。

**判断"挡不挡"** [inferred]：卡片右边缘必须在第 1 步量出的主体框（手臂、手）的左边：横屏各风格的右边缘在 0.35–0.40，竖屏 0.58；留的空不够就缩短头衔、换窄一点的风格或换下一个位置；卡片的框和脸、手、笔记本、书架、画框的框不相交；在卡片的第一帧、中间帧、最后帧都看一遍（手势会伸出来）。

**尺寸**：16:9 板约 0.33 宽（徽章风格 0.36）× 0.15 高；9:16 板约 0.53 宽 × 0.085 高 [measured]。面积 3–6%。

**时长** [chosen]：D = 0.65 s（进 0.4 + 出 0.25）+ 停留；停留 = max(1.6, 1.0 + 0.25 × 姓名和头衔的词数) 秒；D 限制在 2.2–4.5 s。开始时间 0.3–0.6 s，等出镜人开口、镜头稳定后再出；在剪辑点之前结束。

**动画**：底板先进 0.4–0.5 s，附属块（徽章、头像、橙块、金线）晚 0.1–0.2 s，文字晚 0.15–0.4 s；全部同一时刻结束，淡出 0.25 s（cinematic-serif 淡出 0.3 s）。

## 5. 验收清单
见 `checklist.json`（C1–C10）。

## 6. 不要复制
参考视频里的人物、文字、品牌名、版式和画面，都没有放进这个包；包里只有量出的位置和大小比例。示例里的 "Sofia Reyes / Brand Strategist" 是虚构的占位名字。

## 7. 待确认
见 `unrecovered.json`：真实深色素材、其他画幅、中日文长名字、手机 App 界面遮挡、进出场逐帧、声音。

## 8. 视频风格模块（video-style）
- **节奏**：整段视频只出一次卡（每位出镜人一次），不要重复闪现。
- **开场**：卡在出镜人开口后 0.3–0.6 s 出现，不在第一帧。
- **循环元素**：无；卡片出现一次后退出。
- **结尾**：卡片在镜头切换前淡出；不盖字幕位置（字幕走 VN 字幕轨，放在卡片之外）。
- **音频**：不改声音；导出保留原声。
