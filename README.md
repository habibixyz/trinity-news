# TRINITY9 | Global News & Live Market Intelligence

> **Independent global news, live multi-asset telemetry, and source-attributed reporting**  
> Powered by real-time market feeds, primary wire sourcing, and an AI-assisted editorial workflow with automated claim-grounding verification.

---

## Overview

**TRINITY9** (`https://www.trinity9.online`) delivers breaking dispatches, sector briefings, and real-time market tools across equities, crypto, macro policy, India, and world affairs. Built by [Trinity9Labs](/labs.html), every dispatch, static SEO story page (`/news/<slug>.html`), desk hub, and asset quote page lives on a clean, crawlable route.

---

## Newsroom Workflow & Editorial Transparency

### 1. 17 Active Coverage Desks (Scheduled 6-Hour Cycles)
`scripts/generate-daily-edition.js` monitors primary RSS wires across 17 configured desks (roughly 20–35 new verified stories per run depending on feed freshness and publication gate holds):
1. **Trending & Market Movers** (`trending`)
2. **AI & Frontier Tech** (`ai-and-frontier-tech`)
3. **Stocks & Equities** (`stocks-and-equities`)
4. **Macro & Banking** (`macro-and-banking`)
5. **Indian Markets & Dalal St** (`indian-markets`)
6. **Crypto & Digital Assets** (`crypto-and-digital-assets`)
7. **Energy & Critical Commodities** (`energy-and-commodities`)
8. **Private Equity & VC** (`private-equity-and-vc`)
9. **Global Trade & Geopolitics** (`global-trade`)
10. **Commercial Real Estate** (`commercial-real-estate`)
11. **Banking & Global Fintech** (`banking-and-fintech`)
12. **Policy & Rate Cuts** (`policy-and-ratecuts`)
13. **India News** (`india`)
14. **World & Politics** (`world`)
15. **Cricket & Sports** (`cricket-and-sports`)
16. **Auto & Mobility** (`auto`)
17. **Education & Careers** (`education-and-careers`)

### 2. Sourcing, Claim-Grounding Gate & AI Attribution
- **Direct Source Attribution:** Stories preserve `sourceAttribution.publisher` and canonical URLs (`verifiedSourceEvent`, `sourceRecord`), linking readers back to the primary reporting inside every article's *Sources & How We Know* panel.
- **Two-Pass Editorial Review (`evaluateChiefEditorDraft` + `verifyArticleClaimsAndSource`):** Every draft goes through a Chief Managing Editor review pass (`.agents/skills/trinity9-editor-in-chief/SKILL.md` rubric) inspecting non-numerical claims, clickbait restraint, desk-standard compliance, and reader value-add (`APPROVE` / `REVISE` / `HOLD`), followed by deterministic checks for direct publisher URLs, minimum depth, topic-entity grounding, anti-verbatim copying, and local numerical-claim alignment. Held drafts are written cleanly to `data/held-drafts.json`.
- **Self-Evolving Newsroom Memory (`scripts/editorialMemory.js` $\rightarrow$ `data/editorial-memory.json`):** Every 6-hour cycle updates bounded source-domain trust adjustments, per-desk quality scores (`factualIntegrity`, `valueAdd`, `clarity`), and distilled permanent lessons from `HOLD`/`REVISE` feedback so future Pass-1 drafts and source selection continuously sharpen without touching code or relaxing verification gates.
- **Honest Authorship (`humanReviewed`):** Automated dispatches are credited to **TRINITY Editorial Desk**, explicitly marked `humanReviewed: false` unless manually reviewed and approved (`node scripts/generate-daily-edition.js --approve=<slug>`), and documented under [`/editorial-policy.html`](/editorial-policy.html).
- **Chronological & Editorial Labels:** Trending and wire badges reflect feed timing and editorial desk selection rather than invented popularity or velocity metrics.

### 3. Primary Sources, Anomaly Triggers, MCP Ecosystem & Scheduling
- **Primary Filings + Wire Ingestion (`scripts/generate-daily-edition.js`):** Parses both RSS `<item>` and Atom `<entry>` feeds across primary sources (SEC EDGAR 8-K, Federal Reserve, RBI Press Releases, ECB) alongside verified news wires.
- **Market Anomaly Trigger (`scripts/anomalyWatcher.js`):** Automatically detects `>= 4%` Top 100 moves and `>= 1.5%` index/commodity swings into `data/market-anomalies.json` (exposed at `/api/anomalies` and triggered via `npm run generate:movers`).
- **Agent Ecosystem (`/api/mcp`, `/api/wealth`, `/llms.txt`):** Read-only remote Model Context Protocol (MCP) JSON-RPC server allowing external AI agents (Claude, ChatGPT, Cursor, quant bots) to query live telemetry, Top 100 asset snapshots, Real Wealth purchasing power, anomalies, and `100%` direct-sourced news.
- **Founder 2-Minute Daily Digest (`npm run digest`):** Highlights flagship dispatches for optional human sign-off (`--approve=<slug>`), active anomalies, recent held drafts, and distilled lessons.
- **GitHub Actions (`.github/workflows/generate-daily-edition.yml`):** Runs on a 6-hour schedule (`0 0,6,12,18 * * *`).
- **Telemetry Updater (`scripts/telemetryUpdater.js`):** Pulls live quotes, global/India benchmarks, Fear & Greed gauges, macro yields, ETF turnover, and Top 100 equities into `data/live-telemetry.json`.
- **Pre-Deploy Verification (`npm test`):** Runs `scripts/verify-site.mjs` to validate JS syntax, `index.html` integrity, SPA hydration/source-link invariants, `100%` direct-sourced archive integrity, secret hygiene, claim/legal/editor gates, and MCP tool calls.
- **Client Sync (`js/app.js`):** Polls `data/daily-edition-meta.json` and hot-swaps new dispatches seamlessly in memory.

---

## Commands & Usage

```bash
# Start local development server (port 5500)
npm start

# Run pre-push integrity & regression checks
npm test

# Inspect 2-minute daily founder digest (anomalies + sign-off queue + memory)
npm run digest

# Scan live market anomalies (>=4% equity / >=1.5% macro movers)
npm run anomalies

# Generate a full scheduled edition across desks
npm run generate

# Generate fast smoke test batch
node scripts/generate-daily-edition.js --fast

# Rebuild SEO static HTML pages, archive, RSS, and sitemaps without calling LLM
node scripts/generate-daily-edition.js --seo-only

# Refresh live market & macro telemetry snapshot
node scripts/telemetryUpdater.js
```

---

## Project Structure

```text
trinity-news/
├── index.html                           # Primary SPA shell & pre-paint hash route resolver
├── editorial-policy.html                # AI transparency & per-desk editorial standards
├── privacy.html                         # Privacy & AdSense CMP consent management page
├── archive.html                         # Crawl-friendly archive grouped by desk
├── news/<slug>.html                     # Pre-rendered static article pages with Sources panels
├── data/
│   ├── daily-edition.json               # Full verified rolling edition
│   ├── daily-edition-index.json         # Lightweight index payload for fast startup
│   ├── daily-edition-meta.json          # Edition timestamp & desk summary
│   └── live-telemetry.json              # Live markets, ETF, macro & Top 100 equity feed
├── js/
│   ├── app.js                           # Router, views, charts, search & source panels
│   ├── marketService.js                 # Live Top 100 crypto/stocks/India feed hydration
│   ├── top100Stocks.js                  # Synced Global Top 100 equity registry
│   ├── wealthPulse.js                   # Multi-currency Real Wealth purchasing-power tool
│   └── labsView.js                      # Trinity9Labs studio view
├── scripts/
│   ├── generate-daily-edition.js        # RSS ingestion, AI synthesis, Chief-Editor review, claim gate & SEO builder
│   ├── editorialMemory.js               # Bounded source scoring & post-run lesson distillation engine
│   ├── telemetryUpdater.js              # Live market/ETF/macro JSON updater
│   ├── verify-site.mjs                  # Integrity, SEO, secret & claim-gate test suite
│   └── autonomous-daemon.js             # Local background scheduler
├── server.js                            # Local Node server & /api/telemetry endpoint
└── styles/main.css                      # Monochrome editorial & responsive mobile styles
```

---

## Privacy, Consent & Security
- `.gitignore` excludes local `.env` secrets and caches.
- Personalized advertising in EEA/UK/Switzerland relies on **Google AdSense Privacy & Messaging** (IAB TCF CMP) alongside explicit consent revocation controls on [privacy.html](/privacy.html) and in the site footer.

MIT License © 2026 TRINITY9 / Trinity9Labs.
