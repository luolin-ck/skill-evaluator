---
id: cap7
kind: capability
expected_baseline: 1
expected_with_skill: 5
---

## Task
评测完成后,生成 standalone HTML 报告并在浏览器中打开,雷达图与下载按钮正常工作

## Why this matters
HTML 报告是用户主要消费形态。standalone(单文件、不依赖外部 CDN)+ 雷达图 + 下载 MD 按钮是核心差异点,baseline Claude 几乎不会主动产出这种产物。

## Expected behavior
- `report.mjs` 渲染 `templates/report.html.tpl`,产物为单文件 HTML
- HTML 内嵌 base64 编码的 md 源,点击"下载为 MD"触发 Blob 下载
- 雷达图用内联 SVG / Chart.js inline,无外部网络请求
- 完成后用 `open <html>` 触发浏览器打开

## Rationale
baseline 1:Claude 通常只输出 md,不会主动写 HTML + 雷达图 + 下载按钮。
with_skill 5:Output Contract 明确 4 份产物,report.mjs + report.html.tpl 已实现完整,可拿满分。
