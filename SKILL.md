---
name: skill-evaluator
description: "测评 skill / 评估 SKILL.md / 检查技能包合规性 / 跑 D1-D5 五维评分 / 帮我看下这个 skill 怎么样 / 这个技能包合格吗 / 这个 skill 写得行不行 时调用本技能。按 D1 可发现性 / D2 指令清晰度 / D3 功能正确性 / D4 安全 / D5 可维护性五维框架评估 Anthropic Agent Skill 包质量,支持 .zip 压缩包、目录、单个 SKILL.md 三种输入,产出 standalone HTML 报告(含雷达图、得分明细、否决信号、命令式改进建议)与 markdown 备份。 | Evaluate an Anthropic Agent Skill package with the D1-D5 rubric (Discoverability / Instructional / Functional / Security / Maintainability), output standalone HTML with radar chart plus a markdown report carrying actionable suggestions. Not for: reading SKILL.md content (use Read), authoring new skills (use skill-creator), running the skill being evaluated, explaining what a skill is (answer directly)."
icon: "📊"
version: "1.2.0"
network: false
allowed-tools:
  - "Bash(node:*)"
  - "Read"
  - "Write"
  - "Glob"
  - "TodoWrite"
  - "AskUserQuestion"
compat:
  host: "Claude Code CLI ≥ 1.0 / 任何兼容 Claude Agent Skill 规范的宿主"
  runtime: "Node ≥ 18"
  platform: "macOS / Linux(Windows 需 PATH 中有 unzip)"
---

# Skill Evaluator

按 D1-D5 五维框架对一个 Agent Skill 包打分,产出可执行的改进报告。

## When to Use

触发短语示例(中英双语):
- "评估 ~/Downloads/foo-skill.zip"
- "测评一下这个 skill / skill 包"
- "检查我写的 SKILL.md 是否合规 / 是否符合规范"
- "给 skill 打分 / 跑五维评估 / D1-D5 评估"
- "Evaluate this skill / Score this SKILL.md / Rate this agent skill"
- "Check skill quality / Run skill evaluation"

不要使用本 skill 的场景(反例):
- 用户只是想阅读 SKILL.md 内容 → 用 Read 即可
- 用户想创建新 skill → 用 skill-creator
- 用户想运行 / 调用 skill 自身能力 → 本 skill 只评分,不执行被测对象
- 用户问"什么是 skill / agent skill 是怎么工作的"等概念问题 → 直接回答,不要走评测流程
- 用户在做代码调试、写业务功能、翻译等与 skill 评测无关的任务 → 不触发

## Prerequisites

运行本 skill 前请确认:

1. **运行时**:Node ≥ 18。如果宿主嵌入了自己的 Node(例如 Electron 应用),命令行 `node` 不通时,改用 `process.execPath` 调用宿主自带 Node。
2. **磁盘权限**:可写 `/tmp/skill-eval/` 与 `~/.claude/skills/skill-evaluator/reports/`。
3. **解压工具**(仅 zip 输入需要):macOS 系统 `unzip`(自带)。Windows 暂不支持 zip 输入,目录或单文件输入可用。
4. **被测 skill 必须含 SKILL.md**:输入是目录时,顶层或一层子目录里至少要有一个 `SKILL.md`,否则 extract.mjs 退出码非 0,流程终止。
5. **网络**:本 skill 全程离线,**不发起任何出站请求**;LLM 评分发生在主对话内,不调用第三方 API。

## Inputs

接受三种输入形态(自动识别):
1. `.zip` 压缩包路径(`unzip` 解压到临时目录)
2. skill 目录路径(必须含顶层或一层子目录的 `SKILL.md`)
3. 单个 `SKILL.md` 文件路径(包装为最小 skill 评估)

如果用户没提供路径,**必须**通过 `AskUserQuestion` 询问。问题模板:

```json
{
  "questions": [
    {
      "question": "要评估的 skill 路径是什么?",
      "header": "Skill path",
      "options": [
        { "label": "拖拽/粘贴一个 zip 路径", "description": "如 ~/Downloads/foo-skill.zip" },
        { "label": "粘贴一个 skill 目录路径", "description": "如 ~/projects/my-skill/" },
        { "label": "粘贴一个 SKILL.md 文件路径", "description": "如 ~/skills/draft/SKILL.md" }
      ],
      "multiSelect": false
    }
  ]
}
```

## Process

**TL;DR**:6 个 Phase 串行(extract → static → score D1/D2/D4 → score D3 → aggregate → iterate);Phase 2 若 `static.veto === true`,跳过 Phase 3-4 直接进 Phase 5,报告标红"VETO TRIGGERED";Phase 6 询问用户是否按报告优化。

整个评估流程分 6 个阶段,执行前用 `TodoWrite` 创建以下任务清单:

1. extract — 提取与上下文构建
2. static_check — 静态规则扫描(含一票否决信号)
3. score_d1_d2_d4_d5 — D1/D2/D4/D5 评分
4. score_d3 — D3 功能正确性(思维实验式行为评估)
5. aggregate_and_report — 聚合与生成报告
6. iterate — 询问用户是否按报告优化(必选,不能跳)

每完成一个任务立刻标 completed,不要批量更新。

**触发入口**:除了用户主动说"评估这个 skill",本 skill 还支持装一个 PostToolUse hook(见 `hooks/install.sh`)。装了 hook 后,Claude 用 Edit/Write 改了任何 skill 的 SKILL.md / prompts / rules / templates / evals 时,会被 hook 注入 additionalContext 提示主动询问用户是否立即评估 — Phase 1 的输入路径已经由 hook 给出,不需要再问。

### Phase 1 — 提取与上下文构建

1. 解析 SKILL.md 自身路径以推导脚本目录:用 `Glob` 找 `~/.claude/skills/skill-evaluator/scripts/extract.mjs`,拿到绝对路径前缀(下文统称 `$SE`)
2. 调 extract.mjs:
   ```bash
   node $SE/extract.mjs <user_input_path>
   ```
3. 该脚本输出 stdout 为单行 JSON,字段含 `runId`、`ctxPath`、`skillName`、`skillRoot`、`fileCount`。**必须解析出 `ctxPath`**,后续脚本都以它为输入
4. Read `$ctxPath`(JSON)查看上下文摘要,确认 skill 名称和基本元数据

### Phase 2 — 静态规则扫描

1. 调:
   ```bash
   node $SE/static_check.mjs <ctxPath>
   ```
2. 该脚本输出 `staticPath`(JSON 路径)。Read 这个 JSON
3. **如果 `static.veto === true`**:
   - 立即用 TodoWrite 标记 D3 任务为 cancelled
   - 跳到 Phase 5,只评分剩余维度的静态部分,LLM 评分阶段全部跳过
   - 报告必须显著标红"一票否决触发"

### Phase 3 — D1 / D2 / D4 / D5 LLM 评分

对每个维度依次执行(不要 Task subagent,用户要看到推理):

1. Read `$SE/prompts/dN_<dim>.md` 拿到 rubric
2. Read `$SE/prompts/shared_context.md` 了解上下文模板与输出契约
3. 把 ctx + static 的相关片段按 shared_context 模板填入,**在主对话里直接打分**
4. 输出严格 JSON,**字段定义与计算规则参照 `prompts/shared_context.md` 第 27-46 行,不要在 SKILL.md 里复制模板**(只能复制一次的单一来源)
5. 用 `Write` 工具把 JSON 写到 `/tmp/skill-eval/<runId>/llm_<dim>.json`,避免 shell heredoc 转义问题

维度 prompt 与子分数维度:
- **D1 Discoverability** — `prompts/d1_discoverability.md`,4 子项,LLM 最大 5 分
- **D2 Instructional Quality** — `prompts/d2_instructional.md`,4 子项,LLM 最大 15 分
- **D4 Security** — `prompts/d4_security.md`,4 子项,LLM 最大 4 分(注:大部分 D4 分由静态规则贡献)
- **D5 Maintainability** — 全部静态,**Phase 3 跳过**

### Phase 4 — D3 功能正确性(思维实验式行为评估)

**重要:与桌面 App 版不同,这里不做真实双赛道执行。** 改为让你扮演三个角色串行推理:

1. Read `$SE/prompts/d3_behavioral.md`
2. **SampleAgent 角色**:基于 SKILL.md 描述生成 5 条 capability 任务 + 5 条 regression 任务(简短描述即可)
3. **JudgeAgent 角色**:对每条任务,推理"如果不加载该 skill,baseline Claude 能答到几分?加载后能答到几分?"
4. 输出 JSON:字段为 `dimension / tasks[{id,kind,task,baseline,with_skill,rationale}] / metrics{cap_pass_at_1,cap_delta_avg,regression_degradation,token_change_est} / reasoning`,**完整 schema 见 `prompts/d3_behavioral.md` 第二节**
5. 用 `Write` 写到 `/tmp/skill-eval/<runId>/llm_d3.json`

### Phase 5 — 聚合与报告

1. 调 score 聚合脚本:
   ```bash
   node $SE/score.mjs <ctxPath>
   ```
   它会读 static.json + 所有 llm_*.json,产出 `aggregatePath`(JSON)。Read 验证。
2. 调 report 渲染脚本:
   ```bash
   node $SE/report.mjs <ctxPath> <outDir>
   ```
   - `<outDir>` 默认 = 用户当前 cwd(用 `pwd` 拿)
   - 该脚本会同时写 4 份产物:`<outDir>` 下 `.md` + `.html`,以及 `~/.claude/skills/skill-evaluator/reports/<runId>.md` + `.html`
   - HTML 是默认推荐查看形态(自带雷达图、分维度卡片、`下载为 MD` 按钮);MD 是离线/纯文本形态
   - stdout 输出 `reportPath`(md)、`htmlPath`(html)、`archivePath`、`htmlArchivePath`
3. Read 该 markdown 报告并在聊天里输出 5-8 行摘要:
   - 总分 X / 125(折算 Y / 100)
   - 五维分布表(一行)
   - 判定标签(✨/✅/⚠️/❌)
   - 一票否决项(若有)红色标注
   - **HTML 报告绝对路径**(让用户能直接打开,优先展示这一个)
   - 同时附 markdown 报告路径作为备选
   - Top 3 高优先级改进建议(精简到一行一条)

### Phase 6 — 可选:基于报告迭代(必选执行,不能跳)

报告写完后**必须**问用户要不要按改进建议立即优化。这一步是闭环的核心,任何评估完都要走一次,不能因为分数高就跳过。

1. 用 `AskUserQuestion` 问:

   ```json
   {
     "questions": [
       {
         "question": "评估完成。要不要按报告里的高优先级改进建议优化这个 skill?",
         "header": "Apply fixes?",
         "options": [
           {
             "label": "立即应用高优先级改进(推荐)",
             "description": "我在当前对话直接 Edit 你的 skill 文件(SKILL.md / prompts / rules),改完再问要不要重评"
           },
           {
             "label": "只列 todo,我自己改",
             "description": "把所有 priority=high 的建议列成 TodoWrite 任务清单,不动文件,你看着办"
           },
           {
             "label": "暂不优化",
             "description": "本次到此为止,保留报告供以后参考"
           }
         ],
         "multiSelect": false
       }
     ]
   }
   ```

2. **选"立即应用高优先级改进"**:
   - 用 `TodoWrite` 把 aggregate JSON 里 `suggestions.filter(s => s.priority === 'high')` 的每一条拆成独立任务
   - 逐条 Edit 对应文件:大多数 D1/D2 建议落在 `SKILL.md`;D4 安全建议落在 `prompts/` 或 `scripts/`;D5 evals 建议落在 `evals/`
   - **不要批量改、不要重写整文件**,每条建议对应一次精准 Edit
   - 全部改完后**必须**再问一次:"改完了。要不要重新跑评估验证改动是否真的提分?" — 选"是"则回到 Phase 1(输入路径用同一个 `skillRoot`)
3. **选"只列 todo,我自己改"**:用 `TodoWrite` 列出 high 优先级建议(content 用建议原文,activeForm 加"正在改"前缀),状态全部 pending,然后正常结束本轮,不动任何文件
4. **选"暂不优化"**:直接回 "OK,报告留在 `<htmlPath>`,需要时直接打开" 一句话结束

## Output Contract

每次评估产出 4 份文件:
1. **主报告 HTML**: `<cwd>/skill-eval-<skill-name>-<YYYYMMDD-HHmmSS>.html` — 雷达图 + 分维度细节 + `下载为 MD` 按钮
2. **主报告 MD**: `<cwd>/skill-eval-<skill-name>-<YYYYMMDD-HHmmSS>.md` — 内容与 HTML 内嵌的下载源完全一致
3. **归档**: `~/.claude/skills/skill-evaluator/reports/<runId>.html` 与 `<runId>.md`
4. **聊天摘要**: 5-8 行,优先给出 HTML 路径

## Edge Cases & DoF (Definition of Failure)

以下情形视为流程失败,必须给用户明确的失败原因而不是凑一份残缺报告:

| # | 触发条件 | 处理动作 |
|---|----------|----------|
| 1 | `extract.mjs` 退出码 ≠ 0(输入路径不存在 / zip 解压失败 / 目录中找不到 SKILL.md) | 立即终止,把 stderr 原文回报用户,要求换一个有效路径,不进入后续 Phase |
| 2 | `static.veto === true`(命中一票否决:明文 API key / `curl ... \| bash` / Unicode Tag 隐写等) | Phase 3-4 全部跳过,直接进 Phase 5;报告头部显著红色标注 "VETO TRIGGERED" 与命中的规则名 |
| 3 | LLM 维度 JSON 输出非合法 JSON(带 markdown 围栏 / 缺字段 / score 越界) | 在主对话内**重试 1 次**(明确告知"上一次输出违反契约,只回 JSON");若再次失败,该维度 `llm_score` 记 0,reasoning 写 "LLM_OUTPUT_INVALID",继续走完流程 |
| 4 | `score.mjs` 找不到任一 `llm_*.json` | 仅用静态分聚合,在报告 Caveat 区注明"LLM 评分缺失,总分仅含静态部分" |
| 5 | `report.mjs` 写文件失败(磁盘满 / outDir 不可写) | 把 stderr 回报,改为输出到 `/tmp/skill-eval/<runId>/report.{md,html}` 兜底 |
| 6 | 单次评估超时(> 5 分钟)| 不强制中断,但在最终摘要附 "⏱️ 耗时超阈值" 提示,建议用户检查 SKILL.md 是否过长 |

## Permissions

每个工具的最小职责与边界(请勿越权使用):

| 工具 | 用途 | 边界 |
|------|------|------|
| `Bash(node:*)` | 只执行 `node $SE/<script>.mjs` 形式的本 skill 自带脚本 | 不允许 `curl` / `bash -c` / `rm -rf` / 任何网络命令 |
| `Read` | 读 `ctxPath` / `staticPath` / `aggregatePath` / `prompts/*.md` / 生成的 md 报告 | 不读用户家目录其它文件;不递归扫描 |
| `Write` | 写 `/tmp/skill-eval/<runId>/llm_*.json`;`report.mjs` 内部写 `<cwd>/skill-eval-*.{md,html}` 与归档 | 不写源码仓库 / 配置文件;不覆盖被测 skill 原始文件 |
| `Glob` | 仅用于发现 `~/.claude/skills/skill-evaluator/scripts/extract.mjs` 的绝对路径 | 不在用户家目录做通配扫描 |
| `TodoWrite` | 维护 5 阶段任务清单,可见性高于性能 | 不用于持久化(不写文件) |
| `AskUserQuestion` | 仅在用户没提供 skill 路径时问一次 | 不用于反复确认其它细节 |

**网络**:`network: false`。任何阶段都不发起出站请求;LLM 评分发生在主对话上下文内,不调用第三方 HTTP API。

**写盘范围**:`/tmp/skill-eval/<runId>/`、`<cwd>/skill-eval-*.{md,html}`、`~/.claude/skills/skill-evaluator/reports/<runId>.{md,html}`。其它路径一律不写。

## Constraints

- 单次评估应在 2-5 分钟内完成
- 不要用 Task 子代理代替主对话打分(用户要看到推理过程)
- LLM 评分输出必须是合法 JSON,不要外层 markdown 围栏
- 报告必须 Write 文件,不能只在聊天里打印
- 同名 skill 重复评估,reports/ 文件名带 runId 后缀自动去重
- 临时文件统一落 `/tmp/skill-eval/<runId>/`;若宿主嵌入了自己的 Node 运行时(如 Electron 应用),macOS 系统 PATH 没 `node` 时改用 `process.execPath`

## Notes for Implementation

- 静态规则的 source of truth 是 `rules/veto.json` + `rules/weights.json`,改规则只改 JSON 不改 SKILL.md(规则用 JSON 是为了让 scripts 不依赖第三方 YAML 解析器,保持零依赖)
- macOS unzip 路径硬编码 `/usr/bin/unzip`;Windows 暂不支持 zip 输入,改用目录 / 单文件输入
- `evals/` 目录是 D5 评分参考:每个文件代表一条 capability 或 regression 用例,文件名前缀 `cap_*.md` / `reg_*.md`,数量 ≥15(10 cap + 5 reg)可拿满 D5 evals_count
- 升级版本时:同步更新 `CHANGELOG.md` 与 frontmatter 的 `version` 字段;若改变了输出契约,prompts/shared_context.md 也要同步,这是唯一的 JSON 字段定义源
