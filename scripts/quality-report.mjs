#!/usr/bin/env node
/**
 * Quality gate: runs tests + coverage + type-check and writes an HTML dashboard.
 *
 *   node scripts/quality-report.mjs            client unit + server tests + tsc
 *   node scripts/quality-report.mjs --e2e      also run Playwright end-to-end tests
 *   node scripts/quality-report.mjs --check    don't run anything; exit 1 unless the last
 *                                              report is green AND matches the current code
 *                                              (used by the git pre-commit hook)
 *
 * Output (gitignored): quality-report/report.html and quality-report/results.json
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'quality-report');
const RESULTS = join(OUT_DIR, 'results.json');
const HTML = join(OUT_DIR, 'report.html');
const COVERAGE_TARGET = 90; // client line coverage
const SERVER_COVERAGE_TARGET = 80; // server line coverage
const args = new Set(process.argv.slice(2));

const run = (cmd, cwd = ROOT, input) =>
  spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 1024 * 1024 * 512, input });

/**
 * Fingerprint of the code state: HEAD + the working-tree content of every file that differs from HEAD
 * (modified, staged, deleted or untracked). Independent of what is staged, so it is the same before and
 * after `git add`. The report dir and other ignored files are excluded.
 */
function fingerprint() {
  const h = createHash('sha1');
  h.update(run('git rev-parse HEAD').stdout || 'no-head');
  const lines = (cmd) => (run(cmd).stdout || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const files = [...new Set([...lines('git diff HEAD --name-only'), ...lines('git ls-files --others --exclude-standard')])].sort();
  for (const f of files) {
    h.update(`\0${f}\0`);
    try { h.update(readFileSync(join(ROOT, f))); } catch { h.update('<missing>'); }
  }
  return h.digest('hex');
}

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

// ---------------------------------------------------------------- --check mode
if (args.has('--check')) {
  const last = readJson(RESULTS);
  if (!last) {
    console.error('Quality gate: no report found. Run /quality-gate (or: node scripts/quality-report.mjs) first.');
    process.exit(1);
  }
  if (last.status !== 'pass') {
    console.error('Quality gate: the latest report is RED. Fix the failures, then re-run the gate.');
    process.exit(1);
  }
  if (last.fingerprint !== fingerprint()) {
    console.error('Quality gate: the latest report is STALE (code changed since it ran). Re-run the gate.');
    process.exit(1);
  }
  console.log('Quality gate: latest report is green and up to date.');
  process.exit(0);
}

mkdirSync(OUT_DIR, { recursive: true });
const previous = readJson(RESULTS);

// ---------------------------------------------------------------- helpers
function parseTestJson(file) {
  const j = readJson(file);
  if (!j) return null;
  const failures = [];
  for (const suite of j.testResults || []) {
    const rel = (suite.name || '').replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '');
    const failed = (suite.assertionResults || []).filter((a) => a.status === 'failed');
    for (const a of failed) {
      failures.push({ file: rel, name: a.fullName || a.title, message: (a.failureMessages || []).join('\n').slice(0, 1500) });
    }
    if (!failed.length && suite.status === 'failed') {
      failures.push({ file: rel, name: '(suite failed to run)', message: String(suite.message || '').slice(0, 1500) });
    }
  }
  return {
    suites: (j.testResults || []).length,
    total: j.numTotalTests ?? 0,
    passed: j.numPassedTests ?? 0,
    failed: j.numFailedTests ?? 0,
    skipped: (j.numPendingTests ?? 0) + (j.numTodoTests ?? 0),
    failures,
  };
}

function parseCoverage(file, stripPrefixes) {
  const c = readJson(file);
  if (!c) return null;
  const groups = {};
  for (const [path, v] of Object.entries(c)) {
    if (path === 'total') continue;
    let rel = path.replace(/\\/g, '/');
    for (const pre of stripPrefixes) { const i = rel.indexOf(pre); if (i >= 0) { rel = rel.slice(i + pre.length); break; } }
    const parts = rel.split('/');
    const key = parts.length > 1 ? parts.slice(0, parts[0] === 'components' ? 2 : 1).join('/') : '(root)';
    const g = (groups[key] ||= { covered: 0, total: 0 });
    g.covered += v.lines.covered;
    g.total += v.lines.total;
  }
  const areas = Object.entries(groups)
    .map(([name, g]) => ({ name, pct: g.total ? +((g.covered / g.total) * 100).toFixed(1) : 100, lines: g.total }))
    .sort((a, b) => a.pct - b.pct);
  const t = c.total;
  return {
    lines: t.lines.pct, statements: t.statements.pct, functions: t.functions.pct, branches: t.branches.pct, areas,
  };
}

const steps = [];
function step(name, fn) {
  const t0 = Date.now();
  console.log(`▶ ${name} ...`);
  let res;
  try { res = fn(); } catch (e) { res = { ok: false, error: String(e) }; }
  const seconds = +((Date.now() - t0) / 1000).toFixed(1);
  steps.push({ name, seconds, ...res });
  console.log(`${res.ok ? '✔' : '✘'} ${name} (${seconds}s)`);
  return res;
}

// ---------------------------------------------------------------- steps
const clientJson = join(OUT_DIR, 'client-tests.json');
const serverJson = join(OUT_DIR, 'server-tests.json');
const e2eJson = join(OUT_DIR, 'e2e-tests.json');

const typecheck = step('TypeScript type-check', () => {
  const r = run('npx tsc -p tsconfig.app.json --noEmit', join(ROOT, 'client'));
  const out = `${r.stdout}\n${r.stderr}`;
  const errors = out.split('\n').filter((l) => /error TS\d+/.test(l));
  return { ok: errors.length === 0, errors: errors.length, details: errors.slice(0, 30) };
});

const client = step('Client unit tests + coverage', () => {
  run(
    `npx vitest run --coverage --coverage.reporter=json-summary --reporter=json --outputFile=${JSON.stringify(clientJson)}`,
    join(ROOT, 'client'),
  );
  const tests = parseTestJson(clientJson);
  const coverage = parseCoverage(join(ROOT, 'client', 'coverage', 'coverage-summary.json'), ['/src/']);
  return { ok: !!tests && tests.failed === 0, tests, coverage };
});

const server = step('Server tests + coverage', () => {
  run(
    `npx jest --coverage --coverageReporters=json-summary --json --outputFile=${JSON.stringify(serverJson)}`,
    join(ROOT, 'server'),
  );
  const tests = parseTestJson(serverJson);
  const coverage = parseCoverage(join(ROOT, 'server', 'coverage', 'coverage-summary.json'), ['/src/']);
  return { ok: !!tests && tests.failed === 0, tests, coverage };
});

let e2e = null;
// Playwright's JSON reporter prints to stdout.
if (args.has('--e2e')) {
  e2e = step('Playwright end-to-end tests', () => {
    const r = run('npx playwright test --reporter=json', ROOT);
    writeFileSync(e2eJson, r.stdout || '');
    const j = readJson(e2eJson);
    if (!j) return { ok: false, error: (r.stderr || 'Playwright produced no JSON output').slice(0, 1500) };
    const st = j.stats || {};
    const failures = [];
    const walk = (suite, file) => {
      for (const s of suite.suites || []) walk(s, s.file || file);
      for (const spec of suite.specs || []) {
        if (!spec.ok) failures.push({ file: spec.file || file, name: spec.title, message: JSON.stringify(spec.tests?.[0]?.results?.[0]?.error?.message || '').slice(0, 1200) });
      }
    };
    (j.suites || []).forEach((s) => walk(s, s.file));
    const tests = { suites: (j.suites || []).length, total: (st.expected ?? 0) + (st.unexpected ?? 0) + (st.flaky ?? 0) + (st.skipped ?? 0), passed: (st.expected ?? 0) + (st.flaky ?? 0), failed: st.unexpected ?? 0, skipped: st.skipped ?? 0, failures };
    return { ok: tests.failed === 0, tests };
  });
}

// ---------------------------------------------------------------- verdict
const clientCov = client.coverage?.lines ?? null;
const serverCov = server.coverage?.lines ?? null;
const clientCovOk = clientCov === null || clientCov >= COVERAGE_TARGET;
const serverCovOk = serverCov === null || serverCov >= SERVER_COVERAGE_TARGET;
const coverageOk = clientCovOk && serverCovOk;
const status = steps.every((s) => s.ok) && coverageOk ? 'pass' : 'fail';
const sum = (k) => [client, server, e2e].reduce((a, s) => a + (s?.tests?.[k] ?? 0), 0);
const results = {
  status,
  generatedAt: new Date().toISOString(),
  fingerprint: fingerprint(),
  coverageTarget: COVERAGE_TARGET,
  serverCoverageTarget: SERVER_COVERAGE_TARGET,
  coverageOk,
  totals: { total: sum('total'), passed: sum('passed'), failed: sum('failed'), skipped: sum('skipped') },
  typeErrors: typecheck.errors ?? 0,
  e2eRan: !!e2e,
  steps,
};
writeFileSync(RESULTS, JSON.stringify(results, null, 2));

// ---------------------------------------------------------------- HTML
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const delta = (now, before, goodUp = true) => {
  if (before === undefined || before === null) return '';
  const d = +(now - before).toFixed(1);
  if (d === 0) return '<span class="d flat">= same as last run</span>';
  const good = goodUp ? d > 0 : d < 0;
  return `<span class="d ${good ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} vs last run</span>`;
};
const covBar = (pct, target = COVERAGE_TARGET) => `<div class="bar"><i style="width:${Math.min(100, pct)}%" class="${pct >= target ? 'ok' : pct >= 75 ? 'mid' : 'bad'}"></i></div>`;

const stepRows = steps.map((s) => `
  <div class="row"><span class="dot ${s.ok ? 'ok' : 'bad'}"></span><b>${esc(s.name)}</b>
  <span class="muted">${s.seconds}s</span><span class="pill ${s.ok ? 'ok' : 'bad'}">${s.ok ? 'PASS' : 'FAIL'}</span></div>`).join('');

const failures = [client, server, e2e].flatMap((s) => s?.tests?.failures ?? []);
const failBlock = failures.length || typecheck.errors
  ? `<section class="card"><h2>Failures</h2>
      ${(typecheck.details || []).map((l) => `<details><summary>TypeScript</summary><pre>${esc(l)}</pre></details>`).join('')}
      ${failures.map((f) => `<details><summary><b>${esc(f.name)}</b> <span class="muted">${esc(f.file)}</span></summary><pre>${esc(f.message)}</pre></details>`).join('')}
    </section>`
  : '';
const errBlock = steps.filter((s) => s.error).map((s) => `<pre>${esc(s.name)}: ${esc(s.error)}</pre>`).join('');

const covCard = (title, cov, prevLines, target) => !cov ? '' : `
  <section class="card"><h2>${title} coverage</h2>
    <div class="big">${cov.lines}%</div> ${delta(cov.lines, prevLines)}
    <div class="muted small">statements ${cov.statements}% · functions ${cov.functions}% · branches ${cov.branches}% · target ${target}%</div>
    ${covBar(cov.lines, target)}
    <table>${cov.areas.slice(0, 14).map((a) => `<tr><td>${esc(a.name)}</td><td class="r">${a.pct}%</td><td>${covBar(a.pct, target)}</td></tr>`).join('')}</table>
  </section>`;

const prevSteps = Object.fromEntries((previous?.steps || []).map((s) => [s.name, s]));
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quality gate — ${status.toUpperCase()}</title><style>
:root{--bg:#edf6f0;--card:rgba(255,255,255,.78);--tx:#071a0f;--mu:#64748b;--ok:#10b981;--bad:#ef4444;--mid:#f59e0b;--br:#52a87a}
@media(prefers-color-scheme:dark){:root{--bg:#07140d;--card:rgba(255,255,255,.06);--tx:#e7f5ec;--mu:#8aa597}}
*{box-sizing:border-box}body{margin:0;padding:24px;font:14px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:radial-gradient(900px 500px at 10% -10%,rgba(82,168,122,.35),transparent),var(--bg);color:var(--tx)}
.wrap{max-width:980px;margin:auto;display:grid;gap:16px}
.hero{border-radius:24px;padding:28px;color:#fff;background:linear-gradient(135deg,${status === 'pass' ? '#2d7a52,#52a87a' : '#b91c1c,#ef4444'});box-shadow:0 16px 48px rgba(0,0,0,.18)}
.hero h1{margin:0;font-size:34px;letter-spacing:-.03em}.hero p{margin:6px 0 0;opacity:.85}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:16px}
.card{background:var(--card);backdrop-filter:blur(20px);border:1px solid rgba(82,168,122,.18);border-radius:20px;padding:18px;box-shadow:0 8px 28px rgba(15,23,42,.07)}
.card h2{margin:0 0 10px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--mu)}
.big{font-size:36px;font-weight:800;letter-spacing:-.03em;display:inline-block}.muted{color:var(--mu)}.small{font-size:12px;margin:6px 0}
.d{font-size:12px;margin-left:8px}.d.up{color:var(--ok)}.d.down{color:var(--bad)}.d.flat{color:var(--mu)}
.bar{height:8px;border-radius:9px;background:rgba(100,116,139,.18);overflow:hidden;min-width:80px}.bar i{display:block;height:100%;border-radius:9px}
.bar i.ok{background:var(--ok)}.bar i.mid{background:var(--mid)}.bar i.bad{background:var(--bad)}
table{width:100%;border-collapse:collapse;margin-top:10px}td{padding:5px 6px;font-size:13px}td.r{text-align:right;width:56px}
.row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(100,116,139,.15)}.row .muted{margin-left:auto}
.dot{width:10px;height:10px;border-radius:50%}.dot.ok{background:var(--ok)}.dot.bad{background:var(--bad)}
.pill{padding:2px 10px;border-radius:99px;font-size:11px;font-weight:700;color:#fff}.pill.ok{background:var(--ok)}.pill.bad{background:var(--bad)}
pre{white-space:pre-wrap;background:rgba(0,0,0,.08);padding:10px;border-radius:10px;font-size:12px;overflow:auto}details{margin:6px 0}summary{cursor:pointer}
.g{color:var(--ok)}.r2{color:var(--bad)}
</style></head><body><div class="wrap">
<div class="hero"><h1>${status === 'pass' ? '✔ Ready to commit' : '✘ Not ready to commit'}</h1>
<p>${results.totals.passed} passed · ${results.totals.failed} failed · ${results.totals.skipped} skipped · ${results.typeErrors} type errors${clientCovOk ? '' : ` · client coverage below ${COVERAGE_TARGET}%`}${serverCovOk ? '' : ` · server coverage below ${SERVER_COVERAGE_TARGET}%`} — ${esc(new Date(results.generatedAt).toLocaleString())}</p></div>
<div class="grid">
 <section class="card"><h2>Tests passed</h2><div class="big g">${results.totals.passed}</div>${delta(results.totals.passed, previous?.totals?.passed)}<div class="muted small">of ${results.totals.total}</div></section>
 <section class="card"><h2>Tests failed</h2><div class="big ${results.totals.failed ? 'r2' : 'g'}">${results.totals.failed}</div>${delta(results.totals.failed, previous?.totals?.failed, false)}</section>
 <section class="card"><h2>Type errors</h2><div class="big ${results.typeErrors ? 'r2' : 'g'}">${results.typeErrors}</div>${delta(results.typeErrors, previous?.typeErrors, false)}</section>
 <section class="card"><h2>End-to-end</h2><div class="big">${e2e ? `${e2e.tests?.passed ?? 0}/${e2e.tests?.total ?? 0}` : '—'}</div><div class="muted small">${e2e ? 'Playwright' : 'not run (add --e2e)'}</div></section>
</div>
<section class="card"><h2>Steps</h2>${stepRows}${errBlock}</section>
${failBlock}
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(380px,1fr))">
${covCard('Client', client.coverage, prevSteps['Client unit tests + coverage']?.coverage?.lines, COVERAGE_TARGET)}
${covCard('Server', server.coverage, prevSteps['Server tests + coverage']?.coverage?.lines, SERVER_COVERAGE_TARGET)}
</div></div></body></html>`;
writeFileSync(HTML, html);

console.log(`\nQuality gate: ${status.toUpperCase()}  (${results.totals.passed} passed, ${results.totals.failed} failed, ${results.typeErrors} type errors)`);
console.log(`Report: ${HTML}`);
process.exit(status === 'pass' ? 0 : 1);
