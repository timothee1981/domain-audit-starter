#!/usr/bin/env node
// Zero-dependency GitHub Action runner (Node 20+).
// Reads INPUT_* env vars, calls the free audit APIs, writes outputs + job summary.
import { appendFileSync } from 'node:fs';

const BASE = 'https://domain-audit-free.timotheebusch.workers.dev';
const TIMEOUT_MS = 30_000;

const raw = (process.env.INPUT_DOMAIN || process.argv[2] || '').trim();
const failOnDmarc = String(process.env.INPUT_FAIL_ON_MISSING_DMARC || 'false').trim().toLowerCase() === 'true';
const failOnAi = String(process.env.INPUT_FAIL_ON_AI_BLOCKED || 'false').trim().toLowerCase() === 'true';

// Normalise + validate the domain (inputs are untrusted).
const domain = raw.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].replace(/\.$/, '').toLowerCase();
if (!/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(domain)) {
  console.error(`::error::Invalid domain input: ${JSON.stringify(raw.slice(0, 100))}`);
  process.exit(2);
}

async function getJson(path) {
  const url = `${BASE}${path}?domain=${encodeURIComponent(domain)}`;
  const res = await fetch(url, {
    headers: { 'user-agent': 'domain-audit-github-action', accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  return res.json();
}

const [auditR, aiR] = await Promise.allSettled([getJson('/api/audit'), getJson('/api/ai-crawler-access')]);
if (auditR.status === 'rejected' && aiR.status === 'rejected') {
  console.error(`::error::Audit failed: ${auditR.reason?.message}; ${aiR.reason?.message}`);
  process.exit(2);
}
const audit = auditR.status === 'fulfilled' ? auditR.value : null;
const ai = aiR.status === 'fulfilled' ? aiR.value : null;
for (const r of [auditR, aiR]) if (r.status === 'rejected') console.warn(`::warning::${r.reason?.message}`);

// --- Derive statuses ---
const policy = String(audit?.email?.dmarcPolicy ?? 'missing').toLowerCase();
const dmarcStatus = ['reject', 'quarantine', 'none'].includes(policy) ? policy : 'missing';

const bots = Array.isArray(ai?.bots) ? ai.bots : [];
const isBlocked = (b) => b.robots === 'blocked' || b.robots === 'disallowed' || b.edgeBlocked === true;
const blockedBots = bots.filter(isBlocked);
let aiStatus = 'allowed';
if (bots.length && blockedBots.length === bots.length) aiStatus = 'blocked';
else if (blockedBots.length) aiStatus = 'partial';

const scores = [audit?.email?.score, audit?.geo?.score, ai?.score].filter((n) => Number.isFinite(n));
const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

// --- Findings & fixes ---
const findings = [];
if (dmarcStatus === 'missing') findings.push('DMARC record is missing.');
else if (dmarcStatus === 'none') findings.push('DMARC policy is `p=none` (monitoring only, no enforcement).');
if (audit?.email && !/^present/i.test(String(audit.email.spf))) findings.push('SPF record is missing or invalid.');
if (audit?.email?.mxCount === 0) findings.push('No MX records found.');
if (blockedBots.length) findings.push(`AI crawlers blocked: ${blockedBots.map((b) => b.bot).join(', ')}.`);
if (ai?.llmsTxt && ai.llmsTxt.valid === false) findings.push('`/llms.txt` is missing or invalid.');
findings.push(...(ai?.issues || []).map(String));

const fixes = [...new Set([...(audit?.email?.fixes || []), ...(audit?.geo?.fixes || []), ...(ai?.recommendations || [])].map(String))].slice(0, 5);

// --- Markdown report ---
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const icon = (n) => (n >= 90 ? '✅' : n >= 60 ? '⚠️' : '❌');
const row = (name, val, s) => `| ${name} | ${esc(val)} | ${Number.isFinite(s) ? `${icon(s)} ${s}/100` : 'n/a'} |`;
const scorecard = `${BASE}/email-security-scorecard?domain=${encodeURIComponent(domain)}`;

const md = [
  `## Domain Email & AI Search Audit — \`${domain}\``,
  '',
  `**Overall score: ${icon(score)} ${score}/100**`,
  '',
  '| Check | Result | Score |',
  '|---|---|---|',
  row('Email auth (SPF/DKIM/DMARC/MX)', `DMARC: ${dmarcStatus}; SPF: ${audit?.email?.spf ?? 'n/a'}; MX: ${audit?.email?.mxCount ?? 'n/a'}`, audit?.email?.score),
  row('AI search readiness (GEO)', `llms.txt: ${audit?.geo?.llmsTxt ?? 'n/a'}`, audit?.geo?.score),
  row('AI crawler access', `${aiStatus} (${blockedBots.length}/${bots.length} blocked)`, ai?.score),
  '',
  '### Findings',
  ...(findings.length ? findings.map((f) => `- ${f}`) : ['- No issues found.']),
  '',
  '### Top fixes',
  ...(fixes.length ? fixes.map((f, i) => `${i + 1}. ${f.replace(/</g, '&lt;')}`) : ['- Nothing to fix.']),
  '',
  '### Next steps',
  `- [Full web scorecard](${scorecard})`,
  `- [Pro toolkit](${BASE}/pro?src=gh-action)`,
  `- [Complete Fix Bundle (€19)](${BASE}/go/bundle?src=gh-action)`,
  '',
].join('\n');

// --- Outputs ---
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `score=${score}\ndmarc-status=${dmarcStatus}\nai-status=${aiStatus}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');

console.log(`Audit for ${domain}: score=${score}/100 dmarc=${dmarcStatus} ai=${aiStatus}`);
for (const f of findings.slice(0, 5)) console.log(`  - ${f}`);
console.log(`Full report: ${scorecard}`);

// --- Gating ---
let fail = false;
if (failOnDmarc && (dmarcStatus === 'missing' || dmarcStatus === 'none')) {
  console.error(`::error::DMARC is ${dmarcStatus} for ${domain} (fail-on-missing-dmarc=true).`);
  fail = true;
}
if (failOnAi && aiStatus === 'blocked') {
  console.error(`::error::AI search crawlers are blocked for ${domain} (fail-on-ai-blocked=true).`);
  fail = true;
}
process.exit(fail ? 1 : 0);
