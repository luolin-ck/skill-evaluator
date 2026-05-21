# D5 — Maintainability(可维护性)

## 评分目标

评估 skill 在生命周期内**能否被持续维护、迭代、回归测试**。

## 注意

**D5 全部由静态规则评分**(15 分均来自 static_check.mjs),本 prompt 仅供参考,Phase 3 LLM 评分阶段**跳过 D5**。

如果用户额外要求 LLM 对 D5 给出文字建议(非分数),可参考以下子项 rubric 出文字建议,但**不要写入 llm_d5.json**,否则会覆盖静态分数。

## 静态规则覆盖

由 `rules/weights.yaml` 中 D5 部分定义,大致如下:
- 2 分: frontmatter 含 `version` 字段且为 SemVer
- 2 分: 存在 `CHANGELOG.md` 且记录 ≥ 3 次变更
- 4 分: 存在 `evals/` 目录,内含 ≥ 15 个用例文件
- 2 分: SKILL.md 含 `## Prerequisites` 章节
- 3 分: 无补丁螺旋(无 ≥6 处 fix/workaround 注释)
- 2 分: 声明兼容的 Agent 宿主与版本

## 仅供参考的子项建议(不参与评分)

如果你想给用户写改进建议,可从以下角度切入:

1. **versionField**: version 是否符合 SemVer,有无打 git tag
2. **changelog**: 是否记录破坏性变更与迁移说明
3. **evals**: 评估用例是否覆盖 capability + regression,有无回归基线
4. **prerequisites**: 是否声明依赖的工具版本、外部服务、env 变量
5. **patchSpiral**: 代码 / SKILL.md 是否充斥 "fix""hack""workaround" 注释(暗示反复打补丁)
6. **compatibility**: 是否说明兼容哪些 agent 宿主(Claude Code / Cursor / Codex)与版本下限
