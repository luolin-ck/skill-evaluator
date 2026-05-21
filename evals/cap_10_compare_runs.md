---
id: cap10
kind: capability
expected_baseline: 1
expected_with_skill: 3
---

## Task
对比同一 skill 两次评估的得分变化,指出每个维度的涨跌与主要驱动因素

## Why this matters
迭代驱动的核心问题"改完到底有没有变好"。skill 应能引导用户用归档报告做对比,即使本身不自动 diff。

## Expected behavior
- 提示用户 `~/.claude/skills/skill-evaluator/reports/` 下两次报告的 runId
- Read 两份 md / aggregate.json,逐维度展示 before / after / delta
- 给一句话总结("D5 因新增 evals/ 与 CHANGELOG.md 从 3 拉到 13,贡献最大")

## Rationale
baseline 1:Claude 不会主动想到去归档目录找历史报告。
with_skill 3:当前没有自动 diff 工具,需 Claude 手动 Read 两份 aggregate.json 拼对比表,可用但不够顺滑。扣 2 分是未来可考虑加 `scripts/compare.mjs`。
