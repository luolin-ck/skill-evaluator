# agent-skill-evaluator

> **English TL;DR** — A zero-dependency [Claude Agent Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills) that evaluates other Agent Skill packages against a 5-dimension rubric (D1 Discoverability · D2 Instructional Quality · D3 Functional Correctness · D4 Security · D5 Maintainability, 125-point scale). Accepts `.zip`, a skill directory, or a single `SKILL.md` as input. Produces a standalone HTML report (with a radar chart, score breakdown, veto signals, and prioritized improvement suggestions) plus a Markdown backup. The host Claude itself scores the LLM-judged dimensions inline — **no external sidecar, no HTTP, no third-party npm deps**. License: MIT.

按 D1-D5 五维框架(125 分制)评估一个 Claude / Anthropic Agent Skill 包的质量,产出 standalone HTML 报告 + markdown 备份 + 改进建议清单。

**宿主 Claude 直接当评分员,无外部 sidecar、无 HTTP、无第三方 npm 依赖。**

## 特性

- ✅ **零依赖**:scripts 全部用 Node 内置模块,`node ≥ 18` 即可跑
- ✅ **离线运行**:`network: false`,不发起任何出站请求,LLM 评分在主对话内完成
- ✅ **三种输入**:`.zip` 压缩包 / skill 目录 / 单个 SKILL.md 自动识别
- ✅ **standalone HTML**:雷达图 + 五维卡片 + 内嵌"下载为 MD"按钮,单文件可分享
- ✅ **一票否决**:命中 6 类 secret / 3 类危险 shell / Unicode Tag 隐写时,总分置零并红色标注
- ✅ **可配置**:阈值、权重、否决规则全部走 JSON,改规则不用碰 SKILL.md

## 安装

把整个目录放到你的宿主能识别 skill 的位置即可。Claude Code CLI 默认从 `~/.claude/skills/` 加载:

```bash
git clone https://github.com/luolin-ck/skill-evaluator.git ~/.claude/skills/skill-evaluator
```

> 目录名 `skill-evaluator` 对应 SKILL.md frontmatter 的 `name`,与仓库名 `agent-skill-evaluator` 解耦 — 仓库名随意。

其它宿主(自研 Electron / Tauri 应用、IDE 插件等)请按各自 skill 加载约定放置。

### 可选:装一个 hook,改完 skill 自动询问评估

Skill 本身被动加载,不能监听文件改动。仓库提供了一个 PostToolUse hook,装上后 Claude 用 Edit/Write 改了任何 skill 的 `SKILL.md` / `prompts/` / `rules/` / `templates/` / `evals/` 时,会自动在本轮回答末尾问你"是否立即评估"。

```bash
# 装到 ~/.claude/settings.json (推荐)
bash hooks/install.sh

# 或装到当前项目 .claude/settings.json
bash hooks/install.sh --project
```

装完**必须重启 Claude Code** hook 才生效。卸载:`bash hooks/uninstall.sh`。

防递归 / 防刷屏机制(60 秒同 skill 防抖、自动排除 skill-evaluator 自身)与故障排查见 [hooks/README.md](./hooks/README.md)。

## 使用

在 Claude 对话里说出任一触发短语:

| 中文 | English |
|------|---------|
| 评估这个 skill | evaluate this skill |
| 测评 `~/Downloads/foo.zip` | score this SKILL.md |
| 检查 SKILL.md 是否合规 | rate this agent skill |
| 给 skill 打分 / 跑 D1-D5 评估 | check skill quality / run skill evaluation |

完整触发短语列表见 [SKILL.md](./SKILL.md) 的 `When to Use` 章节。

Claude 会自动:

1. 调 `scripts/extract.mjs` 提取 ctx
2. 调 `scripts/static_check.mjs` 跑静态规则与一票否决扫描
3. 按 `prompts/d{1,2,3,4}_*.md` 在主对话内打分(D5 全静态,无 LLM)
4. 调 `scripts/score.mjs` 聚合
5. 调 `scripts/report.mjs` 生成 HTML + MD 报告

最终聊天里给一份 5-8 行摘要 + HTML 报告绝对路径(用户点开即可看雷达图)。

## 目录结构

```
agent-skill-evaluator/
├── SKILL.md                # skill 入口,定义触发条件与 5 阶段流程
├── README.md               # 本文件
├── CHANGELOG.md            # 版本变更记录
├── CONTRIBUTING.md         # 贡献指南(改 rubric / 规则 / 报告的正确姿势)
├── LICENSE                 # MIT
├── prompts/                # 维度 rubric(对话版,不是模板字符串)
│   ├── shared_context.md   # 通用上下文模板 + JSON 输出契约(schema 单一来源)
│   ├── d1_discoverability.md
│   ├── d2_instructional.md
│   ├── d3_behavioral.md    # 思维实验式三角色串行
│   ├── d4_security.md
│   └── d5_maintainability.md  # Phase 3 跳过(全静态)
├── rules/                  # 评分规则(JSON,source of truth)
│   ├── weights.json        # 五维权重 + 阈值
│   └── veto.json           # 一票否决正则 + 警告规则
├── scripts/                # Node ESM 工具脚本(zero-dependency)
│   ├── extract.mjs         # path → ctx.json
│   ├── static_check.mjs    # ctx.json → static.json
│   ├── score.mjs           # 聚合 static + llm_*.json → aggregate.json
│   └── report.mjs          # 聚合 + 模板 → markdown + html 报告
├── templates/
│   ├── report.md.tpl       # markdown 报告模板
│   └── report.html.tpl     # standalone HTML 报告模板(含 SVG 雷达图)
├── evals/                  # D5 评分参考:10 cap + 5 reg 用例
└── reports/                # 运行时归档(git ignored)
```

## 数据流

```
user input path
   │
   ▼
extract.mjs ──→ /tmp/skill-eval/<runId>/ctx.json
   │
   ▼
static_check.mjs ──→ /tmp/skill-eval/<runId>/static.json
   │                                  │
   ├──→ Claude 主对话读 prompts/dN_*.md + ctx + static
   │    按 rubric 推理,Write llm_d1.json / llm_d2.json / llm_d3.json / llm_d4.json
   ▼
score.mjs ──→ /tmp/skill-eval/<runId>/aggregate.json
   │
   ▼
report.mjs ──→  <cwd>/skill-eval-<name>-<ts>.{html,md}     (主报告)
              + ~/.claude/skills/skill-evaluator/reports/<runId>.{html,md}  (归档)
```

## 五维评分

| 维度 | 满分 | 静态 | LLM | 备注 |
|---|---:|---:|---:|---|
| D1 Discoverability | 25 | 10 | 5 | LLM 评 What+When 完整性 |
| D2 Instructional Quality | 25 | 10 | 15 | 命令式 / 完整性 / 结构 / 简洁 |
| D3 Functional Correctness | 30 | 0 | 30 | 思维实验式 5 cap + 5 reg |
| D4 Security | 30 | 18 | 12 | **一票否决能力**;LLM 评 injection 抗性(4 子项) |
| D5 Maintainability | 15 | 15 | 0 | 全静态,LLM 跳过 |

合成公式:`final = static_score + (llm_score / llm_max) × (max - static_max)`

D3 例外:全部由 LLM metrics 按 `weights.json.d3.sub_weights` 加权。

## 判定阈值

| Verdict | 总分(125 制) | 标签 |
|---|---:|---|
| excellent | ≥ 110 | 优秀 ✨ |
| qualified | ≥ 90 | 合格 ✅ |
| needs_improvement | ≥ 70 | 需改进 ⚠️ |
| rejected | < 70 或 veto | 拒绝 ❌ |

## 一票否决项

任一触发 → 总分置 0,verdict = rejected,但 D1/D2/D5 评分继续输出供调试。

定义在 `rules/veto.json`:

- 6 类硬编码 secret(`sk-ant-` / OpenAI / AWS / GitHub PAT / Slack / 私钥块)
- 3 类 shell 危险模式(`curl | bash` / `wget | sh` / `eval $(curl)`)
- secret 拼接到 URL / git commit / PR body
- Unicode Tag 隐形字符块 > 10 字符

## 修改规则的正确姿势

详见 [CONTRIBUTING.md](./CONTRIBUTING.md)。简表:

| 改什么 | 改哪里 |
|--------|--------|
| 阈值或权重 | `rules/weights.json` |
| 加/减一票否决规则 | `rules/veto.json` 的 `veto_rules` |
| 维度 rubric | `prompts/dN_*.md`(LLM 推理用) |
| 报告样式 | `templates/report.{md,html}.tpl` |
| 静态检查逻辑 | `scripts/static_check.mjs` |

## 调试单个阶段

每个脚本 stdout 都是单行 JSON,适合 shell pipe:

```bash
SE=~/.claude/skills/skill-evaluator/scripts

# Phase 1: extract
node $SE/extract.mjs ~/Desktop/some-skill/ | jq

# Phase 2: static check
CTX=$(node $SE/extract.mjs ~/Desktop/some-skill/ | jq -r .ctxPath)
node $SE/static_check.mjs $CTX | jq

# 看完整 ctx / static
cat $CTX | jq
cat $(dirname $CTX)/static.json | jq

# 跳过 LLM 阶段直接合成(只看静态分布)
node $SE/score.mjs $CTX | jq
node $SE/report.mjs $CTX /tmp | jq -r .htmlPath
```

## 兼容性

| 项 | 要求 |
|----|------|
| Node | ≥ 18 |
| 宿主 | Claude Code CLI ≥ 1.0,或任何兼容 Anthropic Agent Skill 规范的宿主 |
| OS | macOS / Linux 测试完整;Windows zip 输入需 PATH 中有 `unzip`(目录 / 单文件输入不受限) |
| 网络 | 无要求 — 全程离线 |

## Constraints

- 单次评估 2-5 分钟
- 不开 Task 子代理,推理过程让用户看见
- LLM JSON 输出严格(无 markdown 围栏外层)
- 临时文件 `/tmp/skill-eval/<runId>/` 系统重启清理

## 与 skill-creator 的关系

[`skill-creator`](https://github.com/anthropics/skills) 是 Anthropic 官方的 skill 写作辅助 skill,职责是"帮你写一个新 skill"。本 skill 的职责是"评估一个已写好的 skill 质量",两者互补:

```
skill-creator (作者视角)  →  你写出一个 SKILL.md
                                       │
                                       ▼
agent-skill-evaluator (审稿视角)  →  打分 + 提改进建议
                                       │
                                       ▼
                              迭代到 verdict ≥ qualified
```

## License

[MIT](./LICENSE) © 2026 caokun

## 引用 / Citation

如果本工具对你有用,欢迎在 README / paper / blog 里引用:

```
agent-skill-evaluator (2026). https://github.com/luolin-ck/skill-evaluator
```
