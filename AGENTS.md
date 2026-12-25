# AGENTS.md — AI Agent Guide for JVRG Infinite Sky

This repository is engineered to be **100% readable, modifiable, and remotely controllable by ANY AI coding agent or autonomous agent** (Antigravity, Claude Code, Codex, Cursor, OpenAI Agents, custom HTTP/MCP agents).

---

## 1. Platform Overview

**JVRG Infinite Sky** is a multi-brand visual operating system and analytics command center built with **Next.js 15 (App Router)**, **React 19**, **Tailwind CSS v4**, and deployed globally on **Cloudflare Workers (Free Tier)** via `@opennextjs/cloudflare` + **Cloudflare Workers KV (`JVRG_KV`)**.

- **Brand portfolio**: starts with **Alma West** (cowgirl western boots sold via organic Instagram/Facebook Reels -> Bio/Site -> **Whop** checkout) plus extensible multi-brand slots.
- **Important domain rule**: The sales & checkout platform is exclusively **Whop** (`whop.com`). Never reference or integrate Hotmart.

---

## 2. Two Ways an AI Agent Can Operate This Project

### A. Remote Live Control (Zero Git Required)
Any external AI agent can inspect and mutate the live deployed site over HTTPS:
1. Read discovery docs at `GET <BASE_URL>/llms.txt` or `GET <BASE_URL>/api/agent`.
2. Send structured JSON mutations to `POST <BASE_URL>/api/agent` (include `Authorization: Bearer <AGENT_API_KEY>` if configured on Cloudflare):
   - `create_brand`, `update_brand_meta`, `delete_brand`, `select_brand`
   - `update_stats`, `update_urls`, `set_data_mode`
   - `add_branch`, `toggle_checklist`, `add_checklist_item`
   - `record_traffic`

All writes immediately persist in **Cloudflare Workers KV (`JVRG_KV`)** in production (or `data/workspace.json` + `data/analytics.json` locally).

### B. Codebase Modification (Git / PR / Deploy)
If you are a coding agent modifying UI, layouts, components, or integrations:

#### Key Directory Map
```text
jvrg-sky/
├── public/
│   ├── llms.txt                           # AI-agent discovery manifest
│   └── assets/
│       ├── sky-light-a-loop.{mp4,webm}    # Infinite looping animated Claro A clouds
│       ├── sky-light-b-loop.{mp4,webm}    # Infinite looping animated Claro B clouds
│       ├── sky-clouds-loop.{mp4,webm}     # Infinite looping animated Cobalt clouds
│       ├── logos/{whop.jpg,instagram.png,facebook.png}
│       ├── orbs/                          # Stipple orb sprites for Graph nodes
│       └── alma-west/                     # Bundled real product photos & ref videos
├── src/
│   ├── app/
│   │   ├── layout.tsx                     # Root layout + Switzer/IBM Plex Mono + flag-icons CSS
│   │   ├── page.tsx                       # Main 3-view shell (Graph | Phases | Dashboard) + sky state
│   │   ├── globals.css                    # Design tokens + `.country-flag-fill` full-bleed flags
│   │   └── api/
│   │       ├── agent/route.ts             # Unified AI Agent Control & Discovery API
│   │       ├── brands/route.ts            # CRUD & granular workspace mutations
│   │       ├── analytics/route.ts         # Unified 1D/7D/30D/1Y Meta + Whop + Globe endpoint
│   │       ├── traffic/track/route.ts     # Global site traffic pixel (`?format=script`) & ingestion
│   │       ├── whop/sync/route.ts         # Whop 365-day payments sync
│   │       ├── whop/webhook/route.ts      # Whop automatic checkout webhook (HMAC-SHA256)
│   │       ├── meta/sync/route.ts         # Meta Graph API (Instagram + Facebook) sync
│   │       └── assets/[...path]/route.ts  # Local media loader with Cloudflare static fallback
│   ├── components/
│   │   ├── sky/
│   │   │   ├── ContinuousSkyBg.tsx        # Animated looping sky videos + whiteboard micro-dot canvas
│   │   │   ├── BottomNavDock.tsx          # Floating glass dock (Preview/Live, Brand, Sky, Tabs)
│   │   │   └── TopBrandMark.tsx           # Top-left floating JVRG pill
│   │   ├── graph/
│   │   │   ├── ObsidianCanvasGraph.tsx    # Interactive force-directed knowledge graph (d3-force)
│   │   │   ├── BrandPreviewCard.tsx       # Expanded frosted overview card with 4 phases & URLs
│   │   │   └── SkyGraphView.tsx           # Graph stage wrapper
│   │   ├── isometric/
│   │   │   ├── IsometricPhaseStack.tsx    # 30° 3D Isometric 4-phase funnel with real logos
│   │   │   ├── NodeInspectorSheet.tsx     # Frosted phase inspector (Objective, URL, KPIs, Gallery)
│   │   │   └── IsometricWorkspaceView.tsx # Isometric split workspace
│   │   ├── dashboard/
│   │   │   ├── DashboardView.tsx          # Command-Center Dashboard (4-KPIs + Charts + Globe)
│   │   │   ├── PeriodFilterBar.tsx        # 1D / 7D / 30D / 1Y filter + sky switcher + brand selector
│   │   │   ├── MetaViewsChart.tsx         # Facebook & Instagram views chart + Top Reels
│   │   │   ├── WhopSalesChart.tsx         # Whop revenue/orders chart + Claro/Obsidian toggle + HOJE feed
│   │   │   └── WorldTrafficGlobe.tsx      # 460px 3D WebGL COBE globe with 60fps pulsing beacons & arcs
│   │   ├── integrations/
│   │   │   └── IntegrationsModal.tsx      # Unified modal: Whop + Meta FB/IG + Site Pixel + Brand URLs
│   │   ├── icons/
│   │   │   ├── WhopLogo.tsx               # Official Whop icon (`badge` real image, `mark`, `dark`)
│   │   │   └── BrandLogos.tsx             # Official InstagramLogo, FacebookLogo, WhopLogo
│   │   └── ui/
│   │       ├── MinimalCard.tsx            # Frosted & Obsidian card primitives + ObsidianPixelWave
│   │       └── CountryFlag.tsx            # Official `flag-icons` React wrapper (`rect` / `square` / `circle`)
│   ├── data/
│   │   ├── initial-brands.ts              # Seed brands, phases, branches, graph builder
│   │   └── preview-analytics.ts           # Deterministic 365-day preview dataset (1D/7D/30D/1Y)
│   ├── hooks/
│   │   ├── useWorkspace.ts                # Workspace state + optimistic mutations
│   │   └── useAnalytics.ts                # Analytics fetcher + 60s Live auto-refresh
│   └── lib/
│       ├── types.ts                       # Single source of truth for all TypeScript contracts
│       ├── kv-storage.ts                  # Cloudflare Workers KV (`JVRG_KV`) + Node env adapter
│       ├── workspace-store.ts             # Atomic workspace persistence (KV on CF / JSON locally)
│       ├── analytics-store.ts             # Atomic analytics persistence (KV on CF / JSON locally)
│       ├── whop-client.ts                 # Whop v5/v2 API client + billing geo extraction
│       ├── meta-client.ts                 # Meta Graph API v21.0 client (IG + FB)
│       └── art-system.ts                  # Sky asset constants, color tokens, isometric math
├── open-next.config.ts                    # `@opennextjs/cloudflare` adapter config
└── wrangler.jsonc                         # Cloudflare Workers + Static Assets + KV config
```

---

## 3. Coding Conventions & Verification Commands

- **TypeScript strictness**: Always keep `src/lib/types.ts` as the single contract source.
- **No SSR crashes**: Keep `cobe` WebGL and `window`/`matchMedia` strictly inside `useEffect` or `useSyncExternalStore`.
- **Security**: Never commit `.env.local` or hardcode API keys (`WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `META_ACCESS_TOKEN`, `AGENT_API_KEY`). Use Cloudflare Worker Secrets (`npx wrangler secret put <NAME>`) in production.
- **Windows PowerShell note**: Use `npm.cmd` / `npx.cmd` if PowerShell blocks `npm.ps1`.

### Required Checks Before Pushing / Deploying
```bash
npm run typecheck    # tsc --noEmit (0 errors)
npm run lint         # next lint (0 errors)
npm run build        # Next.js production build
npm run cf:build     # OpenNext Cloudflare Workers bundle (.open-next/)
npm run cf:deploy    # Deploy to Cloudflare Workers
```
