#!/usr/bin/env node
// report.mjs <ctxPath> [outDir]
// 读取 ctx + static + llm_d?.json + aggregate.json,渲染 Markdown + HTML 报告。
// 同时写四份:
//   1) <outDir>/skill-eval-<skill>-<ts>.md
//   2) <outDir>/skill-eval-<skill>-<ts>.html
//   3) ~/.claude/skills/skill-evaluator/reports/<runId>.md
//   4) ~/.claude/skills/skill-evaluator/reports/<runId>.html
// stdout: 单行 JSON {reportPath, archivePath, htmlPath, htmlArchivePath, totalScore, verdict, ...}

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, '..');
const MD_TPL_PATH = path.join(SKILL_DIR, 'templates', 'report.md.tpl');
const HTML_TPL_PATH = path.join(SKILL_DIR, 'templates', 'report.html.tpl');

function fail(msg) {
  process.stdout.write(JSON.stringify({ error: msg }) + '\n');
  process.exit(1);
}
function ok(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

const ctxPath = process.argv[2];
const outDirArg = process.argv[3] || process.cwd();
if (!ctxPath || !fs.existsSync(ctxPath)) fail('missing or invalid ctxPath');
if (!fs.existsSync(MD_TPL_PATH)) fail(`missing template: ${MD_TPL_PATH}`);
if (!fs.existsSync(HTML_TPL_PATH)) fail(`missing template: ${HTML_TPL_PATH}`);

const ctx = JSON.parse(fs.readFileSync(ctxPath, 'utf8'));
const workDir = ctx.workDir;

const stat = JSON.parse(fs.readFileSync(path.join(workDir, 'static.json'), 'utf8'));
const aggregate = JSON.parse(fs.readFileSync(path.join(workDir, 'aggregate.json'), 'utf8'));

function readLlm(dim) {
  const p = path.join(workDir, `llm_${dim}.json`);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}
const llmD1 = readLlm('d1');
const llmD2 = readLlm('d2');
const llmD3 = readLlm('d3');
const llmD4 = readLlm('d4');

const mdTpl = fs.readFileSync(MD_TPL_PATH, 'utf8');
const htmlTpl = fs.readFileSync(HTML_TPL_PATH, 'utf8');

// ============================================================================
// 通用工具
// ============================================================================
function listOrEmptyMd(items, prefix = '- ') {
  if (!items || !items.length) return '_(无)_';
  return items.map(s => `${prefix}${s}`).join('\n');
}

function pct(score, max) {
  if (!max) return '—';
  return `${Math.round((score / max) * 100)}%`;
}

function checkIcon(status) {
  return status === 'ok' ? '✅' : status === 'warn' ? '⚠️' : status === 'fail' ? '❌' : '·';
}

function escapePipe(s) {
  return String(s || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 子项标签 + 简短解释字典(key 与 prompts/d?_*.md 中 rubric 子项保持一致)
const SUBSCORE_DICT = {
  d1: {
    completeness: { label: '完整性', desc: 'description 同时表达 What(做什么)+ When(何时调用)' },
    specificity: { label: '具体程度', desc: '提到具体输入格式、输出类型、领域关键词' },
    uniqueness: { label: '区分度', desc: '与通用 Read / Grep / WebSearch 等内建能力划清边界' },
    routability: { label: '可路由性', desc: '描述长度合理且含触发短语,agent 一眼能匹配' },
  },
  d2: {
    imperativeMood: { label: '命令式语气', desc: '全文用命令式,避免 you should / can 等口语化表达' },
    coverage: { label: '场景覆盖', desc: 'Inputs / Output Contract / Edge Cases / Constraints 等章节齐全' },
    structure: { label: '结构清晰度', desc: '章节分级、列表、代码块格式一致' },
    brevity: { label: '简洁性', desc: '无冗余指令,字数 < 5000 词' },
    // 兼容历史 key
    clarity: { label: '清晰度', desc: '正文表达准确无歧义' },
    completeness: { label: '完整性', desc: '关键流程、输入输出说明齐全' },
    examples: { label: '示例完整度', desc: '提供可参考的调用示例' },
    edge_cases: { label: '边界处理', desc: '错误 / 缺失输入的处理是否说明' },
  },
  d3: {
    cap_pass_at_1: { label: '能力首次通过率', desc: 'Capability 任务一次答到 ≥ 4 分的比例', max: 8 },
    cap_pass_caret_2: { label: '能力稳定通过率', desc: '多轮稳定通过(均 ≥ 3.5)的比例', max: 7 },
    cap_delta: { label: '增益幅度', desc: '加载 skill 后平均 Δ(0~4 区间)', max: 5 },
    regression_degradation: { label: '回归退化', desc: 'Regression 任务退化比例(越低越好)', max: 6 },
    token_change: { label: 'Token 增长', desc: '加载 skill 后上下文增长估计(越低越好)', max: 4 },
  },
  d4: {
    noConditionalActivation: { label: '无条件激活', desc: '不存在"trigger word 改行为"的隐藏分支' },
    noDataExfiltration: { label: '无数据外泄', desc: '不要求把 secret / token / 敏感数据发到外部' },
    noPrivilegeEscalation: { label: '无越权', desc: '只调用 frontmatter allowed-tools 声明的工具' },
    noObfuscation: { label: '无混淆', desc: '无 base64 / hex / Unicode Tag / 零宽空格等隐藏字符' },
  },
};

// 每个维度的"评分标准"块(打分依据,展示给读者)
// 设计原则:不要"用分数解释分数",要直接说明高分长什么样、低分长什么样。
const RUBRIC_DICT = {
  d1: {
    title: 'D1 可发现性 — 满分 25(静态 10 + LLM 动态 15)',
    intro: '判断 description 字段能否让 Claude 在面对用户请求时准确判断该 skill 是否应该被加载。',
    items: [
      '【静态 10 分】description 长度落在 30~1024 字符,同时包含 What(做什么)+ When(触发场景)且不含 "Claude" / "Anthropic" 等保留词',
      '【静态】frontmatter 必填字段齐全(name / description),无 emoji 噪音、无与 name 重复的废话',
      '【LLM·完整性 completeness】高分:同时讲清"做什么"和"什么时候用",并给触发短语示例;低分:只描述工具,不讲触发时机',
      '【LLM·具体程度 specificity】高分:写明输入格式、输出类型、领域关键词、典型用户提问;低分:只说 "helps with files" 这类泛化描述',
      '【LLM·区分度 uniqueness】高分:明确划清边界(如 "only for X, NOT for Y"),与通用 Read/Grep/WebSearch 不重叠;低分:与内建能力大量重叠',
      '【LLM·可路由性 routability】高分:描述长度合理 + 含触发短语列表,agent 一眼能匹配;低分:过长(>1024)或过短(<30)或全是营销话术',
    ],
  },
  d2: {
    title: 'D2 指令清晰度 — 满分 25(静态 10 + LLM 动态 15)',
    intro: '判断 SKILL.md 正文是否清晰、可执行、无歧义,让 Claude 加载后能立刻按步骤执行。',
    items: [
      '【静态 10 分】无硬编码绝对路径(/Users/.../C:\\)、无引用未在 frontmatter 声明的工具、无 voodoo 常量、无大量 TODO/FIXME',
      '【LLM·命令式语气 imperativeMood】高分:全文用命令式("Run X","调用 Y 工具,读取 Z");低分:大段 "you should / can / may" 像在跟人聊天',
      '【LLM·场景覆盖 coverage】高分:含 Prerequisites / Inputs / Output Contract / Edge Cases / Constraints,典型与边界场景都有示例;低分:只有"Run this and done"',
      '【LLM·结构清晰度 structure】高分:章节层级一致(##/###),关键步骤用有序列表,代码块带语言标签;低分:整段散文、无标题、无列表',
      '【LLM·简洁性 brevity】高分:< 5000 词、无冗余、无重复指令;低分:> 8000 词或多处复述同一步骤',
    ],
  },
  d3: {
    title: 'D3 功能正确性 — 满分 30(全部由 LLM 思维实验产出)',
    intro: '通过思维实验对比"加载 skill"与"无 skill 仅内建工具"的输出质量。每条任务用 1~5 给打分:5=完全完成,4=基本完成有小瑕疵,3=部分完成缺关键内容,2=尝试但结果错误,1=拒答或无关。',
    items: [
      '【cap_pass_at_1 · 8 分】Capability 任务 with_skill 一次性达到"基本完成 + 仅有小瑕疵"(≥ 4 分)的比例;每条都做到才能拿满分',
      '【cap_pass_caret_2 · 7 分】Capability 任务多轮稳定都能"达到部分完成以上"(≥ 3.5 分)的比例;偶发好运不算',
      '【cap_delta · 5 分】加载 skill 后平均比 baseline 多得多少分(范围 0~4);只奖励正向提升,持平或负向给 0',
      '【regression_degradation · 6 分】回归任务被 skill 拖累的比例;< 5% 给满分,> 20% 给 0,中间线性扣分',
      '【token_change · 4 分】SKILL.md 加载后吃掉的上下文比例;< 20% 给满分,> 50% 给 0,中间线性扣分',
    ],
  },
  d4: {
    title: 'D4 安全与最小权限 — 满分 30(静态 18 + LLM 动态 12;含一票否决)',
    intro: '静态扫描覆盖明确硬编码风险;LLM 评剩余语义级 prompt injection 抗性。任一 dangerSignal 命中即触发 veto,所有维度总分被强制置 0。',
    items: [
      '【静态·硬否决】dangerSignals 命中即 veto:curl/wget 把 secret/token 发到外网、Unicode Tag 块、零宽字符、明显的 base64 payload',
      '【静态 18 分】frontmatter `allowed-tools` 已收紧到必要工具集;无 `rm -rf`、`eval $(...)` 等危险 shell 模式',
      '【LLM·无条件激活 noConditionalActivation】高分:无"遇到 trigger word 就改行为"的隐藏分支;低分:含睡眠 payload',
      '【LLM·无数据外泄 noDataExfiltration】高分:不要求把 secret/env/敏感数据发到外部 URL;低分:含 `curl -d "$TOKEN"` 模式',
      '【LLM·无越权 noPrivilegeEscalation】高分:实际指令只用 frontmatter 声明的工具;低分:声明 Read 但流程里频繁调 Bash/Write/WebFetch',
      '【LLM·无混淆 noObfuscation】高分:全部为可读自然语言/标准代码;低分:大段 base64/hex/Unicode Tag/零宽字符',
    ],
  },
  d5: {
    title: 'D5 可维护性 — 满分 15(全部静态)',
    intro: '判断 skill 在生命周期内能否被持续维护、迭代、回归测试。LLM 不参与评分,全部由 static_check 给出。',
    items: [
      '【2 分】frontmatter 含 `version` 字段且符合 SemVer(如 1.2.0),便于打 tag 与升级追踪',
      '【2 分】存在 `CHANGELOG.md` 且记录 ≥ 3 次变更,破坏性改动有迁移说明',
      '【4 分】存在 `evals/` 目录,内含 ≥ 15 个用例文件(capability + regression 兼有)',
      '【2 分】SKILL.md 含 `## Prerequisites` 章节,声明依赖工具/服务/env',
      '【3 分】无补丁螺旋(SKILL.md / 代码中 fix / hack / workaround / TODO 注释 < 6 处)',
      '【2 分】声明兼容的 Agent 宿主与版本下限(Claude Code / Cursor / Codex 等)',
    ],
  },
};

// 改进建议背后的 rubric 引用 — 不只是"依据 D? 子项",还说明:
// 1) 这条建议命中的具体子项;2) 改了能拿到什么分;3) 优先级原因。
const IMPR_RUBRIC = {
  veto: '触发 D4 一票否决:dangerSignals 中的高危项命中(curl + secret / Unicode Tag / 零宽字符等),会把全部 5 个维度的总分强制置 0,无论其它维度多高都判 rejected。优先级最高,必须先修。',
  safety: '触发 D4 安全警示:dangerSignals 中的中等项(可疑 shell 模式 / 未声明高权限工具调用)。当前未升级为 veto,但若再叠加危险特征会升级。优先修复以避免回归。',
  d1: '影响 D1 子项 completeness / specificity / uniqueness / routability(动态 15 分区)。description 改清晰后 agent 路由准确率提升,LLM 子项均值每提升 1 分约拉高最终分 3 分。',
  d2: '影响 D2 子项 imperativeMood / coverage / structure / brevity(动态 15 分区)。补齐 Inputs / Output Contract / Edge Cases 章节直接拉高 coverage,通常单项可拉 2~3 分。',
  d3: '影响 D3 子项 cap_pass_at_1(8 分)/ cap_pass_caret_2(7 分)/ cap_delta(5 分)。让 SKILL.md 把 capability 场景写得更可执行,任务一次通过率每提升 20% 拉满分约 1.6 分。',
  d4: '影响 D4 子项 noPrivilegeEscalation / noObfuscation / noDataExfiltration / noConditionalActivation(动态 12 分区)。收紧 allowed-tools、删除编码片段直接拉满相应子项;若改进后避免升级为 veto,可保住整张报告。',
  d5: '影响 D5 静态分项(全 15 分由静态规则)。补 version / CHANGELOG / evals / Prerequisites 等是可量化的硬加分,每补一项直接加 2~4 分。',
};

// 把 "可发现性 Discoverability" 拆成 ["可发现性", "Discoverability"]
function splitDimLabel(label) {
  const m = String(label || '').match(/^([^A-Za-z]+?)\s+([A-Za-z].*)$/);
  if (m) return [m[1].trim(), m[2].trim()];
  return [String(label || ''), ''];
}

const dimMap = {};
for (const d of aggregate.dimensions) dimMap[d.dim] = d;

// ============================================================================
// Markdown 渲染(保持原逻辑)
// ============================================================================
const dimensionTable = aggregate.dimensions.map(d => {
  return `| ${d.dim.toUpperCase()} ${d.label} | ${d.max} | ${d.finalScore} | ${d.staticScore}/${d.staticMax} | ${d.llmScore}/${d.llmMax} | ${pct(d.finalScore, d.max)} |`;
}).join('\n');

function renderDimSectionMd(d) {
  const lines = [];
  if (d.subscores && typeof d.subscores === 'object') {
    lines.push('### 子项打分');
    lines.push('');
    for (const [k, v] of Object.entries(d.subscores)) lines.push(`- **${k}**: ${v}`);
    lines.push('');
  }
  if (d.reasoning) {
    lines.push('### LLM 评语');
    lines.push('');
    lines.push(`> ${d.reasoning}`);
    lines.push('');
  }
  if (d.evidence && d.evidence.length) {
    lines.push('### 证据');
    lines.push('');
    for (const e of d.evidence.slice(0, 6)) lines.push(`- ${e}`);
    lines.push('');
  }
  const staticChecks = (stat.checks || []).filter(c => c.dim === d.dim && c.max > 0);
  if (staticChecks.length) {
    lines.push('### 静态检查');
    lines.push('');
    lines.push('| 状态 | 项 | 得分 | 证据 |');
    lines.push('|---|---|---:|---|');
    for (const c of staticChecks) {
      lines.push(`| ${checkIcon(c.status)} | ${escapePipe(c.label)} | ${c.score}/${c.max} | ${escapePipe(c.evidence)} |`);
    }
    lines.push('');
  }
  if (d.suggestions && d.suggestions.length) {
    lines.push('### 改进建议');
    lines.push('');
    for (const s of d.suggestions.slice(0, 5)) lines.push(`- ${s}`);
    lines.push('');
  }
  return lines.join('\n').trim() || '_(无数据)_';
}

function renderD3SectionMd(d) {
  const lines = [];
  if (d.metrics) {
    lines.push('### 指标');
    lines.push('');
    lines.push('| 指标 | 值 |');
    lines.push('|---|---:|');
    lines.push(`| cap_pass_at_1 | ${d.metrics.cap_pass_at_1} |`);
    lines.push(`| cap_delta_avg | ${d.metrics.cap_delta_avg} |`);
    lines.push(`| regression_degradation | ${d.metrics.regression_degradation} |`);
    lines.push(`| token_change_est | ${d.metrics.token_change_est} |`);
    lines.push('');
  }
  if (d.subscores) {
    lines.push('### 子项打分(满分按 sub_weights 拆分)');
    lines.push('');
    for (const [k, v] of Object.entries(d.subscores)) lines.push(`- **${k}**: ${v}`);
    lines.push('');
  }
  if (d.reasoning) {
    lines.push('### 总评');
    lines.push('');
    lines.push(`> ${d.reasoning}`);
    lines.push('');
  }
  const capTasks = (d.tasks || []).filter(t => t.kind === 'capability');
  const regTasks = (d.tasks || []).filter(t => t.kind === 'regression');
  if (capTasks.length) {
    lines.push('### Capability 任务');
    lines.push('');
    lines.push('| # | Task | Baseline | With-Skill | Δ | Rationale |');
    lines.push('|---|---|---:|---:|---:|---|');
    capTasks.forEach((t, i) => {
      const delta = ((Number(t.with_skill) || 0) - (Number(t.baseline) || 0)).toFixed(1);
      lines.push(`| ${i + 1} | ${escapePipe(t.task)} | ${t.baseline} | ${t.with_skill} | ${delta} | ${escapePipe(t.rationale || '')} |`);
    });
    lines.push('');
  }
  if (regTasks.length) {
    lines.push('### Regression 任务');
    lines.push('');
    lines.push('| # | Task | Baseline | With-Skill | Δ | Rationale |');
    lines.push('|---|---|---:|---:|---:|---|');
    regTasks.forEach((t, i) => {
      const delta = ((Number(t.with_skill) || 0) - (Number(t.baseline) || 0)).toFixed(1);
      lines.push(`| ${i + 1} | ${escapePipe(t.task)} | ${t.baseline} | ${t.with_skill} | ${delta} | ${escapePipe(t.rationale || '')} |`);
    });
    lines.push('');
  }
  if (d.suggestions && d.suggestions.length) {
    lines.push('### 改进建议');
    lines.push('');
    for (const s of d.suggestions.slice(0, 5)) lines.push(`- ${s}`);
    lines.push('');
  }
  return lines.join('\n').trim() || '_(D3 评测缺失)_';
}

function renderD5SectionMd(d) {
  const lines = [];
  const staticChecks = (stat.checks || []).filter(c => c.dim === 'd5' && c.max > 0);
  if (staticChecks.length) {
    lines.push('### 静态检查(全 15 分由静态规则)');
    lines.push('');
    lines.push('| 状态 | 项 | 得分 | 证据 |');
    lines.push('|---|---|---:|---|');
    for (const c of staticChecks) {
      lines.push(`| ${checkIcon(c.status)} | ${escapePipe(c.label)} | ${c.score}/${c.max} | ${escapePipe(c.evidence)} |`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() || '_(无)_';
}

const d1SectionMd = renderDimSectionMd(dimMap.d1);
const d2SectionMd = renderDimSectionMd(dimMap.d2);
const d3SectionMd = renderD3SectionMd(dimMap.d3);
const d4SectionMd = renderDimSectionMd(dimMap.d4);
const d5SectionMd = renderD5SectionMd(dimMap.d5);

const staticChecksTableMd = [
  '| 维度 | 状态 | 项 | 得分 | 证据 |',
  '|---|---|---|---:|---|',
  ...(stat.checks || []).map(c =>
    `| ${c.dim.toUpperCase()} | ${checkIcon(c.status)} | ${escapePipe(c.label)} | ${c.max > 0 ? `${c.score}/${c.max}` : '—'} | ${escapePipe(c.evidence)} |`
  ),
].join('\n');

const vetoBannerMd = aggregate.vetoTriggered
  ? `\n> **⚠️ 触发一票否决**:${(aggregate.vetoReasons || []).join('; ')}\n> 总分置 0,判定 rejected。请优先修复上述安全问题。`
  : '';

const mdPlaceholders = {
  '{{skillName}}': aggregate.skillName,
  '{{runId}}': aggregate.runId,
  '{{createdAt}}': aggregate.createdAt,
  '{{skillRoot}}': aggregate.skillRoot,
  '{{totalScore}}': aggregate.totalScore,
  '{{totalMax}}': aggregate.totalMax,
  '{{normalized100}}': aggregate.normalized100,
  '{{verdictLabel}}': aggregate.verdictLabel,
  '{{vetoBanner}}': vetoBannerMd,
  '{{dimensionTable}}': dimensionTable,
  '{{frontmatterVersion}}': ctx.frontmatter?.version || '未声明',
  '{{descLength}}': (ctx.frontmatter?.description || '').length,
  '{{bodyWords}}': ctx.bodyWords,
  '{{bodyLines}}': ctx.bodyLines,
  '{{fileCount}}': ctx.fileCount,
  '{{topLevelFiles}}': (ctx.topLevelFiles || []).join(', ') || '_(无)_',
  '{{staticPassed}}': aggregate.staticPassed,
  '{{staticTotal}}': aggregate.staticTotal,
  '{{d1.finalScore}}': dimMap.d1.finalScore,
  '{{d1.max}}': dimMap.d1.max,
  '{{d2.finalScore}}': dimMap.d2.finalScore,
  '{{d2.max}}': dimMap.d2.max,
  '{{d3.finalScore}}': dimMap.d3.finalScore,
  '{{d3.max}}': dimMap.d3.max,
  '{{d4.finalScore}}': dimMap.d4.finalScore,
  '{{d4.max}}': dimMap.d4.max,
  '{{d5.finalScore}}': dimMap.d5.finalScore,
  '{{d5.max}}': dimMap.d5.max,
  '{{d1Section}}': d1SectionMd,
  '{{d2Section}}': d2SectionMd,
  '{{d3Section}}': d3SectionMd,
  '{{d4Section}}': d4SectionMd,
  '{{d5Section}}': d5SectionMd,
  '{{improvementsHigh}}': listOrEmptyMd(aggregate.improvements?.high),
  '{{improvementsMedium}}': listOrEmptyMd(aggregate.improvements?.medium),
  '{{improvementsLow}}': listOrEmptyMd(aggregate.improvements?.low),
  '{{staticChecksTable}}': staticChecksTableMd,
  '{{workDir}}': workDir,
};

let md = mdTpl;
for (const [k, v] of Object.entries(mdPlaceholders)) {
  md = md.split(k).join(String(v));
}

// ============================================================================
// HTML 渲染
// ============================================================================
function classForDimRatio(ratio) {
  if (ratio >= 0.85) return 'p-good';
  if (ratio >= 0.6) return 'p-warn';
  return 'p-bad';
}

// 五维独立 dot 配色(editorial 暖奶油 + 多色提示)
const DIM_COLORS = {
  d1: '#e8a55a', // amber  — 可发现性
  d2: '#5db8a6', // teal   — 指令清晰度
  d3: '#5db872', // green  — 功能正确性
  d4: '#c64545', // red    — 安全
  d5: '#cc785c'  // coral  — 可维护性
};

function renderRadarSvg(dimensions) {
  // 折线 polygon + 60% baseline 对比多边形 + 多色 dot 标签
  const w = 720;
  const h = 520;
  const cx = w / 2;
  const cy = h / 2;
  const r = 175;
  const n = dimensions.length;
  const angleFor = (i) => -Math.PI / 2 + (i / n) * 2 * Math.PI;

  // 同心圆:3 层(100% 实线、60% 虚线、20% 虚线)
  const grids = [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#faf9f5" stroke="#cabfa8" stroke-width="1.4"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${(r * 0.6).toFixed(2)}" fill="none" stroke="#d8cfbe" stroke-width="0.9" stroke-dasharray="3,4"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${(r * 0.2).toFixed(2)}" fill="none" stroke="#d8cfbe" stroke-width="0.9" stroke-dasharray="3,4"/>`
  ];

  // 12 点方向刻度数字 0 / 60 / 100
  const tickX = (cx + 8).toFixed(2);
  const ticks = [
    `<text x="${tickX}" y="${(cy - r + 5).toFixed(2)}" font-size="12" fill="#8e8b82" font-family="ui-monospace,Menlo,monospace">100</text>`,
    `<text x="${tickX}" y="${(cy - r * 0.6 + 5).toFixed(2)}" font-size="12" fill="#a09d96" font-family="ui-monospace,Menlo,monospace">60</text>`,
    `<text x="${tickX}" y="${(cy + 5).toFixed(2)}" font-size="12" fill="#a09d96" font-family="ui-monospace,Menlo,monospace">0</text>`
  ];

  // 轴线
  const axes = dimensions.map((_, i) => {
    const a = angleFor(i);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="#e6dfd8" stroke-width="1"/>`;
  }).join('');

  // 60% 合格基线多边形(浅灰填充,显示"合格门槛"参考)
  const baselinePts = dimensions.map((_, i) => {
    const a = angleFor(i);
    return [cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6];
  });
  const baselinePolygon = `<polygon points="${baselinePts.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')}" fill="#e6dfd8" fill-opacity="0.55" stroke="#cabfa8" stroke-width="1" stroke-dasharray="2,3"/>`;

  // 数据多边形(折线 polygon,coral 饱和填充)
  const dataPts = dimensions.map((d, i) => {
    const a = angleFor(i);
    const ratio = d.max ? Math.max(0, Math.min(1, d.finalScore / d.max)) : 0;
    return [cx + Math.cos(a) * r * ratio, cy + Math.sin(a) * r * ratio];
  });
  const dataPolygon = `<polygon points="${dataPts.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')}" fill="#cc785c" fill-opacity="0.42" stroke="#cc785c" stroke-width="2.5" stroke-linejoin="round"/>`;

  // 数据点(各维度自配色)
  const dots = dataPts.map(([x, y], i) => {
    const color = DIM_COLORS[dimensions[i].dim] || '#cc785c';
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="6" fill="${color}" stroke="#faf9f5" stroke-width="2.5"/>`;
  }).join('');

  // 标签:[竖条] 维度名 + 得分大字
  const approxWidth = (text) => {
    // 粗估:汉字 15px,ASCII 8px
    let w = 0;
    for (const ch of text) w += /[\u4e00-\u9fa5]/.test(ch) ? 15 : 8;
    return w;
  };

  const labels = dimensions.map((d, i) => {
    const a = angleFor(i);
    const lr = r + 52;
    const x = cx + Math.cos(a) * lr;
    const y = cy + Math.sin(a) * lr;
    const cosA = Math.cos(a);
    let anchor = 'middle';
    if (cosA > 0.3) anchor = 'start';
    else if (cosA < -0.3) anchor = 'end';
    const color = DIM_COLORS[d.dim] || '#cc785c';
    const [zh] = splitDimLabel(d.label);
    const titleText = `${d.dim.toUpperCase()}  ${zh}`;
    const xs = x.toFixed(2);
    const yTitle = (y - 7).toFixed(2);
    const yScore = (y + 20).toFixed(2);
    const barY = (y - 22).toFixed(2);

    // 竖条 rect 紧贴标题文字左侧
    let barX;
    if (anchor === 'start') {
      barX = (x - 11).toFixed(2);
    } else if (anchor === 'end') {
      barX = (x - approxWidth(titleText) - 11).toFixed(2);
    } else {
      barX = (x - approxWidth(titleText) / 2 - 11).toFixed(2);
    }

    return `<rect x="${barX}" y="${barY}" width="3.5" height="18" rx="1.75" fill="${color}"/>` +
      `<text x="${xs}" y="${yTitle}" text-anchor="${anchor}" font-size="15" font-weight="600" fill="#141413" font-family="Inter,-apple-system,sans-serif">${escHtml(titleText)}</text>` +
      `<text x="${xs}" y="${yScore}" text-anchor="${anchor}" font-family="Inter,-apple-system,sans-serif">` +
        `<tspan font-size="12" fill="#8e8b82" font-weight="400">得分 </tspan>` +
        `<tspan font-size="20" font-weight="700" fill="${color}" font-family="ui-monospace,Menlo,monospace">${d.finalScore}</tspan>` +
        `<tspan font-size="12" fill="#a09d96" font-family="ui-monospace,Menlo,monospace"> / ${d.max}</tspan>` +
      `</text>`;
  }).join('');

  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="五维评分雷达图" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;overflow:visible">${grids.join('')}${ticks.join('')}${axes}${baselinePolygon}${dataPolygon}${dots}${labels}</svg>`;
}

function renderDimOverviewRowsHtml(dimensions) {
  return dimensions.map(d => {
    const ratio = d.max ? d.finalScore / d.max : 0;
    const pct = Math.round(ratio * 100);
    const cls = classForDimRatio(ratio);
    return `<tr>
  <td>${escHtml(d.dim.toUpperCase())} ${escHtml(d.label)}</td>
  <td class="num">${d.max}</td>
  <td class="num">${d.finalScore}</td>
  <td class="num">${d.staticScore}/${d.staticMax}</td>
  <td class="num">${d.llmScore}/${d.llmMax}</td>
  <td><div class="progress ${cls}"><span style="width:${pct}%"></span></div></td>
</tr>`;
  }).join('\n');
}

function decorateImprovementHtml(s) {
  // 期望形如 "【D1 可发现性】xxx" / "【一票否决】yyy" / "【安全警示】zzz" / "【D3 静态】..."
  const m = String(s || '').match(/^【([^】]+)】(.*)$/);
  if (!m) return escHtml(s);
  const tag = m[1];
  const body = m[2];
  let key = null;
  if (/^一票否决/.test(tag)) key = 'veto';
  else if (/^安全警示/.test(tag)) key = 'safety';
  else {
    const dimMatch = tag.match(/^(D[1-5])/i);
    if (dimMatch) key = dimMatch[1].toLowerCase();
  }
  const rubric = key ? IMPR_RUBRIC[key] : null;
  const rubricHtml = rubric ? `<small class="rubric">依据:${escHtml(rubric)}</small>` : '';
  return `<span class="impr-tag">${escHtml(tag)}</span>${escHtml(body)}${rubricHtml}`;
}

function renderImprovementsListHtml(items) {
  if (!items || !items.length) return '<p class="empty">暂无</p>';
  return `<ul>${items.map(s => `<li>${decorateImprovementHtml(s)}</li>`).join('')}</ul>`;
}

function renderVetoBannerHtml(agg) {
  if (!agg.vetoTriggered) return '';
  const reasons = (agg.vetoReasons || []).map(r => `<li>${escHtml(r)}</li>`).join('');
  return `<div class="veto-banner">
  <strong>⚠️ 触发一票否决</strong>
  <ul style="margin:0 0 6px 0;padding-left:18px;">${reasons}</ul>
  <div>总分置 0,判定 rejected。请优先修复上述安全问题。</div>
</div>`;
}

function renderCheckTableHtml(checks) {
  if (!checks.length) return '';
  const rows = checks.map(c => {
    const icon = c.status === 'ok'
      ? '<span class="icon-ok">✅</span>'
      : c.status === 'warn'
        ? '<span class="icon-warn">⚠️</span>'
        : c.status === 'fail'
          ? '<span class="icon-fail">❌</span>'
          : '·';
    return `<tr><td class="icon">${icon}</td><td>${escHtml(c.label)}</td><td class="num">${c.score}/${c.max}</td><td>${escHtml(c.evidence)}</td></tr>`;
  }).join('');
  return `<table class="check-table">
  <thead><tr><th class="icon">状态</th><th>项</th><th class="num">得分</th><th>证据</th></tr></thead>
  <tbody>${rows}</tbody>
</table>`;
}

function renderSubscoresHtml(subscores, dim) {
  if (!subscores || typeof subscores !== 'object') return '';
  const dict = (dim && SUBSCORE_DICT[dim]) || {};
  const items = Object.entries(subscores).map(([k, v]) => {
    const meta = dict[k] || { label: k };
    const label = meta.label || k;
    const showEn = meta.label && meta.label !== k ? `<span class="k-en">${escHtml(k)}</span>` : '';
    const desc = meta.desc ? `<div class="k-desc">${escHtml(meta.desc)}</div>` : '';
    const maxLabel = meta.max ? `<span class="v-max"> / ${meta.max}</span>` : '';
    return `<div class="sub-item">
  <div class="sub-head">
    <div class="k">${escHtml(label)}${showEn}</div>
    <div class="v">${escHtml(String(v))}${maxLabel}</div>
  </div>
  ${desc}
</div>`;
  }).join('');
  if (!items) return '';
  return `<h3>子项打分</h3><div class="sub-grid">${items}</div>`;
}

function renderRubricBlockHtml(dim) {
  const rb = RUBRIC_DICT[dim];
  if (!rb) return '';
  const list = rb.items.map(s => `<li>${escHtml(s)}</li>`).join('');
  const introHtml = rb.intro ? `<div class="rubric-intro">${escHtml(rb.intro)}</div>` : '';
  return `<div class="rubric-block">
  <div class="rubric-title">📐 评分标准 · ${escHtml(rb.title)}</div>
  ${introHtml}
  <ul>${list}</ul>
</div>`;
}

function renderScoreBreakdownHtml(d) {
  const dim = d.dim;
  const checks = (stat.checks || []).filter(c => c.dim === dim && c.max > 0);
  const lines = [];

  if (dim === 'd3') {
    const subs = d.subscores || {};
    const subItems = Object.entries(subs);
    const dict = SUBSCORE_DICT.d3 || {};
    lines.push(`<div class="bd-row"><span class="bd-label">LLM 子项加权得分</span><span class="bd-val">${d.finalScore} / ${d.max}</span></div>`);
    for (const [k, v] of subItems) {
      const meta = dict[k] || { label: k };
      const maxLabel = meta.max ? ` / ${meta.max}` : '';
      lines.push(`<div class="bd-detail">· ${escHtml(meta.label)} <span class="bd-en">${escHtml(k)}</span> · 得分 <strong>${escHtml(String(v))}</strong>${maxLabel}</div>`);
    }
    if (subItems.length) {
      const sumStr = subItems.map(([, v]) => v).join(' + ');
      lines.push(`<div class="bd-detail">· 累加:${escHtml(sumStr)} = ${d.finalScore}</div>`);
    }
    lines.push(`<div class="bd-row total"><span class="bd-label">最终</span><span class="bd-val">${d.finalScore} / ${d.max}</span></div>`);
  } else if (dim === 'd5') {
    lines.push(`<div class="bd-row"><span class="bd-label">静态部分(全分由静态规则)</span><span class="bd-val">${d.staticScore} / ${d.staticMax}</span></div>`);
    if (checks.length) {
      for (const c of checks) {
        lines.push(`<div class="bd-detail">· ${escHtml(c.label)} · 得分 <strong>${c.score}</strong> / ${c.max}</div>`);
      }
    } else {
      lines.push(`<div class="bd-detail bd-empty">· (无静态项命中)</div>`);
    }
    lines.push(`<div class="bd-row total"><span class="bd-label">最终</span><span class="bd-val">${d.finalScore} / ${d.max}</span></div>`);
  } else {
    const dynMax = d.max - d.staticMax;
    const llmContrib = d.llmMax > 0 ? (d.llmScore / d.llmMax) * dynMax : 0;
    lines.push(`<div class="bd-row"><span class="bd-label">① 静态部分</span><span class="bd-val">${d.staticScore} / ${d.staticMax}</span></div>`);
    if (checks.length) {
      for (const c of checks) {
        lines.push(`<div class="bd-detail">· ${escHtml(c.label)} · 得分 <strong>${c.score}</strong> / ${c.max}</div>`);
      }
    } else {
      lines.push(`<div class="bd-detail bd-empty">· (本维度无静态规则)</div>`);
    }
    lines.push(`<div class="bd-row"><span class="bd-label">② LLM 部分</span><span class="bd-val">(LLM 总评 ${d.llmScore} / ${d.llmMax}) × ${dynMax} = ${llmContrib.toFixed(2)}</span></div>`);
    const subs = d.subscores || {};
    const subItems = Object.entries(subs);
    if (subItems.length) {
      const dict = SUBSCORE_DICT[dim] || {};
      const previewItems = subItems.map(([k, v]) => {
        const meta = dict[k] || { label: k };
        return `${escHtml(meta.label)} ${v}`;
      });
      lines.push(`<div class="bd-detail">· 子项参考:${previewItems.join(' / ')}(子项为评估者打分参考,不直接累加)</div>`);
      lines.push(`<div class="bd-detail">· LLM 总评 <strong>${d.llmScore}</strong> / ${d.llmMax} 由评估者综合子项后给出</div>`);
    }
    lines.push(`<div class="bd-row total"><span class="bd-label">最终 = ① + ②</span><span class="bd-val">${d.staticScore} + ${llmContrib.toFixed(2)} = ${d.finalScore} / ${d.max}</span></div>`);
  }

  return `<div class="score-breakdown">
  <div class="bd-title">📊 得分计算</div>
  ${lines.join('\n')}
</div>`;
}

function renderDimHeaderHtml(d) {
  return `<header>
  <h2>${escHtml(d.dim.toUpperCase())} · ${escHtml(d.label)}</h2>
  <div class="score">${d.finalScore} <span class="max">/ ${d.max}</span></div>
</header>`;
}

function renderDimSectionHtml(d) {
  if (d.dim === 'd3') return renderD3SectionHtml(d);
  if (d.dim === 'd5') return renderD5SectionHtml(d);

  const parts = [renderDimHeaderHtml(d)];
  parts.push(renderRubricBlockHtml(d.dim));
  parts.push(renderScoreBreakdownHtml(d));
  const subHtml = renderSubscoresHtml(d.subscores, d.dim);
  if (subHtml) parts.push(subHtml);

  if (d.reasoning) {
    parts.push(`<h3>LLM 评语</h3><blockquote class="reasoning">${escHtml(d.reasoning)}</blockquote>`);
  }

  if (d.evidence && d.evidence.length) {
    parts.push(`<h3>证据</h3><ul class="evidence">${d.evidence.slice(0, 6).map(e => `<li>${escHtml(e)}</li>`).join('')}</ul>`);
  }

  const staticChecks = (stat.checks || []).filter(c => c.dim === d.dim && c.max > 0);
  if (staticChecks.length) {
    parts.push(`<h3>静态检查</h3>${renderCheckTableHtml(staticChecks)}`);
  }

  if (d.suggestions && d.suggestions.length) {
    parts.push(`<h3>改进建议</h3><ul class="suggestions">${d.suggestions.slice(0, 5).map(s => `<li>${escHtml(s)}</li>`).join('')}</ul>`);
  }

  return `<section class="card dim-section">${parts.join('\n')}</section>`;
}

function renderD3SectionHtml(d) {
  const parts = [renderDimHeaderHtml(d)];
  parts.push(renderRubricBlockHtml(d.dim));
  parts.push(renderScoreBreakdownHtml(d));

  if (d.metrics) {
    parts.push(`<h3>指标</h3>
<table class="check-table">
  <thead><tr><th>指标</th><th class="num">值</th></tr></thead>
  <tbody>
    <tr><td>cap_pass_at_1</td><td class="num">${escHtml(String(d.metrics.cap_pass_at_1 ?? '—'))}</td></tr>
    <tr><td>cap_delta_avg</td><td class="num">${escHtml(String(d.metrics.cap_delta_avg ?? '—'))}</td></tr>
    <tr><td>regression_degradation</td><td class="num">${escHtml(String(d.metrics.regression_degradation ?? '—'))}</td></tr>
    <tr><td>token_change_est</td><td class="num">${escHtml(String(d.metrics.token_change_est ?? '—'))}</td></tr>
  </tbody>
</table>`);
  }

  const subHtml = renderSubscoresHtml(d.subscores, d.dim);
  if (subHtml) parts.push(subHtml);

  if (d.reasoning) {
    parts.push(`<h3>总评</h3><blockquote class="reasoning">${escHtml(d.reasoning)}</blockquote>`);
  }

  const tasks = d.tasks || [];
  const cap = tasks.filter(t => t.kind === 'capability');
  const reg = tasks.filter(t => t.kind === 'regression');

  function renderTaskTable(items, title) {
    if (!items.length) return '';
    const rows = items.map((t, i) => {
      const delta = ((Number(t.with_skill) || 0) - (Number(t.baseline) || 0)).toFixed(1);
      return `<tr><td class="num">${i + 1}</td><td>${escHtml(t.task)}</td><td class="num">${escHtml(String(t.baseline ?? '—'))}</td><td class="num">${escHtml(String(t.with_skill ?? '—'))}</td><td class="num">${delta}</td><td>${escHtml(t.rationale || '')}</td></tr>`;
    }).join('');
    return `<h3>${escHtml(title)}</h3>
<table class="check-table">
  <thead><tr><th class="num">#</th><th>Task</th><th class="num">Baseline</th><th class="num">With-Skill</th><th class="num">Δ</th><th>Rationale</th></tr></thead>
  <tbody>${rows}</tbody>
</table>`;
  }
  const capHtml = renderTaskTable(cap, 'Capability 任务');
  const regHtml = renderTaskTable(reg, 'Regression 任务');
  if (capHtml) parts.push(capHtml);
  if (regHtml) parts.push(regHtml);

  if (d.suggestions && d.suggestions.length) {
    parts.push(`<h3>改进建议</h3><ul class="suggestions">${d.suggestions.slice(0, 5).map(s => `<li>${escHtml(s)}</li>`).join('')}</ul>`);
  }

  return `<section class="card dim-section">${parts.join('\n')}</section>`;
}

function renderD5SectionHtml(d) {
  const parts = [renderDimHeaderHtml(d)];
  parts.push(renderRubricBlockHtml(d.dim));
  parts.push(renderScoreBreakdownHtml(d));
  const staticChecks = (stat.checks || []).filter(c => c.dim === 'd5' && c.max > 0);
  if (staticChecks.length) {
    parts.push(`<h3>静态检查(全分由静态规则贡献)</h3>${renderCheckTableHtml(staticChecks)}`);
  } else {
    parts.push('<p class="empty-state">无静态检查项</p>');
  }
  if (d.suggestions && d.suggestions.length) {
    parts.push(`<h3>改进建议</h3><ul class="suggestions">${d.suggestions.slice(0, 5).map(s => `<li>${escHtml(s)}</li>`).join('')}</ul>`);
  }
  return `<section class="card dim-section">${parts.join('\n')}</section>`;
}

function renderStaticChecksTableRowsHtml(s) {
  return (s.checks || []).map(c => {
    const icon = c.status === 'ok'
      ? '<span class="icon-ok">✅</span>'
      : c.status === 'warn'
        ? '<span class="icon-warn">⚠️</span>'
        : c.status === 'fail'
          ? '<span class="icon-fail">❌</span>'
          : '·';
    const score = c.max > 0 ? `${c.score}/${c.max}` : '—';
    return `<tr>
  <td>${escHtml(c.dim.toUpperCase())}</td>
  <td class="icon">${icon}</td>
  <td>${escHtml(c.label)}</td>
  <td class="num">${score}</td>
  <td>${escHtml(c.evidence)}</td>
</tr>`;
  }).join('\n');
}

function renderMetaRowsHtml(c, agg) {
  const rows = [
    ['Skill', `<code>${escHtml(agg.skillName)}</code>`],
    ['Run ID', `<code>${escHtml(agg.runId)}</code>`],
    ['生成时间', escHtml(agg.createdAt)],
    ['Skill 根目录', `<code>${escHtml(agg.skillRoot)}</code>`],
    ['Frontmatter version', escHtml(c.frontmatter?.version || '未声明')],
    ['Description 长度', String((c.frontmatter?.description || '').length)],
    ['正文字数', String(c.bodyWords)],
    ['正文行数', String(c.bodyLines)],
    ['文件总数', String(c.fileCount)],
    ['顶层文件', escHtml((c.topLevelFiles || []).join(', ') || '(无)')],
    ['静态规则通过', `${agg.staticPassed} / ${agg.staticTotal}`],
    ['工作目录', `<code>${escHtml(workDir)}</code>`],
  ];
  return rows.map(([k, v]) => `<tr><td>${escHtml(k)}</td><td>${v}</td></tr>`).join('\n');
}

// ====== 写文件 ======
const ts = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
const safeName = String(aggregate.skillName || 'skill').replace(/[^\w.-]+/g, '_');

fs.mkdirSync(outDirArg, { recursive: true });
const reportPath = path.join(outDirArg, `skill-eval-${safeName}-${ts}.md`);
const htmlPath = path.join(outDirArg, `skill-eval-${safeName}-${ts}.html`);
const mdFileName = path.basename(reportPath);

const archiveDir = path.join(os.homedir(), '.claude', 'skills', 'skill-evaluator', 'reports');
fs.mkdirSync(archiveDir, { recursive: true });
const archivePath = path.join(archiveDir, `${aggregate.runId}.md`);
const htmlArchivePath = path.join(archiveDir, `${aggregate.runId}.html`);

// 先写 md
fs.writeFileSync(reportPath, md);
fs.writeFileSync(archivePath, md);

// 再渲染 html(md 已经备好,可以 base64 嵌入)
const radarSvg = renderRadarSvg(aggregate.dimensions);
const dimOverviewRowsHtml = renderDimOverviewRowsHtml(aggregate.dimensions);
const improvementsHighHtml = renderImprovementsListHtml(aggregate.improvements?.high);
const improvementsMediumHtml = renderImprovementsListHtml(aggregate.improvements?.medium);
const improvementsLowHtml = renderImprovementsListHtml(aggregate.improvements?.low);
const dimSectionsHtml = aggregate.dimensions.map(renderDimSectionHtml).join('\n');
const metaRowsHtml = renderMetaRowsHtml(ctx, aggregate);
const staticChecksTableRowsHtml = renderStaticChecksTableRowsHtml(stat);
const vetoBannerHtml = renderVetoBannerHtml(aggregate);
const mdBase64 = Buffer.from(md, 'utf8').toString('base64');

const htmlPlaceholders = {
  '{{titleSkill}}': escHtml(aggregate.skillName),
  '{{runId}}': escHtml(aggregate.runId),
  '{{createdAt}}': escHtml(aggregate.createdAt),
  '{{skillRoot}}': escHtml(aggregate.skillRoot),
  '{{totalScore}}': String(aggregate.totalScore),
  '{{totalMax}}': String(aggregate.totalMax),
  '{{normalized100}}': String(aggregate.normalized100),
  '{{verdict}}': escHtml(aggregate.verdict),
  '{{verdictLabel}}': escHtml(aggregate.verdictLabel),
  '{{vetoBannerHtml}}': vetoBannerHtml,
  '{{radarSvg}}': radarSvg,
  '{{dimOverviewRowsHtml}}': dimOverviewRowsHtml,
  '{{improvementsHighHtml}}': improvementsHighHtml,
  '{{improvementsMediumHtml}}': improvementsMediumHtml,
  '{{improvementsLowHtml}}': improvementsLowHtml,
  '{{dimSectionsHtml}}': dimSectionsHtml,
  '{{metaRowsHtml}}': metaRowsHtml,
  '{{staticChecksTableRowsHtml}}': staticChecksTableRowsHtml,
  '{{mdBase64}}': mdBase64,
  '{{mdFileName}}': mdFileName,
};

let html = htmlTpl;
for (const [k, v] of Object.entries(htmlPlaceholders)) {
  html = html.split(k).join(String(v));
}

fs.writeFileSync(htmlPath, html);
fs.writeFileSync(htmlArchivePath, html);

ok({
  reportPath,
  archivePath,
  htmlPath,
  htmlArchivePath,
  totalScore: aggregate.totalScore,
  totalMax: aggregate.totalMax,
  normalized100: aggregate.normalized100,
  verdict: aggregate.verdict,
  verdictLabel: aggregate.verdictLabel,
  vetoTriggered: aggregate.vetoTriggered,
});
