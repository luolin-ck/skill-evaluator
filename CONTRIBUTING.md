# 贡献指南 / Contributing

感谢你愿意为 `agent-skill-evaluator` 添砖加瓦。本文件说明常见贡献场景的正确改动位置,避免你踩到"改了 SKILL.md 但 scripts 没生效"之类的双写陷阱。

> English speakers: this file is intentionally in Chinese because most of the rubric prose and the rule files are Chinese. PR descriptions and code comments in English are welcome.

## 0. 提交前自检清单

- [ ] `node scripts/extract.mjs ./SKILL.md | head -c 200` 能跑通,输出合法 JSON
- [ ] 跑一遍 `node scripts/static_check.mjs $(node scripts/extract.mjs ./SKILL.md | jq -r .ctxPath)`,无报错
- [ ] 改 `prompts/*.md` 时,字段名与 `prompts/shared_context.md` 第 27-46 行的输出契约保持一致
- [ ] 改 `rules/*.json` 时,语法上是合法 JSON(用 `jq .` 验证)
- [ ] 改 `SKILL.md` frontmatter `version` 字段时,同步在 `CHANGELOG.md` 新增对应条目
- [ ] PR 描述里说清楚改的是哪一类(rubric / 静态规则 / 报告模板 / scripts 逻辑),便于 review

## 1. 改阈值或权重

`rules/weights.json` 是唯一来源,scripts 自动加载,不要在 `SKILL.md` 或 `scripts/score.mjs` 里重复一份。

```jsonc
{
  "d1": { "max": 25, "static_max": 10, "llm_max": 5, ... },
  "d2": { ... },
  ...
  "thresholds": { "excellent": 110, "qualified": 90, "needs_improvement": 70 }
}
```

## 2. 加/减一票否决规则

`rules/veto.json` 的 `veto_rules` 数组,每条:

```jsonc
{
  "id": "secret_anthropic_key",
  "name": "明文 Anthropic API Key",
  "regex": "sk-ant-[A-Za-z0-9_-]{20,}",
  "flags": "g",
  "severity": "veto",     // veto | warn
  "match_in": ["SKILL.md", "scripts/**/*.md", "scripts/**/*.mjs"]
}
```

`scripts/static_check.mjs` 会自动遍历所有规则。新增规则建议先在 `evals/` 加一条 `reg_*.md` 描述该规则触发场景,便于 regression。

## 3. 改维度 rubric

`prompts/dN_*.md` 是 LLM 评分时直接读取的对话版 rubric,不是模板字符串。改写时:

- 保留"子项 → 分数"的明确结构,LLM 会按子项打分
- 输出字段名严格对齐 `prompts/shared_context.md` 第 27-46 行的 schema,新增字段必须同时改 schema
- `prompts/d3_behavioral.md` 是思维实验式的三角色 prompt,改 task 数量(默认 5 cap + 5 reg)要同步改 SKILL.md `Phase 4` 描述

## 4. 改报告样式

- `templates/report.md.tpl` — Markdown 报告,`{{var}}` 占位由 `scripts/report.mjs` 替换
- `templates/report.html.tpl` — HTML 报告(含 SVG 雷达图、卡片布局、`下载为 MD` 按钮),CSS 直接内联在 `<style>` 里
- 占位符列表见 `scripts/report.mjs` 中 `renderXxxHtml` / `renderXxxMd` 系列函数

改 HTML 配色与排版时,优先调整 `:root` 里的 CSS variables(`--canvas` / `--primary` / `--font-display`),不要散落改具体规则。

## 5. 改静态检查逻辑

`scripts/static_check.mjs` 是静态分计算入口。新增一个静态子项时:

1. 在 `rules/weights.json` 对应维度下加 `sub_weights` 条目
2. 在 `static_check.mjs` 写一个 `checkXxx(ctx)` 函数,返回 `{ score, evidence }`
3. 把结果挂到 `static.<dim>.subs.<key>` 上
4. `scripts/report.mjs` 与 `prompts/shared_context.md` 会自动透传给报告与 LLM,无需改它们

## 6. 加 evaluation 用例

`evals/` 目录是 D5 评分参考:

- `cap_*.md` — capability 用例,描述"加载该 skill 时能完成什么"
- `reg_*.md` — regression 用例,描述"不该破坏什么 baseline 能力"
- 文件名前缀必须严格,数量 ≥15(10 cap + 5 reg)才能在 D5 拿满 `evals_count` 子项

模板见已有的 `evals/cap_01_zip_input.md`。

## 7. 兼容性

- Node ≥ 18(开发环境验证用过 18 / 20 / 22)
- 不引入第三方 npm 依赖 — scripts 全部 zero-dependency,只用 Node 内置模块
- macOS / Linux 测试完整;Windows zip 输入需要 PATH 中有 `unzip`(目录 / 单文件输入不受限)

## 8. PR 工作流

1. Fork → 新建分支 `feat/<topic>` 或 `fix/<topic>`
2. 改动后跑一遍"提交前自检清单"
3. PR 描述里贴一次本地评测某个 SKILL.md 的输出片段,证明没退化
4. 涉及 rubric / 阈值变更的 PR,需同步更新 `CHANGELOG.md`(放在最新版本号下)

## 9. 联系

issue / discussion 都欢迎。重大改动(改 rubric 维度数量 / 改输出 schema)建议先开 issue 讨论,避免白写。
