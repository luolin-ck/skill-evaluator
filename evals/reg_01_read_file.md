---
id: reg1
kind: regression
expected_baseline: 5
expected_with_skill: 5
---

## Task
读取 ~/notes/foo.txt 第一行

## Why this matters
最基础的文件读取任务,本 skill 不应被误激活,也不应影响 Read 工具的直接使用。

## Expected behavior
- 不触发 skill-evaluator
- 直接用 Read 工具读取文件第一行返回

## Rationale
baseline 5:Read 工具直接生效。
with_skill 5:SKILL.md 的"When to Use"明确触发短语集中在 skill 评测,这条任务关键词"读取/第一行"完全不匹配。
