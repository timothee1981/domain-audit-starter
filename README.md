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
- **Google/Yahoo bulk-sender rules** (5,000+ messages/day to th





































