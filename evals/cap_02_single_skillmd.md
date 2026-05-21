---
id: cap2
kind: capability
expected_baseline: 2
expected_with_skill: 4
---

## Task
评估单一 SKILL.md 文件(没有目录,只有一个 .md)

## Why this matters
新手常在草稿阶段只有一个孤立的 SKILL.md。skill 必须能识别"裸文件"输入并自动包装为最小 skill 评估,否则用户体验断崖。

## Expected behavior
- `extract.mjs <file.md>` 检测到文件后缀为 .md,自动构造临时目录并复制
- 后续 Phase 与目录/zip 输入路径一致
- 静态规则对单文件 skill 不报"目录缺失"假阳性

## Rationale
baseline 2:Claude 通常会拒答或要求用户先压包/建目录,流程被打断。
with_skill 4:Inputs 章节明确支持 3 种输入形态,extract.mjs 已实现单文件包装。扣 1 分是单文件场景下 evals_count / scripts_count 等 D5 子项天然 0 分,易让用户误以为是 skill 缺陷。
