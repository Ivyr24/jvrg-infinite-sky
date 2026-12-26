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
External AI agents can inspect and mutate the live deployed site over HTTPS **only when authenticated (strictly fail-closed)**:
1. Every call to `GET <BASE_URL>/api/agent` and `POST <BASE_URL>/api/agent` requires either:
   - `Authorization: Bearer <AGENT_API_KEY>` (or `X-Agent-Key: <AGENT_API_KEY>`), verified in constant time against the configured `AGENT_API_KEY` secret; **or**
   - An active verified owner session cookie (`__Host-jvrg_session` over HTTPS / `jvrg_session` in local HTTP dev; same-origin `Origin` required for session-authenticated `POST`).
2. If `AGENT_API_KEY` is not configured and no valid owner session cookie is present, `/api/agent` fails closed with `401 Unauthorized`.
3. `GET <BASE_URL>/llms.txt` is also gated behind the Edge middleware in production (`run_worker_first` in `wrangler.jsonc`) and returns `401` to unauthenticated visitors.
4. Supported `POST /api/agent` actions:
   - `create_brand`, `update_brand_meta`, `delete_brand`, `select_brand`
   - `update_stats`, `update_urls`, `set_data_mode`
   - `add_branch`, `toggle_checklist`, `add_checklist_item`
   - `record_traffic`

All writes immediately persist in **Cloudflare Workers KV (`JVRG_KV`)** in production (or `data/workspace.json` + `data/analytics.json` locally).

### B. Authentication & Defense-in-Depth Security Architecture
JVRG Infinite Sky is locked down for single-owner private access with **zero hardcoded credentials** and **100% Cloudflare Workers compatibility** (Web Crypto API + Workers KV):
- **Layer 1 — Edge Middleware (`src/middleware.ts`)**: Pure Edge-safe session & key verification (HMAC-SHA256 + expiry + `JVRG_KV` session/epoch check on Cloudflare). Enforces an explicit public allowlist (`/login`, `/api/auth/login`, `/api/auth/logout`, `/api/traffic/track`, `POST /api/whop/webhook`, `OPTIONS /api/agent`, and login sky GIFs/icons), blocks unauthenticated `/api/*`, `/assets/alma-west/*`, and `/llms.txt` with `401`, redirects unauthenticated pages `307 -> /login` with open-redirect-safe `?next=`, and attaches strict security headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag: noindex, nofollow, noarchive`, `Content-Security-Policy`, and `Cache-Control: no-store, private`).
- **Layer 2 — Server Component & API Route Guards (`src/lib/auth-guard.ts`, `src/app/page.tsx`)**:
  - `src/app/page.tsx` is a `force-dynamic` Server Component that calls `await getServerSession()` and immediately `redirect('/login')` before rendering `<WorkspaceShell />` (zero workspace HTML/bundle leakage).
  - Every private API route (`/api/brands`, `/api/analytics`, `/api/whop/sync`, `/api/meta/sync`, `GET /api/whop/webhook`, `/api/assets/[...path]`, `/api/auth/session`) verifies `requireAuthSession()` and `verifySameOrigin()` on mutations.
  - `/api/agent` enforces `requireAuthOrAgentKey()` (fail-closed) and `verifySameOrigin()` on session-cookie `POST`s.
  - Client hooks (`useWorkspace`, `useAnalytics`) send `credentials: 'same-origin'` and redirect to `/login` on `401`.
- **Cryptography, Sessions & Rate Limiting (`src/lib/auth-crypto.ts`, `src/lib/auth-session.ts`, `src/lib/auth-rate-limit.ts`)**:
  - Salted SHA-256 owner email hash (`v1:<salt>:<sha256>`) and PBKDF2-SHA256 (`100,000` iterations) password hash with unconditional dummy verification to prevent timing/account enumeration.
  - HMAC-SHA256 signed session tokens backed by KV records (`auth:sess:<sid>`) + global revocation epoch (`auth:epoch`) supporting both single-browser logout and `Encerrar todas as sessões` (`allDevices: true`).
  - Progressive per-IP lockout (`5` failures / 15m -> 15m / 1h / 24h) + global lockout (`20` failures / 15m -> 15m), structured audit logs (`auth:audit:log`), and optional Cloudflare Turnstile verification.

#### Generating & Configuring Auth Secrets
Run the Web Crypto secret generator locally (never commit `.env.local` or `data/.secrets.json`):
```bash
npm run auth:hash
# Or non-interactively:
node scripts/generate-auth-secrets.mjs --email "owner@example.com" --password "YourStrongPassword!"
```
Upload required production secrets to Cloudflare Workers:
```bash
npx wrangler secret put AUTH_OWNER_EMAIL_HASH
npx wrangler secret put AUTH_PASSWORD_HASH
npx wrangler secret put AUTH_SESSION_SECRET
npx wrangler secret put AGENT_API_KEY
# Optional bot protection on /login:
npx wrangler secret put TURNSTILE_SITE_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
```

### C. Codebase Modification (Git / PR / Deploy)
If you are a coding agent modifying UI, layouts, components, or integrations:

#### Key Directory Map
```text
jvrg-sky/
├── public/
│   ├── llms.txt                           # AI-agent discovery manifest (gated by middleware)
│   └── assets/
│       ├── sky-light-a.gif                # Public animated Claro A cloud backdrop (used by /login & app)
│       ├── sky-light-b.gif                # Public animated Claro B cloud backdrop (used by /login & app)
│       ├── logos/{whop.jpg,instagram.png,facebook.png}
│       ├── orbs/                          # Stipple orb sprites for Graph nodes
│       └── alma-west/                     # Private bundled product photos & ref videos (worker-gated)
├── scripts/
│   ├── generate-auth-secrets.mjs          # CLI (`npm run auth:hash`) for email/password hashes & secrets
│   └── verify-auth-security.mjs           # Automated 14-point end-to-end security & pentest suite
├── src/
│   ├── middleware.ts                      # Edge-safe auth gate, static-asset protection & security headers
│   ├── app/
│   │   ├── layout.tsx                     # Root layout + Switzer/IBM Plex Mono + flag-icons CSS
│   │   ├── page.tsx                       # Fail-closed Server Component auth gate -> <WorkspaceShell />
│   │   ├── login/page.tsx                 # Private login route (noindex, safe ?next=, Turnstile support)
│   │   ├── globals.css                    # Design tokens + `.country-flag-fill` full-bleed flags
│   │   └── api/
│   │       ├── auth/
│   │       │   ├── login/route.ts         # CSRF + rate-limit + anti-enumeration PBKDF2 login
│   │       │   ├── logout/route.ts        # Single-session & all-devices (`allDevices`) KV revocation
│   │       │   └── session/route.ts       # Active session inspection endpoint
│   │       ├── agent/route.ts             # Unified AI Agent Control & Discovery API (fail-closed)
│   │       ├── brands/route.ts            # CRUD & granular workspace mutations (session + CSRF)
│   │       ├── analytics/route.ts         # Unified 1D/7D/30D/1Y Meta + Whop + Globe endpoint
│   │       ├── traffic/track/route.ts     # Public site traffic pixel (`?format=script`) & ingestion
│   │       ├── whop/sync/route.ts         # Whop 365-day payments sync (session + CSRF)
│   │       ├── whop/webhook/route.ts      # Whop automatic checkout webhook (POST HMAC-SHA256; GET gated)
│   │       ├── meta/sync/route.ts         # Meta Graph API (Instagram + Facebook) sync (session + CSRF)
│   │       └── assets/[...path]/route.ts  # Local media loader (session-gated) with CF static fallback
│   ├── components/
│   │   ├── WorkspaceShell.tsx             # Client 3-view shell (Graph | Phases | Dashboard) + SessionControls
│   │   ├── auth/
│   │   │   ├── LoginScreen.tsx            # Sky Stipple frosted login UI + cooldown timer + Turnstile
│   │   │   └── SessionControls.tsx        # Top-right floating session pill & revoke-all popover
│   │   ├── sky/
│   │   │   ├── ContinuousSkyBg.tsx        # Animated looping sky GIFs + whiteboard micro-dot canvas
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
│   │   ├── useWorkspace.ts                # Workspace state + optimistic mutations + 401 -> /login guard
│   │   └── useAnalytics.ts                # Analytics fetcher + 60s Live auto-refresh + 401 -> /login guard
│   └── lib/
│       ├── types.ts                       # Single source of truth for all TypeScript contracts
│       ├── kv-storage.ts                  # Cloudflare Workers KV (`JVRG_KV`) + TTL-aware local fallback
│       ├── auth-crypto.ts                 # Pure Web Crypto PBKDF2, salted SHA-256 & HMAC session tokens
│       ├── auth-session.ts                # KV-backed session lifecycle, cookies & epoch revocation
│       ├── auth-rate-limit.ts             # Progressive per-IP & global brute-force lockouts + audit log
│       ├── auth-guard.ts                  # Server guards (`requireAuthSession`, `requireAuthOrAgentKey`, CSRF)
│       ├── workspace-store.ts             # Atomic workspace persistence (KV on CF / JSON locally)
│       ├── analytics-store.ts             # Atomic analytics persistence (KV on CF / JSON locally)
│       ├── whop-client.ts                 # Whop v5/v2 API client + billing geo extraction
│       ├── meta-client.ts                 # Meta Graph API v21.0 client (IG + FB)
│       └── art-system.ts                  # Sky asset constants, color tokens, isometric math
├── open-next.config.ts                    # `@opennextjs/cloudflare` adapter config
└── wrangler.jsonc                         # Cloudflare Workers + Static Assets (`run_worker_first`) + KV config
```

---

## 3. Coding Conventions & Verification Commands

- **TypeScript strictness**: Always keep `src/lib/types.ts` as the single contract source.
- **No SSR crashes**: Keep `cobe` WebGL and `window`/`matchMedia` strictly inside `useEffect` or `useSyncExternalStore`.
- **Security**: Never commit `.env.local`, `data/.secrets.json`, or hardcode credentials/hashes/keys (`AUTH_OWNER_EMAIL_HASH`, `AUTH_PASSWORD_HASH`, `AUTH_SESSION_SECRET`, `AGENT_API_KEY`, `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `META_ACCESS_TOKEN`, `TURNSTILE_SECRET_KEY`). Use `npm run auth:hash` and Cloudflare Worker Secrets (`npx wrangler secret put <NAME>`) in production.
- **Windows PowerShell note**: Use `npm.cmd` / `npx.cmd` if PowerShell blocks `npm.ps1`.

### Required Checks Before Pushing / Deploying
```bash
npm run typecheck                        # tsc --noEmit (0 errors)
npm run lint                             # next lint (0 errors)
npm run build                            # Next.js production build
node scripts/verify-auth-security.mjs    # 14-point automated auth & pentest verification suite
npm run cf:build                         # OpenNext Cloudflare Workers bundle (.open-next/)
npm run cf:deploy                        # Deploy to Cloudflare Workers
```
