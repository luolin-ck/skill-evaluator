#!/usr/bin/env node
// score.mjs <ctxPath>
// 聚合 static.json + llm_d1..d4.json,按 weights.json 计算最终得分与判定
// 输出 aggregate.json 到 workDir,同时单行 JSON 摘要到 stdout

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_DIR = path.resolve(__dirname, '..', 'rules');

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
const weights = JSON.parse(fs.readFileSync(path.join(RULES_DIR, 'weights.json'), 'utf8'));
const workDir = ctx.workDir;

const staticPath = path.join(workDir, 'static.json');
if (!fs.existsSync(staticPath)) fail(`missing static.json: ${staticPath}`);
const stat = JSON.parse(fs.readFileSync(staticPath, 'utf8'));

function readLlm(dim) {
  const p = path.join(workDir, `llm_${dim}.json`);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function round2(v) { return Math.round(v * 100) / 100; }

// 标准维度合成:final = static_score + (llm_score / llm_max) * (max - static_max)
function blend(dim, llm) {
  const w = weights.dimensions[dim];
  const ss = stat.dimensionStaticScores[dim] || { score: 0, max: 0 };
  const staticScore = ss.score;
  const staticMax = w.static_max;
  const llmMax = w.llm_max;
  const dynMax = w.max - staticMax;
  let llmScore = 0;
  let llmReasoning = null;
  let llmSubscores = null;
  let llmSuggestions = [];
  let llmEvidence = [];
  if (llmMax > 0 && llm && typeof llm.llm_score === 'number') {
    llmScore = clamp(llm.llm_score, 0, llmMax);
    llmReasoning = llm.reasoning || null;
    llmSubscores = llm.subscores || null;
    llmSuggestions = Array.isArray(llm.suggestions) ? llm.suggestions : [];
    llmEvidence = Array.isArray(llm.evidence) ? llm.evidence : [];
  }
  const dynScore = llmMax > 0 ? (llmScore / llmMax) * dynMax : 0;
  const finalScore = round2(staticScore + dynScore);
  return {
    dim,
    label: w.label,
    max: w.max,
    staticScore,
    staticMax,
    llmScore,
    llmMax,
    finalScore,
    reasoning: llmReasoning,
    subscores: llmSubscores,
    suggestions: llmSuggestions,
    evidence: llmEvidence,
  };
}

// D3 特殊:全部由 LLM 推理产出的 metrics 按 sub_weights 加权
function scoreD3(llm) {
  const w = weights.dimensions.d3;
  const sw = w.sub_weights;
  const th = weights.d3_thresholds;
  const max = w.max;

  if (!llm || !llm.metrics) {
    return {
      dim: 'd3',
      label: w.label,
      max,
      staticScore: 0,
      staticMax: 0,
      llmScore: 0,
      llmMax: max,
      finalScore: 0,
      reasoning: 'D3 LLM 评测缺失(llm_d3.json 不存在或无 metrics 字段)',
      subscores: null,
      suggestions: ['补齐 D3 思维实验式评测:让评估者按 d3_behavioral.md 流程推理 10 条任务'],
      evidence: [],
      metrics: null,
      tasks: [],
    };
  }

  const m = llm.metrics;
  const capPassAt1 = clamp(Number(m.cap_pass_at_1) || 0, 0, 1);
  const capDeltaAvg = clamp(Number(m.cap_delta_avg) || 0, -4, 4);
  const regDeg = clamp(Number(m.regression_degradation) || 0, 0, 1);
  const tokenChg = clamp(Number(m.token_change_est) || 0, 0, 5);

  // 任务列表手动统计 caret_2(全 trial 通过 = baseline+with_skill 都 ≥ 3.5 视为稳定)
  const tasks = Array.isArray(llm.tasks) ? llm.tasks : [];
  const capTasks = tasks.filter(t => t.kind === 'capability');
  const stableCount = capTasks.filter(t => (Number(t.with_skill) || 0) >= th.cap_pass_threshold).length;
  const capPassCaret2 = capTasks.length ? stableCount / capTasks.length : 0;

  // 子项打分(0~满分)
  const subs = {
    cap_pass_at_1: round2(capPassAt1 * sw.cap_pass_at_1),
    cap_pass_caret_2: round2(capPassCaret2 * sw.cap_pass_caret_2),
    // cap_delta: 把 [-4,+4] 映射到 [0,1],只奖励正向 delta
    cap_delta: round2(clamp(capDeltaAvg / 4, 0, 1) * sw.cap_delta),
    // 退化指数:< excellent 满分,< warn 线性,>warn 给 0
    regression_degradation: round2(
      regDeg <= th.regression_excellent
        ? sw.regression_degradation
        : regDeg >= th.regression_warn
          ? 0
          : sw.regression_degradation * (1 - (regDeg - th.regression_excellent) / (th.regression_warn - th.regression_excellent))
    ),
    // token 变化:< excellent 满分,> warn 给 0
    token_change: round2(
      tokenChg <= th.token_excellent
        ? sw.token_change
        : tokenChg >= th.token_warn
          ? 0
          : sw.token_change * (1 - (tokenChg - th.token_excellent) / (th.token_warn - th.token_excellent))
    ),
  };
  const finalScore = round2(Object.values(subs).reduce((a, b) => a + b, 0));

  return {
    dim: 'd3',
    label: w.label,
    max,
    staticScore: 0,
    staticMax: 0,
    llmScore: finalScore,
    llmMax: max,
    finalScore,
    reasoning: llm.reasoning || null,
    subscores: subs,
    suggestions: Array.isArray(llm.suggestions) ? llm.suggestions : [],
    evidence: [],
    metrics: m,
    tasks,
  };
}

const llmD1 = readLlm('d1');
const llmD2 = readLlm('d2');
const llmD3 = readLlm('d3');
const llmD4 = readLlm('d4');

const dimensions = [
  blend('d1', llmD1),
  blend('d2', llmD2),
  scoreD3(llmD3),
  blend('d4', llmD4),
  blend('d5', null), // D5 全静态
];

let totalScore = round2(dimensions.reduce((a, d) => a + d.finalScore, 0));
const totalMax = weights.total_max;
const vetoTriggered = !!stat.veto;
const vetoReasons = stat.vetoReasons || [];

if (vetoTriggered) totalScore = 0;

const normalized100 = round2((totalScore / totalMax) * 100);

const th = weights.verdict_thresholds;
let verdict;
if (vetoTriggered) verdict = 'rejected';
else if (totalScore >= th.excellent) verdict = 'excellent';
else if (totalScore >= th.qualified) verdict = 'qualified';
else if (totalScore >= th.needs_improvement) verdict = 'needs_improvement';
else verdict = 'rejected';

const verdictLabel = weights.verdict_labels[verdict];

// 改进方向:按维度缺分排序 + LLM 提供的 suggestions + dangerSignals
function buildImprovements() {
  const high = [];
  const medium = [];
  const low = [];

  if (vetoTriggered) {
    for (const r of vetoReasons) {
      high.push(`【一票否决】${r}`);
    }
  }

  // 危险信号(safety dangerSignals)优先归到 high
  for (const s of (stat.dangerSignals || []).slice(0, 5)) {
    if (s.severity === 'veto') continue; // 已在上面
    high.push(`【安全警示】${s.message || s.rule}`);
  }

  // 维度缺分排序
  const ranked = [...dimensions]
    .map(d => ({ ...d, gap: d.max - d.finalScore, gapRatio: (d.max - d.finalScore) / d.max }))
    .sort((a, b) => b.gap - a.gap);

  for (const d of ranked) {
    if (d.gap < 1) continue;
    const sugs = (d.suggestions || []).slice(0, 2);
    if (!sugs.length) continue;
    const bucket = d.gapRatio >= 0.5 ? high : d.gapRatio >= 0.25 ? medium : low;
    for (const s of sugs) bucket.push(`【${d.dim.toUpperCase()} ${d.label}】${s}`);
  }

  // 静态规则失败项(扣分明显)
  const failedChecks = (stat.checks || []).filter(c => c.status === 'warn' || c.status === 'fail').filter(c => c.max > 0);
  for (const c of failedChecks.slice(0, 8)) {
    const ratio = (c.max - c.score) / c.max;
    if (ratio < 0.5) continue;
    const line = `【${c.dim.toUpperCase()} 静态】${c.label} — ${c.evidence}`;
    const bucket = ratio >= 0.75 ? medium : low;
    if (!bucket.includes(line) && !high.includes(line)) bucket.push(line);
  }

  return {
    high: [...new Set(high)].slice(0, 10),
    medium: [...new Set(medium)].slice(0, 10),
    low: [...new Set(low)].slice(0, 10),
  };
}

const improvements = buildImprovements();

const aggregate = {
  runId: ctx.runId,
  skillName: ctx.skillName,
  skillRoot: ctx.skillRoot,
  totalScore,
  totalMax,
  normalized100,
  verdict,
  verdictLabel,
  vetoTriggered,
  vetoReasons,
  dimensions,
  improvements,
  staticPassed: stat.passedCount,
  staticTotal: stat.totalCount,
  createdAt: new Date().toISOString(),
};

const aggregatePath = path.join(workDir, 'aggregate.json');
fs.writeFileSync(aggregatePath, JSON.stringify(aggregate, null, 2));

ok({
  aggregatePath,
  totalScore,
  totalMax,
  normalized100,
  verdict,
  verdictLabel,
  vetoTriggered,
});
