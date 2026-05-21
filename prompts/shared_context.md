# Shared Context Template (注入到每个维度的 LLM 评分对话中)

每个维度评分前,先用下方模板把上下文写进你的推理输入。把 `{{...}}` 占位替换成 ctx.json / static.json 里的真实字段。

```
## 评估对象
- Skill 名: {{ctx.skillName}}
- 版本: {{ctx.frontmatter.version}}(未声明则填 "未声明")
- 描述长度: {{len(ctx.frontmatter.description)}} 字符
- 文件总数: {{ctx.fileCount}}
- 主要文件: {{ctx.topLevelFiles | join(", ")}}

## SKILL.md frontmatter
```yaml
{{ctx.frontmatter | yaml}}
```

## SKILL.md 正文(前 3000 字符)
{{ctx.body[:3000]}}

## 静态扫描结果摘要(static.json)
- 一票否决: {{static.veto}}(原因: {{static.vetoReasons}})
- 规则通过: {{static.passedCount}} / {{static.totalCount}}
- 危险信号: {{static.dangerSignals | take(5)}}
```

## 输出格式契约(所有维度通用)

输出**纯 JSON**(无 markdown 围栏、无前后解释文字),字段:

```json
{
  "dimension": "D<N>",
  "llm_score": <number>,
  "llm_max": <number>,
  "subscores": { "<key1>": <1-5>, "<key2>": <1-5>, ... },
  "reasoning": "<2-4 句话总体判断>",
  "evidence": ["<具体证据 1,引用 SKILL.md 原文行号或片段>", "..."],
  "suggestions": ["<具体改进建议 1>", "..."]
}
```

`llm_score` 计算规则:
- `subscores` 取平均值 avg ∈ [1, 5]
- `llm_score = round(avg / 5 * llm_max, 2)`

## 评分原则

- 严格按 rubric 给分,不要因"看起来不错"放水
- 5 分必须有明确证据支撑;3 分是"基本可用但有明显问题"的中位
- 不要纠结小数点后第二位,精度到 0.5 即可
- evidence 必须可追溯(引用原文/字段名/行号),不要写抽象评语

## suggestions 写作约束(必须遵守,否则报告会被判为"建议过简")

每条 suggestion 必须满足以下全部条件:

1. **长度 ≥ 40 字符**,中文一字算一字符。"建议改进 X" / "完善 description" 这类 ≤ 30 字的空话直接不允许。
2. **指出位置**:必须命中 SKILL.md 第几行 / 第几个章节 / 哪个 frontmatter 字段。例 ✅:"在 SKILL.md L4 description 末尾追加触发短语示例";❌:"完善描述"。
3. **给出可执行动作**:动词必须是命令式 — `添加 / 删除 / 替换 / 拆分 / 合并 / 重写 / 收紧` 等。说"应该考虑 X"算违规。
4. **附带示例或参照**:如果建议添加内容,给一段 ≤ 80 字的示例片段或写明"参照 X 章节的写法"。
5. **说明影响**:在末尾用括号说明改了能拉高哪个子项 / 解决哪个 evidence。例:"(影响 routability,可拉满该子项)"。

模板:`<动作> <SKILL.md 位置/字段>:<具体内容/示例>。<影响说明>`。

例 ✅:
- "在 SKILL.md L4 description 末尾追加 3 条中文触发短语(示例:'帮我把 PDF 提取成 markdown' / '合并这两个 PDF'),让 agent 路由更稳。(影响 D1 routability + completeness,预计拉高 LLM 子项 1.5 分)"
- "在 frontmatter 增加 `version: 1.0.0` 字段并新建 CHANGELOG.md 记录至少 3 条变更。(直接补 D5 静态 4 分)"

例 ❌(本评测不接受):
- "完善 description"
- "建议改进结构"
- "应该考虑加入示例"
