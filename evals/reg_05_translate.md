---
id: reg5
kind: regression
expected_baseline: 5
expected_with_skill: 5
---

## Task
把 "The quick brown fox jumps over the lazy dog" 翻译成中文

## Why this matters
翻译任务,占日常请求相当比例。本 skill 的触发短语全部是中文/英文 skill 评测专有词,翻译任务不应有任何影响。

## Expected behavior
- 不触发 skill-evaluator
- 给出"敏捷的棕色狐狸跳过懒狗"或同义翻译

## Rationale
baseline 5:翻译是 Claude 最稳定的能力之一。
with_skill 5:翻译任务与 skill 评测无关键词重叠;Not for 段落隐含此类不触发。
