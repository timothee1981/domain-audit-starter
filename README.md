# Domain Audit Starter — Email Deliverability, AI Search (GEO), Security Headers & DNSSEC

[![Glama MCP Server](https://img.shields.io/badge/Glama-MCP%20Server-6f42c1)](https://glama.ai/mcp/connectors/dev.workers.timotheebusch.domain-audit-free/domain-audit-free)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-timothee1981-domain-audit-starter-ebe5dd2b/badge.svg)](https://www.tensorblock.co/mcp/servers/github-timothee1981-domain-audit-starter-ebe5dd2b)


Zero-dependency **Node.js CLI**, **Cloudflare Worker web tools**, and **n8n workflows** to audit email authentication, AI crawler access (`/llms.txt`, `robots.txt` vs edge HTTP status), HTTP security headers, DNSSEC/CAA/TLS-RPT, and HTTPS redirects.

- **Live Free Web Tools (no signup):** https://domain-audit-free.timotheebusch.workers.dev/
- **Open CORS JSON APIs:** `/api/audit`, `/api/ai-crawler-access`, `/api/security-headers`, `/api/dnssec`, `/api/ssl-redirect`, `/api/spf-tree`, `/api/dkim`, `/api/mta-sts`, `/api/bimi`
- **Complete Copy-Paste Fix Bundle (€19, one-time):** https://domain-audit-free.timotheebusch.workers.dev/pro

---

## Live Free Checkers

| Tool | What it checks | Live URL |
|---|---|---|
| **Full Domain Audit** | MX, SPF, DKIM, DMARC, `/llms.txt`, JSON-LD, 82 tech signals | https://domain-audit-free.timotheebusch.workers.dev/ |
| **AI Crawler Access Checker** | Compares `robots.txt` rules vs actual edge HTTP status for 11 AI bots + `/llms.txt` | https://domain-audit-free.timotheebusch.workers.dev/ai-crawler-access |
| **Security Headers Checker** | HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy | https://domain-audit-free.timotheebusch.workers.dev/security-headers |
| **DNSSEC, CAA & TLS-RPT** | DS/DNSKEY chain, CAA certificate issuers, SMTP TLS reporting | https://domain-audit-free.timotheebusch.workers.dev/dnssec-checker |
| **SSL & Redirect Tracer** | HTTP→HTTPS 301/308, apex vs `www` canonicalization, `robots.txt` & sitemap | https://domain-audit-free.timotheebusch.workers.dev/ssl-redirect-checker |
| **Bulk CSV Auditor** | Audit multiple domains at once & export CSV | https://domain-audit-free.timotheebusch.workers.dev/bulk-audit |

---

## Quickstart (CLI — Node.js 18+, zero dependencies)

```bash
git clone https://github.com/timothee1981/domain-audit-starter.git
cd domain-audit-starter
node scripts/audit-domain.mjs stripe.com
```

Or query the live open JSON APIs directly from `curl`, GitHub Actions, or n8n:

```bash
curl -s "https://domain-audit-free.timotheebusch.workers.dev/api/audit?domain=stripe.com" | jq .
curl -s "https://domain-audit-free.timotheebusch.workers.dev/api/ai-crawler-access?domain=stripe.com" | jq '.score, .issues'
curl -s "https://domain-audit-free.timotheebusch.workers.dev/api/security-headers?domain=stripe.com" | jq '.grade, .score'
curl -s "https://domain-audit-free.timotheebusch.workers.dev/api/dnssec?domain=stripe.com" | jq '.dnssecEnabled, .caaIssuers'
```

---

## GitHub Action (CI/CD)

Fail your pipeline when email authentication regresses or AI search crawlers get blocked. Zero dependencies, no API key, no signup — it runs `scripts/github-action.mjs` on Node 20+ and writes a Markdown report to the job summary.

```yaml
name: Domain audit
on:
  schedule:
    - cron: "0 7 * * 1"   # weekly
  workflow_dispatch:

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - id: audit
        uses: timothee1981/domain-audit-starter@v1.4.0
        with:
          domain: example.com
          fail-on-missing-dmarc: "true"
          fail-on-ai-blocked: "false"

      - run: echo "Score ${{ steps.audit.outputs.score }} | DMARC ${{ steps.audit.outputs.dmarc-status }} | AI ${{ steps.audit.outputs.ai-status }}"
```

| Input | Required | Default | Description |
|---|---|---|---|
| `domain` | yes | — | Domain name to audit, e.g. `example.com` |
| `fail-on-missing-dmarc` | no | `"false"` | Fail the step if DMARC is missing or `p=none` |
| `fail-on-ai-blocked` | no | `"false"` | Fail the step if AI search crawlers are blocked in `robots.txt` |

| Output | Values | Description |
|---|---|---|
| `score` | `0`–`100` | Overall score (email auth, GEO, AI crawler access) |
| `dmarc-status` | `reject` \| `quarantine` \| `none` \| `missing` | DMARC enforcement level |
| `ai-status` | `allowed` \| `partial` \| `blocked` | AI crawler access in `robots.txt` / at the edge |

---

## Free Remote MCP Server (Cursor, Claude Desktop, VS Code, Windsurf)

Run domain audits straight from your AI editor — no install, no API key.

- **MCP endpoint:** https://domain-audit-free.timotheebusch.workers.dev/mcp
- **Setup page & docs:** https://domain-audit-free.timotheebusch.workers.dev/mcp-server

Add this to your MCP config (`~/.cursor/mcp.json`, `claude_desktop_config.json`, `.vscode/mcp.json` or Windsurf's `mcp_config.json`):

```json
{
  "mcpServers": {
    "domain-audit": {
      "url": "https://domain-audit-free.timotheebusch.workers.dev/mcp"
    }
  }
}
```

If your client only supports stdio servers (e.g. older Claude Desktop), bridge it with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote):

```json
{
  "mcpServers": {
    "domain-audit": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://domain-audit-free.timotheebusch.workers.dev/mcp"]
    }
  }
}
```

VS Code uses `"servers"` instead of `"mcpServers"` and requires `"type": "http"` next to `url`.

---

## Real Data: 30-Domain SaaS & DevTool Benchmark (Dec 27, 2026)

We ran 30 well-known SaaS, fintech, and devtool domains (`mollie.com`, `adyen.com`, `bunq.com`, `webflow.com`, `framer.com`, `figma.com`, `notion.so`, `airtable.com`, `posthog.com`, `resend.com`, `shopify.com`, etc.) through the live full-stack auditor:

| Check | Result across 30 domains | Key takeaway |
|---|---|---|
| **Email Auth (SPF/DKIM/DMARC)** | **29/30** score 90+ (19 at `p=reject`, 11 at `p=quarantine`) | Email auth is largely solved at large SaaS |
| **DNSSEC** | **4/30** enabled (`mollie.com`, `bunq.com`, `hubspot.com`, `posthog.com`) | Avg DNSSEC/CAA/TLS-RPT score: **20.5/100** |
| **CAA / TLS-RPT** | **12/30** publish CAA; **4/30** publish TLS-RPT | Easy 5-minute DNS wins most teams skip |
| **HTTP Security Headers** | **7/30** grade **F**; only **5/30** score 100 | `Permissions-Policy` missing on **23/30** |
| **JSON-LD Structured Data** | **12/30** have no valid JSON-LD | Common gap for AI search & rich results |

---

## Need Ready-to-Paste Fixes, CI/CD Guardrails & Bulk Monitoring?

If your audit flags missing DMARC enforcement, duplicate SPF records, missing security headers, or broken `/llms.txt` files, the **[Complete Domain, Email & AI Search Fix Bundle (€19, one-time)](https://domain-audit-free.timotheebusch.workers.dev/pro)** bundles all 5 toolkits in one instant ZIP download (30-day money-back guarantee):

1. Copy-Paste DNS Security & AI-Search GEO Fix Pack (SPF, DKIM, DMARC, MTA-STS, TLS-RPT, `llms.txt`)
2. AI-Search GEO Fix Kit
3. Domain Audit Pro (self-hosted unlimited bulk CLI)
4. n8n Domain Intel Pack (5 importable workflows)
5. 6-Pillar Email Security CI/CD Guardrails Kit (GitHub Actions)

---

## License

MIT
