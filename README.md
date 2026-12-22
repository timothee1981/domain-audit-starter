# Domain Audit Starter — Email Deliverability, AI Search (GEO), Tech Stack & ATS Jobs

Developer-focused recipes for four common domain-intelligence checks, plus a **zero-dependency Node.js checker** and a **starter n8n workflow** you can run today.

| Check | What it tells you |
|---|---|
| [Cold-email deliverability](#a-cold-email-deliverability-audit) | SPF, DKIM, DMARC, MX, Google/Yahoo bulk-sender compliance |
| [AI search readiness (GEO)](#b-ai-search-readiness--geo-audit) | `llms.txt` (with soft-404 detection), GPTBot / ClaudeBot / PerplexityBot rules, JSON-LD |
| [Tech stack & lead signals](#c-website-tech-stack--lead-signal-detection) | 82 detectable technologies |
| [ATS job boards](#d-multi-ats-job-board-scraping) | Greenhouse, Lever, Ashby, SmartRecruiters |


## Live Free Tools & Open CORS JSON APIs

Our complete 6-pillar email security + AI-search GEO suite:

- **Unified 6-Pillar Scorecard (with PDF export):** https://domain-audit-free.timotheebusch.workers.dev/email-security-scorecard
- **Bulk CSV Domain Auditor:** https://domain-audit-free.timotheebusch.workers.dev/bulk-audit
- **Recursive SPF 10-Lookup Counter:** https://domain-audit-free.timotheebusch.workers.dev/spf-lookup-counter (`/api/spf-tree?domain=stripe.com`)
- **DKIM 26-Selector Checker:** https://domain-audit-free.timotheebusch.workers.dev/dkim-checker (`/api/dkim?domain=stripe.com`)
- **Client-Side DMARC XML Viewer:** https://domain-audit-free.timotheebusch.workers.dev/dmarc-xml-viewer
- **BIMI + SVG Tiny-PS Checker:** https://domain-audit-free.timotheebusch.workers.dev/bimi-checker (`/api/bimi?domain=cnn.com`)
- **MTA-STS & TLS-RPT Checker:** https://domain-audit-free.timotheebusch.workers.dev/mta-sts-checker (`/api/mta-sts?domain=gmail.com`)
- **Embeddable SVG Score Badges:** https://domain-audit-free.timotheebusch.workers.dev/badge/stripe.com.svg

## Live free tools (no signup)

- **[Bulk CSV Auditor](https://domain-audit-free.timotheebusch.workers.dev/bulk-audit)** — paste or upload a CSV of domains, get SPF/DMARC/MX + AI-search checks with CSV export.
- **[Interactive SPF Record Merger](https://domain-audit-free.timotheebusch.workers.dev/fix-multiple-spf-records)** — merge duplicate SPF records into one valid record.
- **[Missing DMARC Guide & Generator](https://domain-audit-free.timotheebusch.workers.dev/fix-missing-dmarc)** — generate a safe starter DMARC record.
- **[Real /llms.txt Examples](https://domain-audit-free.timotheebusch.workers.dev/llms-txt-examples)** — working llms.txt files from real sites.

## Quickstart

Requires Node.js 18+. No `npm install` needed.

```bash
git clone https://github.com/<your-user>/domain-audit-starter.git
cd domain-audit-starter
node scripts/check-domain.mjs stripe.com     # or: npm run audit -- stripe.com
```

The script prints a JSON summary: SPF (record, policy, top-level lookup count), DMARC (policy, pct, rua), MX provider, per-bot robots.txt status for `GPTBot`, `ClaudeBot` and `PerplexityBot`, and whether `llms.txt` is real (HTTP 200 **and** not an HTML soft-404).

**n8n:** import `n8n/starter-deliverability-check.json` (Workflows → Import from File). It runs Manual Trigger → Set Domain → HTTP Request (RapidAPI `/v1/email-deliverability`) → IF `score < 70`. Put your RapidAPI key in the HTTP node (`YOUR_RAPIDAPI_KEY`; a Header Auth credential is better). It is inactive by default.

## A) Cold-email deliverability audit

What to check, and why it matters:

- **SPF**: one `v=spf1` TXT record, and at most **10 DNS lookups** (`include`, `a`, `mx`, `ptr`, `exists`, `redirect`; RFC 7208). Exceeding it yields a `permerror`.
- **DKIM**: a TXT record at `<selector>._domainkey.<domain>`. Selectors are arbitrary (`google`, `selector1`, `s1`, …), so you must know or guess them.
- **DMARC**: TXT at `_dmarc.<domain>`; `p=none` is monitoring only, `quarantine`/`reject` enforce.
- **MX**: tells you the mailbox provider.
- **Google/Yahoo bulk-sender rules** (5,000+ messages/day to their users): SPF *and* DKIM, a DMARC record (at least `p=none`), aligned From domain, and low spam-complaint rates.

DNS by hand with Cloudflare DNS-over-HTTPS:

```bash
curl -s -H "accept: application/dns-json" \
  "https://cloudflare-dns.com/dns-query?name=_dmarc.stripe.com&type=TXT"
curl -s -H "accept: application/dns-json" \
  "https://cloudflare-dns.com/dns-query?name=stripe.com&type=MX"
```

Node.js (18+):

```js
const doh = async (name, type) => {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${name}&type=${type}`,
    { headers: { accept: "application/dns-json" } });
  return (await r.json()).Answer?.map(a => a.data) ?? [];
};
const spf = (await doh("stripe.com", "TXT")).find(t => t.includes("v=spf1"));
const lookups = (spf.match(/\b(include:|a\b|mx\b|ptr\b|exists:|redirect=)/g) || []).length;
console.log({ spf, lookups, dmarc: await doh("_dmarc.stripe.com", "TXT") });
```

Via the REST API (RapidAPI; key from the Endpoints tab):

```bash
curl -s "https://domain-lead-intelligence-api.p.rapidapi.com/v1/email-deliverability?domain=stripe.com" \
  -H "x-rapidapi-key: $RAPIDAPI_KEY" \
  -H "x-rapidapi-host: domain-lead-intelligence-api.p.rapidapi.com"
```

## B) AI search readiness / GEO audit

- **`robots.txt`**: are `GPTBot` (OpenAI), `ClaudeBot` (Anthropic) and `PerplexityBot` allowed? A bot-specific group overrides `User-agent: *`.
- **`llms.txt`**: many servers answer `200 OK` with an HTML "not found" page for unknown paths. A real file is `200`, non-HTML, non-empty, and usually starts with `# Title`.
- **JSON-LD**: look for `<script type="application/ld+json">` blocks (Organization, Product, FAQ, …).

```bash
curl -s https://stripe.com/robots.txt | grep -iA3 -E "GPTBot|ClaudeBot|PerplexityBot"

# status + content type; text/html on /llms.txt means soft-404
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://stripe.com/llms.txt
```

```js
const domain = "stripe.com";
const res = await fetch(`https://${domain}/llms.txt`);
const body = await res.text();
const real = res.status === 200 &&
  !/text\/html/i.test(res.headers.get("content-type") ?? "") &&
  !/^\s*<(!doctype|html)/i.test(body);
console.log({ llmsTxt: real });

const html = await (await fetch(`https://${domain}/`)).text();
const jsonLd = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(Boolean);
console.log("JSON-LD blocks:", jsonLd.length);
```

REST API:

```bash
curl -s "https://domain-lead-intelligence-api.p.rapidapi.com/v1/ai-search-readiness?domain=stripe.com" \
  -H "x-rapidapi-key: $RAPIDAPI_KEY" \
  -H "x-rapidapi-host: domain-lead-intelligence-api.p.rapidapi.com"
```

## C) Website tech stack & lead signal detection

Fingerprinting (headers, cookies, script URLs, HTML markers) across 82 technologies (CMS, e-commerce, analytics, ads, chat, hosting/CDN) is a lot of maintenance to self-build, so this one uses the API:

```bash
curl -s "https://domain-lead-intelligence-api.p.rapidapi.com/v1/tech-stack?domain=shopify.com" \
  -H "x-rapidapi-key: $RAPIDAPI_KEY" \
  -H "x-rapidapi-host: domain-lead-intelligence-api.p.rapidapi.com"
```

```js
const HOST = "domain-lead-intelligence-api.p.rapidapi.com";
const res = await fetch(`https://${HOST}/v1/tech-stack?domain=shopify.com`, {
  headers: { "x-rapidapi-key": process.env.RAPIDAPI_KEY, "x-rapidapi-host": HOST },
});
console.log(await res.json());
```

## D) Multi-ATS job board scraping

One endpoint, one normalized shape, with the board given as `provider:company`:

```bash
curl -s "https://domain-lead-intelligence-api.p.rapidapi.com/v1/ats-jobs?company=greenhouse:stripe" \
  -H "x-rapidapi-key: $RAPIDAPI_KEY" \
  -H "x-rapidapi-host: domain-lead-intelligence-api.p.rapidapi.com"
```

```js
const HOST = "domain-lead-intelligence-api.p.rapidapi.com";
for (const company of ["greenhouse:stripe", "ashby:linear"]) {
  const res = await fetch(`https://${HOST}/v1/ats-jobs?company=${encodeURIComponent(company)}`, {
    headers: { "x-rapidapi-key": process.env.RAPIDAPI_KEY, "x-rapidapi-host": HOST },
  });
  console.log(company, await res.json());
}
```

Providers: `greenhouse`, `lever`, `ashby`, `smartrecruiters`. Check the API page for the exact response schema.

## Tools & Bulk Automation

This repo is the free, single-domain starting point. When you need volume, scheduling, or less glue code, these are the options (some paid, as marked):

- **Free Web Checker (no signup):** <https://domain-audit-free.timotheebusch.workers.dev/>
- **Metered REST API on RapidAPI** (Free plan: 50 requests/month; paid Pro and Ultra plans, see the page for current pricing): <https://rapidapi.com/timotheebusch/api/domain-lead-intelligence-api>
- **Apify Actors** (bulk, pay-per-item):
  - [Email Deliverability Auditor](https://apify.com/buoyant_hymn/email-deliverability-auditor)
  - [AI Search Readiness (GEO) Auditor](https://apify.com/buoyant_hymn/ai-search-readiness-auditor)
  - [Multi-ATS Jobs Aggregator](https://apify.com/buoyant_hymn/ats-jobs-aggregator)
  - [Tech Stack & Lead Detector](https://apify.com/buoyant_hymn/tech-stack-lead-detector)
  - [Competitor Website Watch](https://apify.com/buoyant_hymn/competitor-website-watch)
### Paid toolkits (one-time, Gumroad)

| Toolkit | Price | What you get |
|---|---|---|
| [**Complete Email Security, DNS & AI-Search GEO Bundle**](https://timothee41.gumroad.com/l/complete-domain-email-bundle) | **€19** | All 5 kits below in one ZIP (€42 value, **save €23**) |
| [DNS & GEO Copy-Paste Fix Pack](https://timothee41.gumroad.com/l/dns-geo-copy-paste-pack) | €5 | PDF cheat sheet + 8 copy-paste templates (SPF, DKIM, DMARC, BIMI, MTA-STS/TLS-RPT, llms.txt, robots.txt AI crawlers) |
| [AI Search (GEO) & llms.txt Audit & Fix Kit](https://timothee41.gumroad.com/l/ai-search-geo-fix-kit) | €7 | Offline geo-kit CLI, CI score gate, llms.txt / robots.txt / JSON-LD templates |
| [Domain Audit Pro](https://timothee41.gumroad.com/l/domain-audit-pro) | €9 | Self-hosted unlimited bulk CSV/CLI auditing toolkit |
| [n8n Domain Intel Pack](https://timothee41.gumroad.com/l/n8n-domain-intel-pack) | €9 | 5 ready-to-import n8n deliverability & AI-search workflows |
| [6-Pillar Email Security CI/CD Guardrails Kit](https://timothee41.gumroad.com/l/email-security-cicd-kit) | €12 | GitHub Actions checks for SPF/DKIM/DMARC/BIMI/MTA-STS/GEO regressions |

Everything in this repo stays free and MIT-licensed; the kits just save setup time.

## Limitations of the included script

- SPF lookup count covers the top-level record only; nested `include:` records are not expanded.
- DKIM is not checked (selectors can't be discovered from DNS alone).
- The robots.txt parser is intentionally minimal (no wildcard/path matching beyond `Disallow: /`); partial restrictions are reported as `partially-restricted`.

## License

[MIT](LICENSE) © 2026 Timothee Busch
