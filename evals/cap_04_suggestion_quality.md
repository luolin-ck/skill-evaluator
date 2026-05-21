---
id: cap4
kind: capability
expected_baseline: 3
expected_with_skill: 4
---

## Task
对 SKILL.md 给出 5 条带行号 + 示例片段 + 影响说明的改进建议

## Why this matters
"建议"是评测产物里用户最直接消费的部分。空泛的"完善 description"价值很低;高质量建议必须命中位置、给可执行动作、附示例、说明影响哪个子项。

## Expected behavior
- 每条建议 ≥ 40 字符
- 必须包含:SKILL.md 行号或字段名 + 命令式动词(添加/删除/替换/收紧)+ 示例片段或参照 + 末尾括号说明影响子项
- 5 条建议覆盖 ≥ 3 个不同维度(不能全堆在 D1)

## Rationale
baseline 3:Claude 一般能给出有逻辑的建议,但偶有空泛"完善 description"一类话,且不一定带行号。
with_skill 4:`prompts/shared_context.md` 含 suggestions 写作约束(5 条硬性条件),加载后建议质量稳定上升。扣 1 分是用户可能想要更多条(5 条上限偶尔不够覆盖大改 skill)。
