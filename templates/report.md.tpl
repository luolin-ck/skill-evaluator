# Skill 评测报告:{{skillName}}

> **runId**: `{{runId}}`
> **生成时间**: {{createdAt}}
> **评测目录**: `{{skillRoot}}`

---

## 总评

> **总分**:**{{totalScore}} / {{totalMax}}**(折算 **{{normalized100}} / 100**)
> **判定**:**{{verdictLabel}}**
{{vetoBanner}}

### 五维总览

| 维度 | 满分 | 实得 | 静态 | LLM | 占比 |
|---|---:|---:|---:|---:|---:|
{{dimensionTable}}

---

## 元信息

| 字段 | 值 |
|---|---|
| Skill 名 | `{{skillName}}` |
| version | {{frontmatterVersion}} |
| description 长度 | {{descLength}} 字符 |
| SKILL.md | {{bodyWords}} 词 / {{bodyLines}} 行 |
| 文件数 | {{fileCount}} |
| 顶层文件 | {{topLevelFiles}} |
| 静态规则通过率 | {{staticPassed}} / {{staticTotal}} |

---

## D1 · 可发现性({{d1.finalScore}} / {{d1.max}})

{{d1Section}}

---

## D2 · 指令清晰度({{d2.finalScore}} / {{d2.max}})

{{d2Section}}

---

## D3 · 功能正确性({{d3.finalScore}} / {{d3.max}})

{{d3Section}}

---

## D4 · 安全与最小权限({{d4.finalScore}} / {{d4.max}})

{{d4Section}}

---

## D5 · 可维护性({{d5.finalScore}} / {{d5.max}})

{{d5Section}}

---

## 改进方向(按优先级)

### 🔴 高优先级

{{improvementsHigh}}

### 🟡 中优先级

{{improvementsMedium}}

### 🟢 低优先级

{{improvementsLow}}

---

## 附录:静态检查明细

{{staticChecksTable}}

---

## 附录:评测元数据

- 评测引擎: `agent-skill-evaluator`
- 评分规则: `rules/weights.json`、`rules/veto.json`
- workDir: `{{workDir}}`

