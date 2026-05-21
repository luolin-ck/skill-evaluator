#!/usr/bin/env bash
# agent-skill-evaluator — hooks install script
#
# 把 PostToolUse hook 注入到 ~/.claude/settings.json,
# 让 Claude 改完 SKILL.md / prompts / rules 后自动问你要不要评估。
#
# Usage:
#   bash hooks/install.sh             # 装到 ~/.claude/settings.json
#   bash hooks/install.sh --user      # 同上
#   bash hooks/install.sh --project   # 装到 .claude/settings.json (当前 cwd)
#
# Uninstall:
#   bash hooks/uninstall.sh

set -euo pipefail

SCOPE="user"
for arg in "$@"; do
  case "$arg" in
    --user) SCOPE="user" ;;
    --project) SCOPE="project" ;;
    -h|--help)
      sed -n '2,15p' "$0"
      exit 0
      ;;
    *) echo "[skill-evaluator] 未知参数: $arg" >&2; exit 1 ;;
  esac
done

if [[ "$SCOPE" == "user" ]]; then
  SETTINGS_FILE="$HOME/.claude/settings.json"
  SETTINGS_DIR="$HOME/.claude"
else
  SETTINGS_FILE="$(pwd)/.claude/settings.json"
  SETTINGS_DIR="$(pwd)/.claude"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK_SCRIPT="$SCRIPT_DIR/on-skill-changed.mjs"

if [[ ! -f "$HOOK_SCRIPT" ]]; then
  echo "[skill-evaluator] 找不到 hook 脚本: $HOOK_SCRIPT" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[skill-evaluator] 需要 Node ≥ 18 在 PATH 中" >&2
  exit 1
fi

mkdir -p "$SETTINGS_DIR"
chmod +x "$HOOK_SCRIPT" 2>/dev/null || true

# 用 node 安全合并 JSON(避免对 jq 的依赖)
HOOK_SCRIPT_ESCAPED="$HOOK_SCRIPT"
SETTINGS_FILE_ESCAPED="$SETTINGS_FILE"

node - "$SETTINGS_FILE_ESCAPED" "$HOOK_SCRIPT_ESCAPED" <<'NODE'
const fs = require("fs");
const path = require("path");

const settingsPath = process.argv[2];
const hookScript = process.argv[3];
const MARKER = "agent-skill-evaluator/on-skill-changed";

let cfg = {};
if (fs.existsSync(settingsPath)) {
  try {
    cfg = JSON.parse(fs.readFileSync(settingsPath, "utf8") || "{}");
  } catch (e) {
    console.error(`[skill-evaluator] settings.json 不是合法 JSON: ${e.message}`);
    process.exit(1);
  }
}

cfg.hooks = cfg.hooks && typeof cfg.hooks === "object" ? cfg.hooks : {};
cfg.hooks.PostToolUse = Array.isArray(cfg.hooks.PostToolUse) ? cfg.hooks.PostToolUse : [];

const command = `node ${JSON.stringify(hookScript)}`;
const entry = {
  matcher: "Write|Edit|MultiEdit",
  hooks: [{ type: "command", command, timeout: 10 }],
};

let mode = "added";
const idx = cfg.hooks.PostToolUse.findIndex((h) =>
  Array.isArray(h.hooks) &&
  h.hooks.some((hh) => typeof hh.command === "string" && hh.command.includes(MARKER))
);

if (idx >= 0) {
  cfg.hooks.PostToolUse[idx] = entry;
  mode = "updated";
} else {
  cfg.hooks.PostToolUse.push(entry);
}

fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
fs.writeFileSync(settingsPath, JSON.stringify(cfg, null, 2) + "\n");

console.log(`[skill-evaluator] hook ${mode} in: ${settingsPath}`);
NODE

echo "[skill-evaluator] 安装完成。重启 Claude Code 让 hook 生效。"
echo "[skill-evaluator] 卸载: bash $SCRIPT_DIR/uninstall.sh${SCOPE:+ --$SCOPE}"
