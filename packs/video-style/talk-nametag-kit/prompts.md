# prompts · 口播名牌包

变量写成 {NAME}。VN 做不到的效果要直说，不要用别的效果假装。

## P1 识别画面（先做）
在卡片要出现的时间段里（{START} 到 {START}+{DURATION}），取 3–5 帧（`extract_frame` 或 `inspect_media` 的 timesSec，覆盖第一帧、中间、最后一帧，多取手势多的时刻）。逐帧写下：
- 画幅：16:9 还是 9:16（`inspect_media` 的宽高）。
- 人物主体框（脸、胸口）和手势伸到的最远范围。
- 重要物品框（笔记本、书架、画框、植物、产品）。
- 画面亮度：亮、中、暗（暗就用 dark-bg 主题）。
- 有没有字幕位、水印、平台界面的区域。
把这些写成"占用区域"列表，标明哪些是 seen。

## P2 选位置、算时长
1. 按 style-card 第 4 节的顺序，选第一个不和占用区域相交的位置：左下 → 左上 → 左中（竖屏没有左中）。
2. 得到 `card.left` 和 `card.bottom`：左下取 16:9 的 0.04 / 0.83，9:16 的 0.05 / 0.795；左上和左中按第 4 节的 bottom，left 不变。
3. 算 `card.durationSec` = 0.65 + max(1.6, 1.0 + 0.25 × 词数)，限制 2.2–4.5；`card.startSec` 取 0.3–0.6，且卡片要在镜头切换之前结束。
4. 写 `facts.json` 的 `card`：aspect、left、bottom、startSec、durationSec、nameChars（姓名字符数）、titleChars（头衔字符数）。
5. 把位置、时间、理由告诉用户，让用户可以改。

## P3 选卡面
读 `vn-design pack brief talk-nametag-kit` 的 Styles 部分；按 style-card 第 0.2 节的规则选一个变体，说出选了哪个、为什么，用户可以改。整段视频只用一种。画面暗时加 `--theme dark-bg`。

## P4 更换文案
- 姓名建议 9 个字符以内，头衔 16 个字符以内；超过就先和用户一起缩短。
- 实在放不下：字号按 9/n、16/n 缩小，最小 70%，不要换行（VN 不自动换行）。
- avatar-card 要 `initials`（姓名首字母）；pill-step 要 `tag`（"01" 之类）。
- 不要写参考视频里的任何人名、公司名；示例文案都是虚构的。

## P5 生成
`vn-design plan talk-nametag-kit --variant {VARIANT} --inputs inputs.json --facts facts.json [--theme dark-bg]` → 给用户看计划 → 按 setup、rough、style 三个阶段 `vn-design build ... --stage ...`，逐步执行，每阶段在预览帧停下来给用户看。

## P6 质检
对照 checklist.json 的 C1–C10 逐条看；特别再看一遍卡片的第一帧、中间帧、最后帧有没有挡住脸、手或物品；深色画面看每块板有没有边；字有没有出板。有问题就用 `update_overlay`、`update_text`、`set_keyframes` 改，不要重做项目。

## P7 导出
`vn-design build ... --stage export`，导出后用 `inspect_media` 看画幅和时长，`analyze_audio` 看声音有没有被改动，`detect_scenes` 看有没有黑帧；把这一次写进 verification.json（用户同意才写）。

## 不做的事
VN 做不到的（斜切模板、真磨砂玻璃、头像照片）要告诉用户，并给出包里的替代做法。
