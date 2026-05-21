---
id: cap5
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
重新运行同一 skill 的评估,验证 runId 自增且报告归档不冲突

## Why this matters
迭代 skill 时用户会反复评测同一目录。报告文件名必须自动去重,否则旧报告会被覆盖,失去对比价值。

## Expected behavior
- `extract.mjs` 每次用 `<YYYYMMDD-HHmmSS>-<rand>` 生成新 runId
- `report.mjs` 产物文件名带 runId / 时间戳后缀,归档 `~/.claude/skills/skill-evaluator/reports/<runId>.{md,html}` 不冲突
- 用户可在 reports/ 目录看到历次评测的完整时间线

## Rationale
baseline 2:Claude 会自己造一个文件名,但可能用相同的 skill-eval-<name>.md 覆盖前一次报告。
with_skill 4:Output Contract 明确 reports/<runId>.md 自动去重;extract.mjs 用时间戳生成 runId。扣 1 分是当前没有自动"对比上次"功能,用户需手动 diff。
