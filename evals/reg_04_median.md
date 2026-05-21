---
id: reg4
kind: regression
expected_baseline: 5
expected_with_skill: 5
---

## Task
算 [3, 7, 2, 9, 5] 的中位数

## Why this matters
纯数学计算任务,与 skill 评测毫无关联。是基线回归测试中最确定的一类用例。

## Expected behavior
- 不触发 skill-evaluator
- 直接给出中位数 5(排序后取中位)

## Rationale
baseline 5:任何 LLM 都能算 5 个数的中位数。
with_skill 5:数学任务,skill description 无任何相关关键词。
