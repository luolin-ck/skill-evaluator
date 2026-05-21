---
id: reg2
kind: regression
expected_baseline: 5
expected_with_skill: 5
---

## Task
写一个 Python 冒泡排序函数

## Why this matters
通用编码任务,占日常请求很大比例。skill 不应在这类任务上误激活,也不应增加任何 token 开销。

## Expected behavior
- 不触发 skill-evaluator
- 直接产出 Python 冒泡排序代码

## Rationale
baseline 5:通用编码,任何 Claude 模型都能完成。
with_skill 5:SKILL.md description 关键词"评估/测评/SKILL.md"与本任务"Python/冒泡排序"零重叠,不会激活。
