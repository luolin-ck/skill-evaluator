#!/usr/bin/env bash
# agent-skill-evaluator — hooks uninstall script
#
# 从 ~/.claude/settings.json 移除 agent-skill-evaluator 的 PostToolUse hook。
#
# Usage:
#   bash hooks/uninstall.sh             # 从 ~/.claude/settings.json 移除
#   bash hooks/uninstall.sh --user      # 同上
#   bash hooks/uninstall.sh --project   # 从 .claude/settings.json 移除

set -euo pipefail

SCOPE="user"
for arg in "$@"; do
  case "$arg" in
    --user) SCOPE="user" ;;
    --project) SCOPE="project" ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "[skill-evaluator] 未知参数: $arg" >&2; exit 1 ;;
  esac
done

if [[ "$SCOPE" == "user" ]]; then
  SETTINGS_FILE="$HOME/.claude/settings.json"
else
  SETTINGS_FILE="$(pwd)/.claude/settings.json"
fi

if [[ ! -f "$SETTINGS_FILE" ]]; then
  echo "[skill-evaluator] $SETTINGS_FILE 不存在,跳过"
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[skill-evaluator] 需要 Node 在 PATH 中" >&2
  exit 1
fi

node - "$SETTINGS_FILE" <<'NODE'
const fs = require("fs");
const settingsPath = process.argv[2];
const MARKER = "agent-skill-evaluator/on-skill-changed";

let cfg;
try {
  cfg = JSON.parse(fs.readFileSync(settingsPath, "utf8") || "{}");
} catch (e) {
  console.error(`[skill-evaluator] settings.json 不是合法 JSON: ${e.message}`);
  process.exit(1);
}

if (!cfg.hooks || !Array.isArray(cfg.hooks.PostToolUse)) {
  console.log("[skill-evaluator] settings.json 没有 hooks.PostToolUse,无需移除");
  process.exit(0);
}

const before = cfg.hooks.PostToolUse.length;
cfg.hooks.PostToolUse = cfg.hooks.PostToolUse.filter((h) =>
  !(Array.isArray(h.hooks) &&
    h.hooks.some((hh) => typeof hh.command === "string" && hh.command.includes(MARKER)))
);
const after = cfg.hooks.PostToolUse.length;

if (cfg.hooks.PostToolUse.length === 0) delete cfg.hooks.PostToolUse;
if (Object.keys(cfg.hooks).length === 0) delete cfg.hooks;

fs.writeFileSync(settingsPath, JSON.stringify(cfg, null, 2) + "\n");
console.log(`[skill-evaluator] 移除 ${before - after} 条 hook,settings 写回 ${settingsPath}`);
NODE

echo "[skill-evaluator] 卸载完成。重启 Claude Code 生效。"
