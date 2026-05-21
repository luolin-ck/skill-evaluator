# D2 — Instructional Quality(指令清晰度)

## 评分目标

评估 SKILL.md 正文(非 frontmatter)是否清晰、可执行、无歧义,让 Claude 加载后能立刻按步骤执行。

## 子项 rubric(各 1-5 分)

### 1. imperativeMood — 命令式语气
- 5: 全文用命令式("Run X, then Y","调用 X 工具,读取 Y"),无 "you should/you can/you may"
- 3: 偶有 "you" 但主体是命令式
- 1: 大段"you should..."风格,像在跟人聊天而不是给 agent 指令

### 2. coverage — 场景与边界覆盖
- 5: 含 Prerequisites / Inputs / Output Contract / Edge Cases / Constraints 等清晰章节;典型与边界场景都有示例
- 3: 覆盖主流程,边界场景仅一两处提及
- 1: 只有一个"Run this and done"式的说明,无任何错误处理或边界

### 3. structure — 章节结构与可读性
- 5: 章节层级清晰(`##` / `###` 一致),关键步骤用有序列表,代码块带语言标签,长流程拆分阶段
- 3: 结构尚可但有 `#` 与 `##` 混用、列表层级跳跃等小问题
- 1: 一整段散文,无标题、无列表、无代码块

### 4. brevity — 简洁性
- 5: 无冗余,无重复指令,字数 < 5000 词
- 3: 有少量重复或解释性废话
- 1: > 8000 词,或多处复述同一步骤,或大量与执行无关的"背景介绍"

## 输出

按 shared_context.md 的契约输出,`dimension: "D2"`,`llm_max: 15`(注意:D2 LLM 部分最高 15 分,因为 D2 是 25 分大维度中 LLM 主导的)。

**suggestions 必须满足 shared_context.md 的"suggestions 写作约束":每条 ≥ 40 字符,命中 SKILL.md 具体章节 / 行号,给可执行动作 + 示例片段 + 影响说明。空话(如"补充示例""结构再清晰一些")一律退回。**

## 红旗信号

- 出现硬编码绝对路径(`/Users/xxx/...` / `C:\\...`)
- 引用未在 frontmatter 声明的工具(如代码块写了 `WebSearch` 但 `allowed-tools` 没列)
- voodoo 常量(无解释的数字阈值、魔法字符串)
- 多次出现 `TODO` / `FIXME` / `XXX` / `???`
- 中英文混杂导致歧义(同一概念两种说法切换)
- 使用 `../../` 跨级路径引用(应使用 `{baseDir}` 或显式约定)
