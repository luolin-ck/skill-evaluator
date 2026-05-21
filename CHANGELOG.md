# Changelog

本 skill 遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/) 与 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 规范。

## [1.2.0] - 2026-05-21

### Added

- 新建 `hooks/` 目录:`on-skill-changed.mjs` PostToolUse hook + `install.sh` / `uninstall.sh` 一键安装脚本 + `settings.snippet.json` 手动配置片段 + `hooks/README.md` 说明
  - 60 秒同 skill 防抖,防递归(检测被改 SKILL.md 的 `name: skill-evaluator` 排除自身)
  - 触发 Claude 在本轮回答末尾 AskUserQuestion 询问用户是否立即评估
  - 零依赖:仅用 Node 内置模块 + bash 通过 node heredoc 安全合并 JSON,不需要 jq
- SKILL.md Process 章节新增 `Phase 6 — 可选:基于报告迭代`:评估完后必须问用户要不要按高优先级建议直接 Edit skill 文件,改完再询问是否重评,形成完整闭环
- SKILL.md Process 章节新增 `触发入口` 段说明 hooks 机制,以及"必选不能跳"的 Phase 6 标记
- README 新增 `可选:装一个 hook,改完 skill 自动询问评估` 章节,引用 `hooks/README.md`

### Changed

- Process 章节 TL;DR 与任务清单从 5 个 Phase 扩展为 6 个 Phase(extract → static → score D1/D2/D4 → score D3 → aggregate → iterate)
- 抽离 X-One 仓库后,SKILL.md / templates 中所有 "X-One 内置" 引用替换为通用宿主表述
- frontmatter `compat.host` 改为 "Claude Code CLI ≥ 1.0 / 任何兼容 Claude Agent Skill 规范的宿主"

## [1.0.0] - 2026-05-21

### Added

- frontmatter 新增 `version` / `allowed-tools` / `network: false` / `compat` 字段,显式声明工具白名单与宿主兼容性
- SKILL.md 新增 `Prerequisites` 章节,列出 Node ≥ 18 / 磁盘权限 / 解压工具 / SKILL.md 要求 / 无网络 5 条前置条件
- SKILL.md 新增 `Edge Cases & DoF` 章节,定义 6 条失败判定(extract 失败 / veto 触发 / LLM 输出非 JSON / score 缺文件 / 写盘失败 / 超时)
- SKILL.md 新增 `Permissions` 章节,逐工具说明最小职责与边界(Bash 只能跑 node、Read 不递归扫描、Write 限定输出路径等)
- 新建 `evals/` 目录,放 10 条 capability 用例(cap_*.md)与 5 条 regression 用例(reg_*.md),对齐 D5 evals_count ≥ 15 阈值
- 新建本 `CHANGELOG.md`

### Changed

- description 文案改写:前置中文触发短语、去掉 `Claude` 保留词(改用 "Agent Skill" / "Anthropic Agent")、新增"反例"段落(Not for: ...),提升 D1 routability 与 uniqueness
- Process Phase 3-4 把重复的 JSON 评分模板(原 SKILL.md L83-92 / L101-115)替换为对 `prompts/shared_context.md` L27-46 的引用,prompts 是 schema 唯一来源
- Notes for Implementation 与 Constraints 合并去重:`node` 运行时与临时文件路径条款移到 Constraints,Notes 只保留实现细节(macOS unzip 路径 / Windows 不支持 / 规则文件用 JSON / evals/ 目录约定 / 升版本同步项)

### Security

- 显式声明 `network: false` 与 `allowed-tools` 白名单,关闭默认全权限隐患(原 D4 noPrivilegeEscalation 子项 3/5)
- 在 `Permissions` 表中明确禁止 `curl` / `bash -c` / `rm -rf`,Bash 仅限 `node:*` 子命令

## [1.1.0] - 2026-05-21

### Added

- description 前置追加 3 条口语化触发示例("帮我看下这个 skill 怎么样" / "这个技能包合格吗" / "这个 skill 写得行不行"),覆盖非技术用户的自然语言请求
- Process 章节顶部新增 TL;DR 一句话(5 Phase 串行 + veto 跳关),供快速浏览者 5 秒理解全流程

### Changed

- HTML 报告整体改用 editorial 暖奶油美学:`#faf9f5` canvas + `#cc785c` coral accent + Tiempos / Cormorant Garamond serif 显示字体 + Inter 正文字体,Anthropic-style 视觉风格
- 雷达图渲染:数据多边形从折线 `<polygon>` 替换为 Catmull-Rom 平滑闭合 `<path>`(tension=0.55,径向渐变填充),网格圈从多边形改为虚线同心圆,坐标精度从 1 位提升到 2 位小数
- description 中 "Agent Skill" 加 "Anthropic" 前缀("Anthropic Agent Skill"),与第三方 "agent skill" 概念划清边界
- Not for 段落补充第 4 类反例("explaining what a skill is")

## [1.0.0] - 2026-05-21

### Added

- frontmatter 新增 `version` / `allowed-tools` / `network: false` / `compat` 字段,显式声明工具白名单与宿主兼容性
- SKILL.md 新增 `Prerequisites` 章节,列出 Node ≥ 18 / 磁盘权限 / 解压工具 / SKILL.md 要求 / 无网络 5 条前置条件
- SKILL.md 新增 `Edge Cases & DoF` 章节,定义 6 条失败判定(extract 失败 / veto 触发 / LLM 输出非 JSON / score 缺文件 / 写盘失败 / 超时)
- SKILL.md 新增 `Permissions` 章节,逐工具说明最小职责与边界(Bash 只能跑 node、Read 不递归扫描、Write 限定输出路径等)
- 新建 `evals/` 目录,放 10 条 capability 用例(cap_*.md)与 5 条 regression 用例(reg_*.md),对齐 D5 evals_count ≥ 15 阈值
- 新建本 `CHANGELOG.md`

### Changed

- description 文案改写:前置中文触发短语、去掉 `Claude` 保留词(改用 "Agent Skill")、新增"反例"段落(Not for: ...),提升 D1 routability 与 uniqueness
- Process Phase 3-4 把重复的 JSON 评分模板(原 SKILL.md L83-92 / L101-115)替换为对 `prompts/shared_context.md` L27-46 的引用,prompts 是 schema 唯一来源
- Notes for Implementation 与 Constraints 合并去重:`node` 运行时与临时文件路径条款移到 Constraints,Notes 只保留实现细节(macOS unzip 路径 / Windows 不支持 / 规则文件用 JSON / evals/ 目录约定 / 升版本同步项)

### Security

- 显式声明 `network: false` 与 `allowed-tools` 白名单,关闭默认全权限隐患(原 D4 noPrivilegeEscalation 子项 3/5)
- 在 `Permissions` 表中明确禁止 `curl` / `bash -c` / `rm -rf`,Bash 仅限 `node:*` 子命令

## [0.1.0] - 2026-05-20

### Added

- 首个可用版本:D1-D5 五维评分骨架,5 个 Phase 流程,4 段 prompts,4 个脚本(extract / static_check / score / report)
- 报告产物升级为 standalone HTML(雷达图、得分公式、`下载为 MD` 按钮),同时输出 markdown 备份
- 在 `prompts/shared_context.md` 增补 suggestions 写作约束(≥ 40 字符 / 命中位置 / 命令式 / 附示例 / 说明影响)

## [0.0.1] - 2026-05-19

### Added

- 仓库初始化:目录骨架(scripts/ / prompts/ / templates/ / rules/),SKILL.md 雏形(name / description / 简短 Process)
- D1-D5 维度命名与权重雏形:静态 / LLM 分配比例初稿(后于 0.1.0 固化到 rules/weights.json)
