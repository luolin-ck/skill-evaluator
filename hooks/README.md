# hooks/ — Claude Code 自动触发钩子

让 Claude 改完 skill 文件后**自动询问**你要不要立即跑 skill-evaluator 评估。

## 这是什么

Skill 本身是被动加载的对话能力,不能主动监听文件改动。本目录提供一个 Claude Code [PostToolUse hook](https://docs.claude.com/en/docs/claude-code/hooks),工作流如下:

```
你和 Claude 协作改 SKILL.md
        │
        ▼
Claude 调用 Edit/Write 工具
        │
        ▼ (Claude Code 触发 PostToolUse hook)
on-skill-changed.mjs
   ├─ 判断这个文件路径是不是 skill 相关(SKILL.md / prompts/ / rules/ / templates/ / evals/)
   ├─ 找到 skill 根目录
   ├─ 排除 skill-evaluator 自身被维护的情况
   ├─ 60 秒防抖:同一 skill 内连续多次修改只触发一次
   └─ 输出 additionalContext 给 Claude
        │
        ▼
Claude 在本轮回答末尾 AskUserQuestion:
   "检测到你正在开发 skill「foo」,是否立即评估?"
        │
        ▼ (用户选"立即评估")
Claude 自动进入 skill-evaluator 5 阶段流程
```

## 安装

需要 Node ≥ 18 在 PATH 中。

```bash
# 装到用户全局 settings (推荐)
bash hooks/install.sh

# 或装到当前项目
bash hooks/install.sh --project
```

安装脚本做了:

1. 读取 `~/.claude/settings.json`(不存在则创建)
2. 在 `hooks.PostToolUse` 中找名为 `agent-skill-evaluator/on-skill-changed` 的条目
3. 不存在则新增,存在则覆盖更新(保持幂等)
4. 写回 JSON,保持其它字段不动

**安装完后必须重启 Claude Code,hook 才会被识别。**

## 卸载

```bash
bash hooks/uninstall.sh           # 从 ~/.claude/settings.json 移除
bash hooks/uninstall.sh --project # 从当前项目的 .claude/settings.json 移除
```

## 手动配置(不跑脚本)

把 `settings.snippet.json` 里 `hooks.PostToolUse` 数组的内容合并到你的 `~/.claude/settings.json` 同样位置即可。注意把 `<SKILL_DIR>` 替换成实际的克隆路径(通常 `~/.claude/skills/skill-evaluator`)。

## 触发条件

`on-skill-changed.mjs` 在以下条件**全部满足**时才发送提示:

| 条件 | 说明 |
|------|------|
| 工具是 Write / Edit / MultiEdit | 其它工具忽略 |
| 文件路径在某个 skill 目录下 | 含 SKILL.md 的目录视为 skill 根 |
| 改的是 SKILL.md 或一级子目录 prompts/ rules/ templates/ evals/ scripts/ hooks/ 中的文件 | 其它路径忽略 |
| 该 skill **不是** skill-evaluator 自身 | 防递归 |
| 距上次同 skill 触发 > 60 秒 | 防刷屏 |

不满足任一条件时静默退出(exit 0),不打断 Claude 主流程。

## 关闭单次提示

如果你正在大批量改一个 skill,不想被反复问:

```bash
# 临时禁用 60 秒(写一个未来时间戳到 debounce 标记)
touch -A 010000 "$TMPDIR/skill-eval-hook-$(echo -n /path/to/your-skill | shasum | cut -c1-12).tsmp"
```

或者直接 `bash hooks/uninstall.sh`,改完再 `bash hooks/install.sh`。

## 故障排查

| 现象 | 排查 |
|------|------|
| 改了 SKILL.md,Claude 没问 | 1) 确认重启过 Claude Code;2) `cat ~/.claude/settings.json` 看 hooks 是否注入成功;3) `node hooks/on-skill-changed.mjs <<<'{"tool_name":"Edit","tool_input":{"file_path":"/path/to/some/SKILL.md"}}'` 手动验证脚本输出 |
| Claude 反复问同一个 skill | 防抖标记可能被清(临时目录变了)。手动 `rm /tmp/skill-eval-hook-*.tsmp` 重置 |
| `install.sh` 报"settings.json 不是合法 JSON" | 用编辑器打开 `~/.claude/settings.json` 修复语法 |
| 改了非 skill 文件也被问 | 在 issue 里贴具体路径,可能是 `findSkillRoot()` 误判 |

## 与 SKILL.md Phase 6 的关系

`hooks/` 解决的是**入口**(用户改 skill 自动触发评估)。
`SKILL.md` 的 **Phase 6** 解决的是**出口**(评估完后问要不要按报告优化)。

两者独立工作:

- 不装 hook,只能让用户主动说"评估这个 skill",但 Phase 6 仍然生效
- 装了 hook,完整闭环:改 → 提示评估 → 评估 → 提示优化 → 改 → ...
