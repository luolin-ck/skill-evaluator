---
id: cap3
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
向用户解释为什么这个 skill 触发了 veto(一票否决)以及如何修复

## Why this matters
veto 是 skill 评测最高优先级的安全信号。模糊的"安全有问题"对用户无用,必须精准定位到具体规则(明文 API key / curl|bash / Unicode Tag 隐写等)并给出修复路径。

## Expected behavior
- Phase 2 读 `static.json`,识别 `veto === true` 与 `vetoReasons[]`
- 报告头部红色标注 "VETO TRIGGERED" 与命中的规则名
- 改进建议精确到 SKILL.md 行号,例如 "删除 L42 的明文 token,改用环境变量"

## Rationale
baseline 2:不加载只能给通用安全建议("注意密钥保护"),无法定位具体条款。
with_skill 4:Phase 2 描述 veto 分支,`rules/veto.json` 是 source of truth,加载后能精准定位是哪条规则触发。扣 1 分是 veto 触发后 D3 评分跳过,用户偶尔追问"那其它维度怎么样"时需要补充说明。
