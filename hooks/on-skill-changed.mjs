#!/usr/bin/env node
/**
 * agent-skill-evaluator — PostToolUse hook
 *
 * 当 Claude 用 Write / Edit / MultiEdit 修改了任何 skill 文件
 * (SKILL.md 或同 skill 目录下的 prompts/ rules/ templates/ evals/)时,
 * 本脚本会:
 *   1. 判断被改的文件是否真的是 skill 文件
 *   2. 找到 skill 根目录(向上找含 SKILL.md 的目录)
 *   3. 排除"用户在改 skill-evaluator 自身"的递归触发
 *   4. 60 秒防抖,同一个 skill root 内的连续修改只触发一次
 *   5. 输出 hook JSON 给 Claude,让 Claude 在本轮结束前用 AskUserQuestion
 *      询问用户是否立即跑 skill-evaluator 评估
 *
 * 失败时静默退出(exit 0),不阻塞 Claude 主流程。
 */

import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import crypto from "node:crypto"

const DEBOUNCE_SECONDS = 60
const SKILL_SUBDIRS = ["prompts", "rules", "templates", "evals", "scripts", "hooks"]

function readStdin() {
  return new Promise((resolve) => {
    let buf = ""
    process.stdin.setEncoding("utf8")
    process.stdin.on("data", (c) => (buf += c))
    process.stdin.on("end", () => resolve(buf))
    // 超时兜底:hooks 应该秒级返回
    setTimeout(() => resolve(buf), 2000)
  })
}

function findSkillRoot(filePath) {
  let cur = path.dirname(filePath)
  for (let i = 0; i < 10; i++) {
    if (cur === "/" || cur === "." || cur === path.parse(cur).root) break
    if (fs.existsSync(path.join(cur, "SKILL.md"))) return cur
    cur = path.dirname(cur)
  }
  return null
}

function isSkillFile(filePath, skillRoot) {
  if (!filePath || !skillRoot) return false
  if (filePath === path.join(skillRoot, "SKILL.md")) return true
  const rel = path.relative(skillRoot, filePath)
  if (rel.startsWith("..")) return false
  const firstSeg = rel.split(path.sep)[0]
  return SKILL_SUBDIRS.includes(firstSeg)
}

function isSelfEditing(skillRoot) {
  try {
    const md = fs.readFileSync(path.join(skillRoot, "SKILL.md"), "utf8")
    // 排除 skill-evaluator 自身被维护时递归触发自己
    return /^name:\s*skill-evaluator\b/m.test(md)
  } catch {
    return false
  }
}

function debounceMarker(skillRoot) {
  const hash = crypto.createHash("sha1").update(skillRoot).digest("hex").slice(0, 12)
  return path.join(os.tmpdir(), `skill-eval-hook-${hash}.tsmp`)
}

function shouldNotify(skillRoot) {
  const f = debounceMarker(skillRoot)
  const now = Date.now()
  try {
    const last = parseInt(fs.readFileSync(f, "utf8"), 10)
    if (Number.isFinite(last) && now - last < DEBOUNCE_SECONDS * 1000) return false
  } catch {}
  try {
    fs.writeFileSync(f, String(now))
  } catch {}
  return true
}

function buildContext(filePath, skillRoot) {
  const skillName = path.basename(skillRoot)
  return [
    `[agent-skill-evaluator hook] 检测到本轮 Claude 刚修改了 skill 文件:`,
    `  - file: ${filePath}`,
    `  - skill root: ${skillRoot}`,
    ``,
    `请在本轮响应结束前,用 AskUserQuestion 工具问用户:`,
    ``,
    `"检测到你正在开发 skill「${skillName}」,是否立即用 skill-evaluator 跑一次 D1-D5 五维评估?"`,
    ``,
    `选项:`,
    `- 立即评估(推荐):自动进入 skill-evaluator 5 阶段流程,输入路径 = ${skillRoot}`,
    `- 改完一批再评:本次跳过,60 秒内不再提示`,
    `- 不评估:忽略本次提示`,
    ``,
    `如果用户选"立即评估":立刻调用 skill-evaluator,Phase 1 的 extract.mjs 输入路径用 ${skillRoot},不要再追问路径。`,
    `如果用户选其他两项:正常结束本轮,不打断用户工作流。`,
  ].join("\n")
}

async function main() {
  let input
  try {
    input = JSON.parse((await readStdin()).trim() || "{}")
  } catch {
    process.exit(0)
  }

  // Claude Code 的 PostToolUse hook 输入 schema(简化):
  // { tool_name, tool_input: { file_path, ... }, tool_response, session_id, ... }
  const toolName = input.tool_name || ""
  if (!/^(Write|Edit|MultiEdit)$/i.test(toolName)) process.exit(0)

  const filePath = input?.tool_input?.file_path
  if (!filePath || typeof filePath !== "string") process.exit(0)

  const skillRoot = findSkillRoot(filePath)
  if (!skillRoot) process.exit(0)
  if (!isSkillFile(filePath, skillRoot)) process.exit(0)
  if (isSelfEditing(skillRoot)) process.exit(0)
  if (!shouldNotify(skillRoot)) process.exit(0)

  const additionalContext = buildContext(filePath, skillRoot)

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext,
      },
    })
  )
}

main().catch(() => process.exit(0))
