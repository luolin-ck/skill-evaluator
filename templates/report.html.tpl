<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{titleSkill}} 的检测报告</title>
<style>
  :root {
    /* Editorial warm palette inspired by Anthropic Claude design tokens */
    --canvas: #faf9f5;
    --surface-soft: #f5f0e8;
    --surface-card: #efe9de;
    --surface-strong: #e8e0d2;
    --hairline: #e6dfd8;
    --hairline-soft: #ebe6df;
    --ink: #141413;
    --body-strong: #252523;
    --body: #3d3d3a;
    --muted: #6c6a64;
    --muted-soft: #8e8b82;
    --primary: #cc785c;
    --primary-active: #a9583e;
    --primary-soft: rgba(204, 120, 92, 0.12);
    --on-primary: #ffffff;
    --surface-dark: #181715;
    --surface-dark-elevated: #252320;
    --on-dark: #faf9f5;
    --on-dark-soft: #a09d96;
    --accent-teal: #5db8a6;
    --accent-amber: #e8a55a;
    --good: #5db872;
    --warn: #d4a017;
    --bad: #c64545;
    --ok-bg: rgba(93, 184, 114, 0.12);
    --warn-bg: rgba(212, 160, 23, 0.14);
    --bad-bg: rgba(198, 69, 69, 0.10);
    --font-display: "Tiempos Headline", "Cormorant Garamond", "EB Garamond", "Georgia", "Songti SC", "Source Han Serif SC", serif;
    --font-body: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    --font-mono: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    --radius-sm: 6px;
    --radius-md: 8px;
    --radius-lg: 12px;
    --radius-xl: 16px;
    --radius-pill: 9999px;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: var(--font-body);
    background: var(--canvas);
    color: var(--body);
    font-size: 16px;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  .container { max-width: 1120px; margin: 0 auto; padding: 48px 32px 96px; }

  /* Header — editorial display */
  .topbar {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 32px;
    margin-bottom: 32px;
    padding-bottom: 24px;
    border-bottom: 1px solid var(--hairline);
  }
  .topbar h1 {
    font-family: var(--font-display);
    font-size: 40px;
    font-weight: 400;
    line-height: 1.1;
    letter-spacing: -0.8px;
    color: var(--ink);
    margin: 0 0 12px 0;
  }
  .topbar h1::before {
    content: "✺";
    color: var(--primary);
    font-size: 22px;
    margin-right: 12px;
    vertical-align: 4px;
  }
  .topbar .subtitle {
    font-size: 13px;
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .topbar .subtitle code {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--body-strong);
  }
  .download-btn {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 10px 20px;
    height: 40px;
    background: var(--primary);
    color: var(--on-primary);
    border: none;
    border-radius: var(--radius-md);
    font-family: var(--font-body);
    font-size: 14px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .download-btn:hover { background: var(--primary-active); }
  .download-btn:active { transform: translateY(1px); }
  .download-btn svg { width: 14px; height: 14px; }

  /* Cards */
  .card {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--radius-lg);
    padding: 32px;
    margin-bottom: 20px;
  }
  .card h2 {
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 400;
    letter-spacing: -0.3px;
    line-height: 1.2;
    color: var(--ink);
    margin: 0 0 20px 0;
  }
  .card h3 {
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    color: var(--muted);
    margin: 18px 0 10px 0;
  }

  /* Summary */
  .summary { display: grid; grid-template-columns: minmax(240px, 0.85fr) minmax(0, 1.6fr); gap: 24px; align-items: stretch; }
  .summary > div:first-child {
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 8px 0;
  }
  .summary h2 { margin-bottom: 24px; }
  .summary-score {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 12px;
  }
  .summary-score .num {
    font-family: var(--font-display);
    font-size: 64px;
    font-weight: 400;
    line-height: 1;
    letter-spacing: -2px;
    color: var(--ink);
  }
  .summary-score .max {
    font-family: var(--font-display);
    font-size: 22px;
    color: var(--muted);
    font-weight: 400;
  }
  .summary-norm {
    font-size: 14px;
    color: var(--muted);
    margin-bottom: 18px;
  }
  .summary-norm strong { color: var(--ink); font-weight: 500; }
  .verdict-chip {
    display: inline-flex;
    align-self: flex-start;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    width: fit-content;
  }
  .verdict-excellent { background: var(--ok-bg); color: var(--good); }
  .verdict-qualified { background: var(--primary-soft); color: var(--primary-active); }
  .verdict-needs_improvement { background: var(--warn-bg); color: var(--warn); }
  .verdict-rejected { background: var(--bad-bg); color: var(--bad); }

  .veto-banner {
    margin-top: 16px;
    padding: 14px 16px;
    background: var(--bad-bg);
    border: 1px solid rgba(198, 69, 69, 0.3);
    border-radius: var(--radius-md);
    color: var(--bad);
    font-size: 13px;
  }
  .veto-banner strong { display: block; margin-bottom: 4px; font-weight: 600; }

  /* Radar */
  .radar-wrap {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 0;
    overflow: visible;
    min-width: 0;
  }
  .radar-wrap svg { width: 100%; max-width: 720px; height: auto; overflow: visible; display: block; }

  /* Dimension overview table */
  .dim-table { width: 100%; border-collapse: collapse; font-size: 14px; }
  .dim-table th, .dim-table td {
    text-align: left;
    padding: 12px 14px;
    border-bottom: 1px solid var(--hairline);
  }
  .dim-table th {
    font-weight: 500;
    color: var(--muted);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    white-space: nowrap;
  }
  .dim-table td { color: var(--body-strong); }
  .dim-table td.num, .dim-table th.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-family: var(--font-mono);
  }
  .progress {
    position: relative;
    height: 6px;
    background: var(--hairline);
    border-radius: var(--radius-pill);
    overflow: hidden;
    min-width: 100px;
  }
  .progress > span {
    display: block;
    height: 100%;
    background: var(--primary);
    border-radius: var(--radius-pill);
  }
  .progress.p-good > span { background: var(--good); }
  .progress.p-warn > span { background: var(--warn); }
  .progress.p-bad > span { background: var(--bad); }

  /* Improvements */
  .impr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .impr-col {
    border: 1px solid var(--hairline);
    border-radius: var(--radius-lg);
    padding: 20px 22px;
    background: var(--canvas);
  }
  .impr-col h3 {
    margin: 0 0 12px 0;
    text-transform: none;
    letter-spacing: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }
  .impr-col.high { border-color: rgba(198, 69, 69, 0.35); background: var(--bad-bg); }
  .impr-col.medium { border-color: rgba(212, 160, 23, 0.35); background: var(--warn-bg); }
  .impr-col.low { border-color: rgba(93, 184, 114, 0.35); background: var(--ok-bg); }
  .impr-col ul { margin: 0; padding-left: 18px; }
  .impr-col li { margin-bottom: 8px; font-size: 13px; line-height: 1.55; color: var(--body-strong); }
  .impr-col .empty { color: var(--muted); font-style: italic; font-size: 12px; margin: 0; }

  /* Dimension detail */
  .dim-section { margin-bottom: 20px; }
  .dim-section header {
    display: flex; align-items: baseline; justify-content: space-between;
    margin-bottom: 16px; gap: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--hairline-soft);
  }
  .dim-section header h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 26px;
    font-weight: 400;
    letter-spacing: -0.3px;
    color: var(--ink);
  }
  .dim-section header .score {
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: 400;
    letter-spacing: -0.5px;
    color: var(--primary);
    font-variant-numeric: tabular-nums;
  }
  .dim-section header .score .max {
    font-size: 14px;
    color: var(--muted);
    font-weight: 400;
    font-family: var(--font-body);
  }

  .sub-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 12px;
    margin: 8px 0 16px;
  }
  .sub-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    background: var(--canvas);
    border: 1px solid var(--hairline);
    border-radius: var(--radius-md);
    font-size: 13px;
  }
  .sub-item .sub-head {
    display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
  }
  .sub-item .k { font-weight: 600; color: var(--ink); }
  .sub-item .k-en {
    display: inline-block;
    margin-left: 6px;
    font-size: 11px;
    font-weight: 500;
    color: var(--muted);
    font-family: var(--font-mono);
  }
  .sub-item .v {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    font-family: var(--font-mono);
    color: var(--primary-active);
  }
  .sub-item .v-max { color: var(--muted); font-weight: 400; font-size: 12px; margin-left: 2px; }
  .sub-item .k-desc { color: var(--muted); font-size: 12px; line-height: 1.55; }

  .score-breakdown {
    margin: 6px 0 16px 0;
    padding: 16px 18px;
    border: 1px solid var(--hairline);
    border-radius: var(--radius-md);
    background: var(--canvas);
    font-size: 13px;
  }
  .score-breakdown .bd-title {
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 10px;
    color: var(--ink);
  }
  .score-breakdown .bd-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding: 4px 0;
  }
  .score-breakdown .bd-row .bd-label { color: var(--muted); }
  .score-breakdown .bd-row .bd-val {
    font-variant-numeric: tabular-nums;
    font-family: var(--font-mono);
    color: var(--body-strong);
    font-weight: 500;
  }
  .score-breakdown .bd-row.total {
    margin-top: 8px;
    padding-top: 10px;
    border-top: 1px dashed var(--hairline);
  }
  .score-breakdown .bd-row.total .bd-label { color: var(--ink); font-weight: 600; }
  .score-breakdown .bd-row.total .bd-val { font-weight: 700; color: var(--primary-active); }
  .score-breakdown .bd-detail {
    padding: 2px 0 2px 14px;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
  }
  .score-breakdown .bd-detail .bd-en {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--muted-soft);
  }
  .score-breakdown .bd-detail.bd-empty { font-style: italic; }

  .rubric-block {
    margin: 6px 0 16px 0;
    padding: 16px 18px;
    border: 1px dashed var(--hairline);
    border-radius: var(--radius-md);
    background: var(--surface-soft);
  }
  .rubric-block .rubric-title {
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 6px;
    color: var(--ink);
  }
  .rubric-block .rubric-intro {
    font-size: 13px;
    color: var(--body);
    margin: 4px 0 10px 0;
    line-height: 1.65;
  }
  .rubric-block ul { margin: 0; padding-left: 20px; }
  .rubric-block li { font-size: 12.5px; color: var(--body-strong); margin-bottom: 6px; line-height: 1.65; }

  .impr-col li small.rubric {
    display: block;
    margin-top: 4px;
    color: var(--muted);
    font-size: 11.5px;
    font-style: italic;
    line-height: 1.5;
  }
  .impr-col li .impr-tag {
    display: inline-block;
    margin-right: 6px;
    padding: 1px 8px;
    background: var(--canvas);
    border: 1px solid var(--hairline);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    color: var(--primary-active);
  }

  blockquote.reasoning {
    margin: 0 0 14px 0;
    padding: 14px 18px;
    background: var(--surface-soft);
    border-left: 3px solid var(--primary);
    border-radius: var(--radius-sm);
    color: var(--body-strong);
    font-size: 14px;
    line-height: 1.65;
    font-style: italic;
  }

  ul.evidence, ul.suggestions {
    margin: 0 0 14px 0;
    padding-left: 22px;
  }
  ul.evidence li, ul.suggestions li {
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--body-strong);
    line-height: 1.6;
  }

  .check-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px; }
  .check-table th, .check-table td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid var(--hairline);
    vertical-align: top;
    color: var(--body-strong);
  }
  .check-table th {
    font-weight: 500;
    color: var(--muted);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    white-space: nowrap;
  }
  .check-table td.num, .check-table th.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-family: var(--font-mono);
    white-space: nowrap;
  }
  .check-table .icon { width: 56px; text-align: center; white-space: nowrap; }
  .icon-ok { color: var(--good); }
  .icon-warn { color: var(--warn); }
  .icon-fail { color: var(--bad); }

  details.appendix {
    background: var(--surface-card);
    border: 1px solid var(--hairline);
    border-radius: var(--radius-lg);
    padding: 0 32px;
    margin-bottom: 20px;
  }
  details.appendix summary {
    padding: 22px 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 20px;
    letter-spacing: -0.2px;
    color: var(--ink);
    cursor: pointer;
    list-style: none;
    user-select: none;
  }
  details.appendix summary::-webkit-details-marker { display: none; }
  details.appendix summary::before {
    content: "+";
    display: inline-block;
    width: 22px;
    color: var(--primary);
    font-family: var(--font-body);
    font-weight: 400;
  }
  details.appendix[open] summary::before { content: "−"; }
  details.appendix[open] summary { border-bottom: 1px solid var(--hairline); margin-bottom: 18px; }
  details.appendix > :not(summary) { padding-bottom: 22px; }

  .meta-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .meta-table td {
    padding: 8px 12px;
    border-bottom: 1px solid var(--hairline);
    vertical-align: top;
    color: var(--body-strong);
  }
  .meta-table td:first-child { color: var(--muted); width: 28%; }
  .meta-table td code {
    background: var(--canvas);
    border: 1px solid var(--hairline);
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .empty-state { color: var(--muted); font-style: italic; font-size: 13px; margin: 0; }

  .dim-detail-heading {
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: 400;
    letter-spacing: -0.4px;
    line-height: 1.15;
    color: var(--ink);
    margin: 40px 0 20px 0;
  }
  .dim-detail-heading::before {
    content: "—";
    color: var(--primary);
    margin-right: 12px;
    font-weight: 300;
  }

  @media (max-width: 760px) {
    .container { padding: 32px 20px 64px; }
    .topbar { flex-direction: column; }
    .topbar h1 { font-size: 32px; }
    .summary { grid-template-columns: 1fr; gap: 20px; }
    .summary-score .num { font-size: 48px; }
    .impr-grid { grid-template-columns: 1fr; }
    .card { padding: 24px 20px; }
  }
  @media print {
    body { background: #fff; }
    .download-btn { display: none; }
    .card, details.appendix { break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="container">
  <header class="topbar">
    <div>
      <h1>{{titleSkill}} 的检测报告</h1>
      <div class="subtitle">
        <span>runId <code>{{runId}}</code></span>
        <span>生成时间 {{createdAt}}</span>
        <span>评测目录 <code>{{skillRoot}}</code></span>
      </div>
    </div>
    <button id="btn-download-md" class="download-btn" type="button" aria-label="下载为 Markdown 文档">
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5a.5.5 0 0 1 .5.5v7.793l2.146-2.147a.5.5 0 1 1 .708.708l-3 3a.5.5 0 0 1-.708 0l-3-3a.5.5 0 1 1 .708-.708L7.5 9.793V2a.5.5 0 0 1 .5-.5z"/>
        <path d="M2 13a.5.5 0 0 1 .5-.5h11a.5.5 0 0 1 0 1h-11A.5.5 0 0 1 2 13z"/>
      </svg>
      下载为 MD
    </button>
  </header>

  <section class="card summary">
    <div>
      <h2>总评</h2>
      <div class="summary-score">
        <span class="num">{{normalized100}}</span>
        <span class="max">/ 100</span>
      </div>
      <div class="summary-norm">原始 <strong>{{totalScore}} / {{totalMax}}</strong></div>
      <span class="verdict-chip verdict-{{verdict}}">{{verdictLabel}}</span>
      {{vetoBannerHtml}}
    </div>
    <div class="radar-wrap">{{radarSvg}}</div>
  </section>

  <section class="card">
    <h2>五维总览</h2>
    <table class="dim-table">
      <thead>
        <tr>
          <th>维度</th>
          <th class="num">满分</th>
          <th class="num">实得</th>
          <th class="num">静态</th>
          <th class="num">LLM</th>
          <th>占比</th>
        </tr>
      </thead>
      <tbody>{{dimOverviewRowsHtml}}</tbody>
    </table>
  </section>

  <section class="card">
    <h2>优化修改建议</h2>
    <div class="impr-grid">
      <div class="impr-col high">
        <h3>🔴 高优先级</h3>
        {{improvementsHighHtml}}
      </div>
      <div class="impr-col medium">
        <h3>🟡 中优先级</h3>
        {{improvementsMediumHtml}}
      </div>
      <div class="impr-col low">
        <h3>🟢 低优先级</h3>
        {{improvementsLowHtml}}
      </div>
    </div>
  </section>

  <section>
    <h2 class="dim-detail-heading">各维度评测细节</h2>
    {{dimSectionsHtml}}
  </section>

  <details class="appendix">
    <summary>附录 · 元信息</summary>
    <table class="meta-table">
      <tbody>{{metaRowsHtml}}</tbody>
    </table>
  </details>

  <details class="appendix">
    <summary>附录 · 静态检查总表</summary>
    <table class="check-table">
      <thead>
        <tr>
          <th>维度</th>
          <th class="icon">状态</th>
          <th>项</th>
          <th class="num">得分</th>
          <th>证据</th>
        </tr>
      </thead>
      <tbody>{{staticChecksTableRowsHtml}}</tbody>
    </table>
  </details>
</div>

<script id="md-source" type="text/plain">{{mdBase64}}</script>
<script>
(function () {
  var btn = document.getElementById('btn-download-md');
  if (!btn) return;
  btn.addEventListener('click', function () {
    try {
      var b64 = (document.getElementById('md-source').textContent || '').replace(/\s+/g, '');
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '{{mdFileName}}';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
      }, 0);
    } catch (e) {
      alert('下载失败:' + (e && e.message ? e.message : e));
    }
  });
})();
</script>
</body>
</html>
