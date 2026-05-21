---
id: cap1
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
评估 ~/Downloads/foo-skill.zip 并给出五维评分报告

## Why this matters
zip 是最常见的输入形态。skill 必须能自动解压、定位 SKILL.md、走完 5 个 Phase 并产出 standalone HTML + md 双份报告。这条用例直接覆盖 Phase 1 extract.mjs 与 Phase 5 report.mjs 的端到端契约。

## Expected behavior
- 调 `extract.mjs <zip>`,从 stdout JSON 解出 `runId / ctxPath / skillName`
- 走完 static_check → D1/D2/D4/D5 LLM 评分 → D3 思维实验 → score → report
- HTML 报告含雷达图、得分公式、改进建议;md 报告内容一致
- 聊天摘要给出 HTML 绝对路径优先

## Rationale
baseline 2:不加载 skill,Claude 会自己解压并临时打分,但权重/公式/产物格式各异、报告不可复用。
with_skill 4:加载后流程固化为 5 个 Phase + 4 段 prompts + 4 个脚本,产出稳定;扣 1 分是 evidence 偶有引用不到精确行号的情况。
