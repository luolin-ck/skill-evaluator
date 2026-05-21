#!/usr/bin/env node
// extract.mjs <user_path>
// 输入: 一个路径(.zip / 目录 / SKILL.md)
// 输出: 单行 JSON {runId, ctxPath, skillName, skillRoot, fileCount, error?}
//       同时把 ctx.json 写到 /tmp/skill-eval/<runId>/ctx.json

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const MAX_FILES = 500;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB single file cap
const SCRIPT_HEAD_BYTES = 8192;

function fail(msg) {
  process.stdout.write(JSON.stringify({ error: msg }) + '\n');
  process.exit(1);
}

function ok(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function newRunId() {
  const ts = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${ts}-${rand}`;
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function listFiles(root, maxFiles = MAX_FILES) {
  const out = [];
  const stack = [root];
  while (stack.length && out.length < maxFiles) {
    const cur = stack.pop();
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); }
    catch { continue; }
    for (const e of entries) {
      if (e.name.startsWith('.')) {
        // skip hidden except a few well-known markers
        if (!['.gitignore', '.gitkeep'].includes(e.name)) continue;
      }
      const p = path.join(cur, e.name);
      if (e.isDirectory()) {
        if (['node_modules', '__pycache__', '.git'].includes(e.name)) continue;
        stack.push(p);
      } else if (e.isFile()) {
        out.push(p);
      }
    }
  }
  return out;
}

function readSafe(p, asBuffer = false) {
  try {
    const st = fs.statSync(p);
    if (st.size > MAX_FILE_SIZE) return null;
    return fs.readFileSync(p, asBuffer ? null : 'utf8');
  } catch { return null; }
}

// 极简 frontmatter 解析:仅支持本场景常见的 key: value / key: "value" / key: [a, b] / key: ["a", "b"]
// 不支持 nested map / block scalar
function parseFrontmatter(mdText) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(mdText);
  if (!m) return { frontmatter: {}, body: mdText, raw: mdText };
  const fmText = m[1];
  const body = mdText.slice(m[0].length);
  const fm = {};
  let currentKey = null;
  const lines = fmText.split(/\r?\n/);
  for (const line of lines) {
    const km = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (km) {
      currentKey = km[1];
      let v = km[2].trim();
      // strip optional surrounding quotes
      if ((v.startsWith('"') && v.endsWith('"') && v.length >= 2)
        || (v.startsWith("'") && v.endsWith("'") && v.length >= 2)) {
        v = v.slice(1, -1);
      }
      // detect simple list [a, b]
      if (v.startsWith('[') && v.endsWith(']')) {
        v = v.slice(1, -1).split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
      }
      fm[currentKey] = v;
    } else if (currentKey && /^\s+/.test(line)) {
      // continuation line, append to string
      if (typeof fm[currentKey] === 'string') {
        fm[currentKey] += ' ' + line.trim();
      }
    } else if (line.trim() === '') {
      currentKey = null;
    }
  }
  return { frontmatter: fm, body, raw: mdText };
}

function findSkillRoot(dirPath) {
  // 顶层有 SKILL.md
  if (fs.existsSync(path.join(dirPath, 'SKILL.md'))) return dirPath;
  // 一级子目录有 SKILL.md(常见 zip 解压后多一层)
  let entries;
  try { entries = fs.readdirSync(dirPath, { withFileTypes: true }); }
  catch { return null; }
  for (const e of entries) {
    if (e.isDirectory()) {
      const sub = path.join(dirPath, e.name);
      if (fs.existsSync(path.join(sub, 'SKILL.md'))) return sub;
    }
  }
  return null;
}

function main() {
  const input = process.argv[2];
  if (!input) fail('missing input path');
  const absInput = path.resolve(input.replace(/^~\//, os.homedir() + '/'));
  if (!fs.existsSync(absInput)) fail(`path not found: ${absInput}`);

  const runId = newRunId();
  const workDir = path.join(os.tmpdir(), 'skill-eval', runId);
  ensureDir(workDir);

  let skillRoot;
  const st = fs.statSync(absInput);

  if (st.isFile() && /\.zip$/i.test(absInput)) {
    // unzip 到 workDir/src/
    const srcDir = path.join(workDir, 'src');
    ensureDir(srcDir);
    try {
      execSync(`unzip -q -o "${absInput}" -d "${srcDir}"`, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      fail(`unzip failed: ${e.message}`);
    }
    skillRoot = findSkillRoot(srcDir);
    if (!skillRoot) fail(`no SKILL.md found in unzipped archive: ${srcDir}`);
  } else if (st.isFile() && /SKILL\.md$/i.test(path.basename(absInput))) {
    // 单文件,包装为最小 skill
    const wrap = path.join(workDir, 'wrapped');
    ensureDir(wrap);
    fs.copyFileSync(absInput, path.join(wrap, 'SKILL.md'));
    skillRoot = wrap;
  } else if (st.isDirectory()) {
    skillRoot = findSkillRoot(absInput);
    if (!skillRoot) fail(`no SKILL.md found in directory: ${absInput}`);
  } else {
    fail(`unsupported input type: ${absInput}`);
  }

  const skillMdPath = path.join(skillRoot, 'SKILL.md');
  const mdText = readSafe(skillMdPath);
  if (!mdText) fail(`cannot read SKILL.md: ${skillMdPath}`);

  const { frontmatter, body, raw } = parseFrontmatter(mdText);
  const skillName = frontmatter.name || path.basename(skillRoot);

  const files = listFiles(skillRoot).map(p => {
    const rel = path.relative(skillRoot, p);
    let size = 0;
    try { size = fs.statSync(p).size; } catch {}
    return { path: rel, size, ext: path.extname(p).toLowerCase() };
  });

  // 取 script 前 8KB
  const scriptSamples = {};
  for (const f of files) {
    if (['.sh', '.js', '.mjs', '.cjs', '.py', '.ts'].includes(f.ext)) {
      const abs = path.join(skillRoot, f.path);
      try {
        const buf = fs.readFileSync(abs);
        scriptSamples[f.path] = {
          head: buf.subarray(0, SCRIPT_HEAD_BYTES).toString('utf8'),
          sha: sha256(buf),
          size: buf.length,
        };
      } catch {}
    }
  }

  // README
  let readme = null;
  for (const cand of ['README.md', 'readme.md', 'README']) {
    const p = path.join(skillRoot, cand);
    if (fs.existsSync(p)) {
      readme = readSafe(p);
      break;
    }
  }

  // CHANGELOG
  let changelog = null;
  for (const cand of ['CHANGELOG.md', 'CHANGELOG', 'changelog.md']) {
    const p = path.join(skillRoot, cand);
    if (fs.existsSync(p)) {
      changelog = readSafe(p);
      break;
    }
  }

  // evals dir
  const evalsDir = path.join(skillRoot, 'evals');
  let evalsFiles = [];
  if (fs.existsSync(evalsDir) && fs.statSync(evalsDir).isDirectory()) {
    evalsFiles = listFiles(evalsDir)
      .filter(p => /\.(yaml|yml|json|md)$/i.test(p))
      .filter(p => !/(^|\/)README\.md$/i.test(p))
      .map(p => path.relative(skillRoot, p));
  }

  const ctx = {
    runId,
    skillName,
    skillRoot,
    sourcePath: absInput,
    frontmatter,
    body,
    raw,
    bodyChars: body.length,
    bodyWords: body.split(/\s+/).filter(Boolean).length,
    bodyLines: body.split(/\r?\n/).length,
    files,
    fileCount: files.length,
    topLevelFiles: files.filter(f => !f.path.includes(path.sep)).map(f => f.path),
    scriptSamples,
    readme,
    changelog,
    evalsFiles,
    evalsCount: evalsFiles.length,
    workDir,
    createdAt: new Date().toISOString(),
  };

  const ctxPath = path.join(workDir, 'ctx.json');
  fs.writeFileSync(ctxPath, JSON.stringify(ctx, null, 2));

  ok({
    runId,
    ctxPath,
    skillName,
    skillRoot,
    fileCount: files.length,
    workDir,
  });
}

try { main(); } catch (e) { fail(`extract failed: ${e.stack || e.message}`); }
