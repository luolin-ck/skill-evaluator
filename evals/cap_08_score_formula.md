---
id: cap8
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
向用户解释总分 X / 125 是怎么算出来的(逐维度展示 staticScore + llm 折算公式)

## Why this matters
用户拿到分数后第一反应是"为什么是这个分"。透明的得分公式是评测可信度的核心,模糊的"综合评价"会被用户质疑。

## Expected behavior
- 报告含"得分公式"区块:`final = staticScore + (llmScore / llmMax) × (max - staticMax)`
- D3 例外说明:全 LLM,子项加权
- 每个维度展示三个数:`staticScore / llmScore / final`,并附 max
- 摘要里给一行总分 + 一行折算 100 分,便于横向比较

## Rationale
baseline 2:Claude 能给一个总分,但不一定能拆出公式。
with_skill 4:report.mjs 与 score.mjs 已实现公式落地。扣 1 分是 D3 全 LLM 的特殊性需要用户在报告里仔细看说明,部分用户会忽略。
