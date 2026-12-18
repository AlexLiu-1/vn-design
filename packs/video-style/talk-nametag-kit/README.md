# talk-nametag-kit · 口播名牌包

给口播视频加人物介绍卡（Lower Third）：先识别人物和物品的位置，把卡放在左下三分位（其次左上、左中），按画幅定大小和时长，换文案，生成可编辑的 VN 项目，质检并导出。

## 先读什么
1. `style-card.md`：位置规则、尺寸、时长、14 种风格怎么选。
2. `prompts.md`：agent 每一步怎么做、事实怎么写。
3. `manifest.json`：输入和 14 个变体（`builds/*.json` 是配方）。

## 文件夹
| 路径 | 内容 |
|---|---|
| `builds/` | 14 个卡面风格的配方（minimal-line、news-bar、dark-card、pill-step、avatar-card、editorial-blocks、neon-tech、cinematic-serif、tag-stack、outline-frame、marker-highlight、social-handle、swiss-badge、hud-brackets） |
| `tokens/` | 颜色、字体、位置基准；`themes/dark-bg.json` 是深色背景主题 |
| `example/` | 示例输入和示例事实 |
| `00-style-board/` | 用这个包做出来的效果板 |
| `checklist.json`、`rules.json` | 验收清单和规则 |
| `feasibility.json`、`unrecovered.json` | VN 做不到的和还没验证的 |
| `verification.json` | 实际跑过的记录 |

## 用法（一句话）
`vn-design pack brief talk-nametag-kit` → 看画面、写 `card.*` 事实、选变体 → `vn-design plan` → `vn-design build` 逐阶段执行 → 质检 → 导出。深色画面加 `--theme dark-bg`。

## 状态
v0.3：14 个变体都通过 `pack check` 的配方试运行；实际在 VN 里完整跑过的变体见 `verification.json`。
