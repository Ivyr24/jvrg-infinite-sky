# JVRG Infinite Sky

> **Multi-Brand Visual Command Center & AI-Agent-Ready Operating System** — built with Next.js 15, React 19, Tailwind CSS v4, COBE 3D WebGL Globe, Recharts, and deployed globally on **Cloudflare Workers (Free Tier)** with **Cloudflare Workers KV**.

---

## Highlights

- **3 Seamless Infinite-Loop Animated Sky Environments**:
  - **Claro A** (default): bright luminous alabaster-white & pale sky-blue animated clouds (`1080p` WebM/MP4 seamless crossfade loop) over a minimalist **whiteboard micro-dot canvas**.
  - **Claro B**: panoramic sunlit horizon clouds in continuous infinite loop.
  - **Vídeo**: vibrant cobalt-blue risograph clouds loop.
- **3 Synchronized Views**:
  1. **Graph (Obsidian Knowledge Canvas)**: force-directed interactive brand constellation with real URLs (`Shift+Click`), glowing orb nodes, and an expanded frosted `BrandPreviewCard` (channels with official Whop/IG/FB logos, funnel progress, 4 clickable phases, and metrics).
  2. **Phases (3D Isometric Funnel)**: 30° modular isometric funnel (`01 Marca & Produto → 02 Vídeos IG/FB → 03 Link na Bio & Site → 04 Checkout Whop`) with real brand marks, clear 1-line objectives, editable metrics, real product media gallery, and checklists.
  3. **Dashboard (Command Center)**:
     - Global timeframe filtering across every card: **`1D` (Hoje)** · **`7D` (Semana)** · **`30D` (Mês)** · **`1A` (Ano)**.
     - **Meta Views Analytics** (Facebook + Instagram dual-channel chart, Top Reels/Videos, automatic Meta Graph API sync).
     - **Whop Sales & Checkout** (official Whop badge, **Claro / Obsidian Pixel Wave** card toggle, 365-day API sync + automatic HMAC-verified Webhook `/api/whop/webhook`, chronological `HOJE / ONTEM` feed).
     - **Hero 3D World Traffic Globe** (`460px` interactive WebGL COBE globe with 60fps pulsing country signal beacons, traveling cobalt telemetry arcs, full-bleed official `flag-icons` SVGs, and a copy-pasteable 1-line site traffic pixel).
- **100% AI-Agent-Friendly Architecture**:
  - Live discovery manifest at **`/llms.txt`** and **`GET /api/agent`**.
  - Structured remote mutation endpoint **`POST /api/agent`** so any external AI agent can create brands, edit stats/URLs, add graph nodes, toggle checklists, or push traffic events directly into Cloudflare Workers KV.
  - Full coding-agent handbook in **[`AGENTS.md`](./AGENTS.md)**.

---

## Quick Start (Local Development)

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables (Optional)

| Variable | Purpose |
|---|---|
| `WHOP_API_KEY` | Whop API key for live sales & order sync |
| `WHOP_COMPANY_ID` | Optional Whop company identifier |
| `WHOP_WEBHOOK_SECRET` | HMAC-SHA256 secret for automatic `/api/whop/webhook` verification |
| `META_ACCESS_TOKEN` | Meta Graph API token for Facebook & Instagram daily views sync |
| `META_IG_ACCOUNT_ID` | Instagram Business Account ID |
| `META_FB_PAGE_ID` | Facebook Page ID |
| `AGENT_API_KEY` | Optional Bearer token to protect remote `POST /api/agent` mutations |

---

## Deploy on Cloudflare Workers (100% Free Tier)

This project runs on Cloudflare Workers Free Plan (**64 MiB uncompressed Worker limit**, **100,000 requests/day**, **unlimited free Static Assets**, and **Cloudflare KV Free Tier** with 100k reads/day & 1 GB storage):

```bash
npm run cf:build
npm run cf:deploy
```

Set production secrets safely via Wrangler (never commit keys to Git):

```bash
npx wrangler secret put WHOP_API_KEY
npx wrangler secret put WHOP_WEBHOOK_SECRET
npx wrangler secret put META_ACCESS_TOKEN
npx wrangler secret put AGENT_API_KEY
```

---

## Controlling the Platform via Any AI Agent

Read the live schema & state:
```bash
curl https://<your-worker-url>/api/agent
```

Add a new brand remotely from any AI agent:
```bash
curl -X POST https://<your-worker-url>/api/agent \
  -H "Content-Type: application/json" \
  -d '{
    "action": "create_brand",
    "name": "Solara Western",
    "niche": "Western Accessories",
    "status": "active",
    "siteUrl": "https://solara.whop.site",
    "whopProductUrl": "https://whop.com/solara"
  }'
```

For full agent docs, see **[`AGENTS.md`](./AGENTS.md)** and **[`public/llms.txt`](./public/llms.txt)**.
