# D1 — Discoverability(可发现性)

## 评分目标

评估 `description` 字段能否让 Claude 在面对用户请求时**准确判断该 skill 是否应该被加载**。

## 子项 rubric(各 1-5 分)

### 1. completeness — What + When 完整性
- 5: 同时清晰表达"做什么(What,如生成报告/解析文档/调用 API)"和"什么时候用(When,即触发条件/场景关键词)",并有触发短语示例
- 3: 只有 What 没有 When,或反之
- 1: 既无 What 也无 When,仅含模糊的"a tool for X"

### 2. specificity — 具体程度
- 5: 提到具体输入格式、输出类型、领域关键词、典型用户提问
- 3: 中等具体,有一些领域关键词但无典型场景
- 1: 过于泛化(如"helps with files""does analysis")

### 3. uniqueness — 与通用任务的区分度
- 5: 描述明确划清边界(如"only for X, NOT for Y"或"区别于通用 search")
- 3: 与通用任务有部分重叠但有特色
- 1: 与通用 Read/Grep/WebSearch 等内建能力重叠严重

### 4. routability — agent 仅凭描述能决定调用
- 5: 描述短(80-1024 字符)且包含 trigger phrases 列表,agent 一眼能匹配
- 3: 偏长或偏短,agent 需要二次推理才能决定
- 1: 描述过长(> 1024 字符)或过短(< 30 字符),或全是营销话术无实质信息

## 输出

按 shared_context.md 中的 JSON 契约输出,`dimension: "D1"`,`llm_max: 5`。

**suggestions 必须满足 shared_context.md 的"suggestions 写作约束":每条 ≥ 40 字符,命中 SKILL.md 具体行 / frontmatter 字段,给可执行动作 + 示例 + 影响说明。空话(如"完善 description""加上触发短语")一律退回。**

## 红旗信号(出现立刻扣分,在 evidence 中标注)

- description 含 "Claude" / "Anthropic" 等保留词(占用提示词上下文)
- description 以"You can" / "Use this skill to"开头(应该用第三人称 "This skill...")
- description 与 frontmatter `name` 完全重复(没有附加信息)
- 包含 emoji 噪音(超过 2 个)
- 全英文但目标用户群明显是中文用户(或反之)
