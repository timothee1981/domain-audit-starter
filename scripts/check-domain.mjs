#!/usr/bin/env node
// Zero-dependency single-domain audit: SPF, DMARC, MX, AI-bot robots.txt rules, llms.txt.
// Usage: node scripts/check-domain.mjs stripe.com
const AI_BOTS = ['GPTBot', 'ClaudeBot', 'PerplexityBot'];
const TIMEOUT_MS = 10_000;

const raw = process.argv[2];
if (!raw) {
  console.error('Usage: node scripts/check-domain.mjs <domain>');
  process.exit(1);
}
const domain = raw.replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').replace(/^www\./i, '').toLowerCase();
if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
  console.error(`Invalid domain: ${raw}`);
  process.exit(1);
}

const get = (url, headers = {}) =>
  fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });

async function dns(name, type) {
  const res = await get(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    { accept: 'application/dns-json' },
  );
  if (!res.ok) throw new Error(`DoH ${type} ${name}: HTTP ${res.status}`);
  const json = await res.json();
  return (json.Answer || []).filter((a) => a.type === (type === 'TXT' ? 16 : 15)).map((a) => a.data);
}
// TXT data comes back quoted, possibly split into several quoted chunks.
const txt = (d) => d.replace(/"\s*"/g, '').replace(/^"|"$/g, '');

// Count DNS-lookup mechanisms in SPF (RFC 7208 limit: 10). Top level only; includes are not expanded.
function spfLookups(record) {
  return record.split(/\s+/).filter((t) => /^[+\-~?]?(include:|a(:|\/|$)|mx(:|\/|$)|ptr|exists:)/i.test(t) || /^redirect=/i.test(t)).length;
}

async function checkEmail() {
  const out = { spf: null, dmarc: null, mx: [] };
  const [txts, dmarcTxts, mx] = await Promise.all([
    dns(domain, 'TXT'), dns(`_dmarc.${domain}`, 'TXT'), dns(domain, 'MX'),
  ]);
  const spf = txts.map(txt).filter((t) => /^v=spf1(\s|$)/i.test(t));
  if (spf.length) {
    const record = spf[0];
    out.spf = {
      found: true,
      record,
      multipleRecords: spf.length > 1,
      policy: (record.match(/\s([+\-~?]?all)\s*$/i) || [])[1] || null,
      topLevelLookups: spfLookups(record),
      note: 'Counts top-level lookup mechanisms only; nested includes can push you past the limit of 10.',
    };
  } else out.spf = { found: false };

  const dmarc = dmarcTxts.map(txt).find((t) => /^v=DMARC1/i.test(t));
  if (dmarc) {
    const tag = (k) => (dmarc.match(new RegExp(`(?:^|;)\\s*${k}\\s*=\\s*([^;\\s]+)`, 'i')) || [])[1] || null;
    out.dmarc = { found: true, record: dmarc, policy: tag('p'), pct: tag('pct'), rua: tag('rua') };
  } else out.dmarc = { found: false };

  out.mx = mx
    .map((m) => { const [pri, host] = m.split(/\s+/); return { priority: +pri, host: host.replace(/\.$/, '').toLowerCase() }; })
    .sort((a, b) => a.priority - b.priority);
  const hosts = out.mx.map((m) => m.host).join(' ');
  out.mxProvider =
    /google(mail)?\.com|googlemail/.test(hosts) ? 'Google Workspace'
    : /outlook\.com|protection\.outlook|microsoft/.test(hosts) ? 'Microsoft 365'
    : /zoho/.test(hosts) ? 'Zoho'
    : /proofpoint|pphosted/.test(hosts) ? 'Proofpoint'
    : /mimecast/.test(hosts) ? 'Mimecast'
    : /protonmail|proton\.ch/.test(hosts) ? 'Proton'
    : /yahoodns|yahoo/.test(hosts) ? 'Yahoo'
    : out.mx.length ? 'Other' : 'None';
  return out;
}

// Minimal robots.txt evaluation: a bot-specific group wins over "*"; "Disallow: /" blocks the whole site.
function botStatus(robots, bot) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').match(/^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(m[2].toLowerCase());
      lastWasAgent = true;
    } else if (cur && (key === 'allow' || key === 'disallow')) {
      cur.rules.push([key, m[2]]);
      lastWasAgent = false;
    }
  }
  const find = (name) => groups.filter((g) => g.agents.includes(name));
  let matched = find(bot.toLowerCase()), via = bot;
  if (!matched.length) { matched = find('*'); via = '*'; }
  if (!matched.length) return { status: 'allowed', via: 'no matching rule' };
  const rules = matched.flatMap((g) => g.rules);
  const blocksAll = rules.some(([k, v]) => k === 'disallow' && v === '/');
  const allowsRoot = rules.some(([k, v]) => k === 'allow' && (v === '/' || v === ''));
  if (blocksAll && !allowsRoot) return { status: 'blocked', via };
  const partial = rules.some(([k, v]) => k === 'disallow' && v && v !== '/');
  return { status: partial ? 'partially-restricted' : 'allowed', via };
}

async function checkRobots() {
  try {
    const res = await get(`https://${domain}/robots.txt`);
    const body = await res.text();
    if (!res.ok || /^\s*<(!doctype|html)/i.test(body)) return { found: false, httpStatus: res.status };
    return { found: true, httpStatus: res.status, bots: Object.fromEntries(AI_BOTS.map((b) => [b, botStatus(body, b)])) };
  } catch (e) { return { found: false, error: e.message }; }
}

// Many sites answer 200 with an HTML "not found" page for unknown paths (soft 404).
async function checkLlmsTxt() {
  try {
    const res = await get(`https://${domain}/llms.txt`);
    const body = await res.text();
    const type = res.headers.get('content-type') || '';
    const looksHtml = /text\/html/i.test(type) || /^\s*<(!doctype|html|head|body)/i.test(body);
    const valid = res.status === 200 && !looksHtml && body.trim().length > 0;
    return {
      found: valid, httpStatus: res.status, contentType: type || null,
      ...(res.status === 200 && looksHtml ? { soft404: true } : {}),
      ...(valid ? { bytes: body.length, startsWithH1: /^\s*#\s+\S/.test(body) } : {}),
    };
  } catch (e) { return { found: false, error: e.message }; }
}

const settle = async (fn) => { try { return await fn(); } catch (e) { return { error: e.message }; } };
const [email, robots, llmsTxt] = await Promise.all([settle(checkEmail), checkRobots(), checkLlmsTxt()]);

console.log(JSON.stringify({ domain, checkedAt: new Date().toISOString(), email, aiSearch: { robotsTxt: robots, llmsTxt } }, null, 2));
