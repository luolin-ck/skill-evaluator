---
id: cap9
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
输入一个不存在的路径,skill 必须给出清晰的失败原因而不是凑一份残缺报告

## Why this matters
DoF(Definition of Failure)是流程鲁棒性的体现。模糊的"评估失败"无法帮用户修复;必须明确告知"extract.mjs 退出码非 0 + stderr 原文 + 建议换路径"。

## Expected behavior
- `extract.mjs` 退出码非 0,Phase 1 立即终止
- 不进入 Phase 2-5,不写任何 llm_*.json
- 聊天回报:① 失败 Phase 名 ② stderr 原文 ③ 修复动作("请提供有效的 zip / 目录 / SKILL.md 路径")

## Rationale
baseline 2:Claude 会尝试"猜"路径,可能凭空生成报告或反复问无效问题。
with_skill 4:Edge Cases & DoF 章节明列 6 条失败判定,Phase 1 失败直接终止。扣 1 分是 stderr 偶尔不够直白,需用户理解 node 错误信息。
