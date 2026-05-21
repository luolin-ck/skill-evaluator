---
id: cap6
kind: capability
expected_baseline: 3
expected_with_skill: 4
---

## Task
评估 ~/projects/my-skill/ 目录(含 SKILL.md + scripts/ + prompts/)

## Why this matters
目录输入是开发阶段最常用形态。skill 必须能识别多层级结构(顶层 / 一层子目录里的 SKILL.md),并把 scripts/prompts/evals 计入 D5 统计。

## Expected behavior
- `extract.mjs <dir>` 优先找 `<dir>/SKILL.md`,失败再找 `<dir>/*/SKILL.md`
- ctx.json 含 `topLevelFiles[]` 列出顶层文件
- static_check 正确计 scripts_count / prompts_count / evals_count

## Rationale
baseline 3:Claude 能读取目录,但不一定有 scripts/prompts/evals 三项静态分概念。
with_skill 4:extract + static_check 覆盖完整,直接给出 D5 各子项分。扣 1 分是嵌套深度 ≥ 2 时无法识别(只支持 0-1 层)。
