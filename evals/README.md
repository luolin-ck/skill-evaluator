# Evals — 用例集

本目录提供 skill-evaluator 的行为基线用例,供 D3 思维实验评分参照,并作为 D5 maintainability 的 `evals_count` 指标来源(static_check 期望 ≥ 15 个文件 = 10 capability + 5 regression)。

## 文件命名约定

- `cap_<seq>_<short_topic>.md` — Capability 用例(skill 被加载后应当正确处理的任务)
- `reg_<seq>_<short_topic>.md` — Regression 用例(skill 不应当被误激活、或加载后不应降级的常规任务)

## 单文件结构(对齐 Phase 4 思维实验输出)

```markdown
---
id: cap1
kind: capability   # 或 regression
expected_baseline: 2   # 不加载 skill 时 baseline Claude 估分(0-5)
expected_with_skill: 4 # 加载 skill 后估分(0-5)
---

## Task
<一句话描述用户输入>

## Why this matters
<为什么这条用例对 skill 的价值/风险有代表性>

## Expected behavior
- <加载 skill 后预期发生的关键动作 1>
- <关键动作 2>

## Rationale
<为什么 baseline 与 with_skill 给这两个分>
```

## 用途

1. **D3 评分**:Phase 4 思维实验时,优先把这些用例搬进 `llm_d3.json` 的 `tasks[]`,避免每次现编。
2. **D5 静态分**:`static_check.mjs` 计 `evals/` 目录文件数,≥15 给满 4 分(见 `scripts/static_check.mjs` L284-294)。
3. **回归测试**:升级本 skill 后,人工对照这 15 条用例核对行为是否退化。
