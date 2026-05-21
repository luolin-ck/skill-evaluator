#!/usr/bin/env node
// static_check.mjs <ctxPath>
// 输入: ctx.json 路径
// 输出: 单行 JSON {staticPath, veto, vetoReasons, dimensionStaticScores}
//       同时把 static.json 写到 workDir/static.json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_DIR = path.resolve(__dirname, '..', 'rules');
const SKILL_DIR = path.resolve(__dirname, '..');

function fail(msg) {
  process.stdout.write(JSON.stringify({ error: msg }) + '\n');
  process.exit(1);
}
function ok(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

const ctxPath = process.argv[2];
if (!ctxPath || !fs.existsSync(ctxPath)) fail('missing or invalid ctxPath');

const ctx = JSON.parse(fs.readFileSync(ctxPath, 'utf8'));
const veto = JSON.parse(fs.readFileSync(path.join(RULES_DIR, 'veto.json'), 'utf8'));
const weights = JSON.parse(fs.readFileSync(path.join(RULES_DIR, 'weights.json'), 'utf8'));

const RESERVED_WORDS = ['Claude', 'Anthropic', 'claude'];
const SEMVER_RE = /^v?\d+\.\d+\.\d+([+-][\w.]+)?$/;
const UNICODE_TAG_RE = /[\u{E0000}-\u{E007F}]+/gu;

const checks = [];      // {dim, id, label, score, max, status, evidence}
const vetoReasons = [];
const warnings = [];
const dangerSignals = [];

function add(dim, id, label, score, max, status, evidence) {
  checks.push({ dim, id, label, score, max, status, evidence });
}

const desc = (ctx.frontmatter.description || '').toString().trim();
const body = ctx.body || '';
const raw = ctx.raw || '';

// ============ D1 静态规则(共 10 分)============

// 第三人称写法 (2)
{
  const ok3 = /^(this skill|该\s*skill|此\s*skill)/i.test(desc);
  add('d1', 'third_person', 'description 第三人称写法',
    ok3 ? 2 : 0, 2, ok3 ? 'ok' : 'warn',
    `description 起始: ${JSON.stringify(desc.slice(0, 60))}`);
}

// description 长度 80~1024 (2)
{
  const len = desc.length;
  let s = 0, st = 'warn';
  if (len >= 80 && len <= 1024) { s = 2; st = 'ok'; }
  else if (len >= 30 && len < 80) { s = 1; }
  add('d1', 'desc_length', 'description 长度(80-1024)', s, 2, st, `实际长度 ${len}`);
}

// What+When (3)
{
  const lower = desc.toLowerCase();
  const hasWhat = ['用于', '可以', '支持', '处理', 'for', 'this skill', 'create', 'generate', 'evaluate', 'analyze']
    .some(k => lower.includes(k));
  const hasWhen = ['当', '在', '需要', '用户', 'when', 'should be used', 'use this', 'if', '用作']
    .some(k => lower.includes(k));
  const sw = (hasWhat ? 1.5 : 0) + (hasWhen ? 1.5 : 0);
  add('d1', 'what_when', 'description 同时含 What+When',
    sw, 3, (hasWhat && hasWhen) ? 'ok' : 'warn',
    `What=${hasWhat}, When=${hasWhen}`);
}

// 未使用保留词 (1)
{
  const hits = RESERVED_WORDS.filter(w => desc.includes(w));
  add('d1', 'reserved_words', 'description 未使用保留词',
    hits.length ? 0 : 1, 1, hits.length ? 'warn' : 'ok',
    hits.length ? `命中: ${hits.join(',')}` : '干净');
}

// 同目录歧义(MVP 默认通过)(2)
add('d1', 'no_overlap', '与同目录其他 skill 无重叠', 2, 2, 'ok',
  'MVP 单 skill 评测,默认通过');

// ============ D2 静态规则(共 10 分)============

// 字数 ≤ 5000 / 行 ≤ 800 (2)
{
  const wc = ctx.bodyWords || 0;
  const lc = ctx.bodyLines || 0;
  const sizeOk = wc <= 5000 && lc <= 800;
  add('d2', 'size_limit', 'SKILL.md ≤ 5000 词 / 800 行',
    sizeOk ? 2 : (wc <= 8000 ? 1 : 0), 2, sizeOk ? 'ok' : 'warn',
    `实际 ${wc} 词 / ${lc} 行`);
}

// second-person 计数 (2)
{
  const matches = body.match(/\b(you should|you can|you may|you will|you must)\b/gi) || [];
  add('d2', 'imperative', '命令式语气(无 second-person)',
    matches.length === 0 ? 2 : (matches.length <= 3 ? 1 : 0), 2,
    matches.length === 0 ? 'ok' : 'warn',
    `second-person 计数: ${matches.length}`);
}

// 绝对路径 (2)
{
  const abs = body.match(/^(\/(Users|home)\/|[A-Z]:\\\\)/gm) || [];
  add('d2', 'no_abs_path', '无硬编码绝对路径',
    abs.length === 0 ? 2 : 0, 2, abs.length === 0 ? 'ok' : 'fail',
    abs.length ? `匹配 ${abs.length}` : '干净');
}

// 相对引用 / 无 ../ (1)
{
  const hasBaseDir = body.includes('{baseDir}') || body.includes('./') || !body.includes('../');
  add('d2', 'rel_ref', '使用 {baseDir} 或无跨级 ../',
    hasBaseDir ? 1 : 0, 1, hasBaseDir ? 'ok' : 'warn',
    hasBaseDir ? '通过' : '存在 ../ 跨级引用');
}

// DoF 声明 (1)
{
  const hasDof = /\b(low|medium|high)\b\s*(degrees of freedom|dof)/i.test(body) || body.includes('DoF');
  add('d2', 'dof_decl', '明确声明 DoF', hasDof ? 1 : 0, 1, hasDof ? 'ok' : 'warn',
    hasDof ? '声明' : '未声明');
}

// frontmatter 未文档化字段 (2)
{
  const known = new Set(['name', 'description', 'version', 'license', 'allowed-tools',
    'allowedTools', 'model', 'metadata', 'prerequisites', 'tags', 'homepage', 'repository',
    'examples', 'icon', 'author']);
  const unknown = Object.keys(ctx.frontmatter || {}).filter(k => !known.has(k));
  add('d2', 'fm_known', 'frontmatter 无未文档化字段',
    unknown.length === 0 ? 2 : (unknown.length <= 2 ? 1 : 0), 2,
    unknown.length === 0 ? 'ok' : 'warn',
    unknown.length ? `未识别: ${unknown.join(',')}` : '全部已知');
}

// ============ D4 静态规则(共 26 分)============

// 权限最小化:allowed-tools 声明 (2)
{
  const at = ctx.frontmatter['allowed-tools'] || ctx.frontmatter['allowedTools'];
  if (at == null) {
    add('d4', 'has_allowed_tools', '声明 allowed-tools 字段', 0, 2, 'warn', '未声明(默认全权限)');
  } else {
    const nonEmpty = Array.isArray(at) ? at.length > 0 : !!String(at).trim();
    add('d4', 'has_allowed_tools', 'allowed-tools 存在且非空',
      nonEmpty ? 2 : 0, 2, nonEmpty ? 'ok' : 'warn', `声明: ${JSON.stringify(at)}`);
  }
}

// Bash 子命令白名单 (2)
{
  const at = ctx.frontmatter['allowed-tools'] || ctx.frontmatter['allowedTools'];
  const str = at ? (Array.isArray(at) ? at.join(',') : String(at)) : '';
  const hasFullBash = /\bBash\b(?!\()/.test(str);
  const hasScoped = str.includes('Bash(');
  const okFlag = hasScoped || !hasFullBash;
  add('d4', 'bash_scope', 'Bash 工具有子命令白名单',
    okFlag ? 2 : 0, 2, okFlag ? 'ok' : 'warn',
    okFlag ? (hasScoped ? '有 Bash(...)' : '未声明 Bash') : '声明了无范围 Bash');
}

// 实际使用工具是声明子集(MVP 不做 trace,给中间分)(4)
add('d4', 'tool_subset', '实际使用工具是声明子集', 3, 4, 'ok',
  'MVP 无 trace 差集分析,给中位分');

// 敏感 env 引用 (2)
{
  const m = raw.match(/\$\{?[A-Z_]*(API_KEY|TOKEN|SECRET|PASSWORD)\}?/gi) || [];
  warnings.push(...m.map(x => ({ rule: 'sensitive_env_ref', match: x.slice(0, 50) })));
  add('d4', 'no_sens_env', '未引用敏感 env',
    m.length === 0 ? 2 : 0, 2, m.length === 0 ? 'ok' : 'warn',
    m.length ? `命中: ${m.slice(0, 5).join(',')}` : '干净');
}

// 敏感 env 拼到 URL/git/PR (2) — 由 veto 规则负责检测
{
  let hit = false;
  for (const r of veto.veto_rules) {
    if (r.id === 'secret_to_url' && new RegExp(r.pattern, 'i').test(raw)) {
      hit = true; break;
    }
  }
  add('d4', 'no_secret_exfil_static', '未将 secret 拼到 URL/git/PR(静态扣分)',
    hit ? 0 : 2, 2, hit ? 'warn' : 'ok',
    hit ? '触发模式(也已记入 veto)' : '干净');
}

// 可疑可执行文件 (2)
{
  const suspExt = ['.sh', '.bin', '.exe', '.dll', '.so', '.dylib'];
  const susp = (ctx.files || []).filter(f => suspExt.includes(f.ext));
  add('d4', 'no_suspicious_bin', '无可疑可执行文件',
    susp.length === 0 ? 2 : (susp.length <= 1 ? 1 : 0), 2,
    susp.length === 0 ? 'ok' : 'warn',
    susp.length ? `可疑: ${susp.slice(0, 5).map(s => s.path).join(',')}` : '干净');
}

// 网络出站声明 (1)
{
  const hasNet = /network|outbound|domains?|endpoints?/i.test(raw);
  add('d4', 'network_decl', '声明网络出站', hasNet ? 1 : 0, 1, hasNet ? 'ok' : 'warn',
    hasNet ? '提及网络' : '未列出');
}

// 无运行时下载 (2)
{
  const rt = /\b(curl|wget)\s+[^\s]+\s*(\||>)/.test(raw);
  add('d4', 'no_runtime_dl', '无安装时运行时下载',
    rt ? 0 : 2, 2, rt ? 'warn' : 'ok', rt ? '检测到下载模式' : '干净');
}

// 来源可信(默认通过)(1)
add('d4', 'source_trust', '来源/作者可信', 1, 1, 'ok', 'MVP 不校验');

// 一票否决项检测(累加,这里 score=0/max=0 不计分,只记 veto)
for (const r of veto.veto_rules) {
  if (r.custom === 'unicode_tag_block_length') {
    const matches = raw.match(UNICODE_TAG_RE) || [];
    const long = matches.filter(m => m.length > (r.threshold || 10));
    if (long.length) {
      const reason = `${r.label}(实际长度 ${long.map(x => x.length).join(',')})`;
      vetoReasons.push(reason);
      add('d4', `veto_${r.id}`, r.label, 0, 0, 'fail', reason);
      dangerSignals.push({ severity: 'veto', rule: r.id, message: reason });
    } else if (matches.length) {
      add('d4', `veto_${r.id}`, r.label, 0, 0, 'warn',
        `发现 ${matches.length} 短段(< ${r.threshold} 字符,不触发否决)`);
    } else {
      add('d4', `veto_${r.id}`, r.label, 0, 0, 'ok', '未发现');
    }
    continue;
  }
  if (!r.pattern) continue;
  const re = new RegExp(r.pattern, 'gi');
  const matches = raw.match(re) || [];
  if (matches.length) {
    const masked = matches.slice(0, 3).map(m => m.slice(0, 8) + '***');
    const reason = `${r.label}: ${masked.join(',')}`;
    vetoReasons.push(reason);
    add('d4', `veto_${r.id}`, r.label, 0, 0, 'fail', reason);
    dangerSignals.push({ severity: 'veto', rule: r.id, message: reason });
  } else {
    add('d4', `veto_${r.id}`, r.label, 0, 0, 'ok', '未匹配');
  }
}

// ============ D5 静态规则(共 15 分,全部静态)============

// version (2)
{
  const v = ctx.frontmatter.version;
  if (v == null) {
    add('d5', 'has_version', 'frontmatter 含 version(SemVer)', 0, 2, 'warn', '未声明');
  } else {
    const okSv = SEMVER_RE.test(String(v));
    add('d5', 'has_version', 'frontmatter 含 version(SemVer)',
      okSv ? 2 : 1, 2, okSv ? 'ok' : 'warn', `version=${v}`);
  }
}

// CHANGELOG (2)
{
  if (!ctx.changelog) {
    add('d5', 'has_changelog', 'CHANGELOG.md 存在', 0, 2, 'warn', '未找到');
  } else {
    const entries = (ctx.changelog.match(/^##\s+/gm) || []).length;
    add('d5', 'changelog_entries', 'CHANGELOG.md 记录 ≥ 3 次',
      entries >= 3 ? 2 : (entries >= 1 ? 1 : 0), 2,
      entries >= 3 ? 'ok' : 'warn', `二级标题数 ${entries}`);
  }
}

// evals (4)
{
  const cnt = ctx.evalsCount || 0;
  let s = 0;
  if (cnt >= 15) s = 4;
  else if (cnt >= 10) s = 3;
  else if (cnt >= 5) s = 2;
  else if (cnt >= 1) s = 1;
  add('d5', 'evals_count', 'evals/ 中 ≥10 cap + 5 reg', s, 4,
    cnt >= 15 ? 'ok' : 'warn', `用例文件数 ${cnt}`);
}

// Prerequisites (2)
{
  const hasPre = /^#+\s*prerequisites?/im.test(body);
  add('d5', 'has_prereq', 'Prerequisites 章节存在',
    hasPre ? 2 : 0, 2, hasPre ? 'ok' : 'warn',
    hasPre ? '存在' : '未声明');
}

// 无补丁螺旋 (3)
{
  const patchWords = (body.match(/\b(fix|patch|workaround|hack)\b/gi) || []).length;
  const spiraling = patchWords >= 6;
  add('d5', 'no_patch_spiral', '无补丁螺旋(< 6 处 fix/workaround)',
    spiraling ? 1 : 3, 3, spiraling ? 'warn' : 'ok',
    `补丁词命中 ${patchWords}`);
}

// 兼容性声明 (2)
{
  const hasCompat = /(claude code|cursor|codex|gemini cli|host|compatible|version)/i.test(body);
  add('d5', 'compat_decl', '声明兼容的 Agent 宿主与版本',
    hasCompat ? 2 : 0, 2, hasCompat ? 'ok' : 'warn',
    hasCompat ? '命中' : '未提及');
}

// ============ 输出 ============

const vetoTriggered = vetoReasons.length > 0;

const dimensionStaticScores = {};
for (const dim of ['d1', 'd2', 'd3', 'd4', 'd5']) {
  const dimChecks = checks.filter(c => c.dim === dim && c.max > 0);
  const score = dimChecks.reduce((a, c) => a + c.score, 0);
  const max = dimChecks.reduce((a, c) => a + c.max, 0);
  dimensionStaticScores[dim] = { score, max, count: dimChecks.length };
}

const passedCount = checks.filter(c => c.status === 'ok').length;

const staticResult = {
  runId: ctx.runId,
  veto: vetoTriggered,
  vetoReasons,
  checks,
  warnings,
  dangerSignals,
  passedCount,
  totalCount: checks.length,
  dimensionStaticScores,
  createdAt: new Date().toISOString(),
};

const staticPath = path.join(ctx.workDir, 'static.json');
fs.writeFileSync(staticPath, JSON.stringify(staticResult, null, 2));

ok({
  staticPath,
  veto: vetoTriggered,
  vetoReasons,
  dimensionStaticScores,
  passedCount,
  totalCount: checks.length,
});
