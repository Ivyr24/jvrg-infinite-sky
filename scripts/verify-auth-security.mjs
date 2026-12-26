#!/usr/bin/env node
/**
 * Automated end-to-end Security QA & Pentest Verification Suite for JVRG Infinite Sky.
 *
 * Generates synthetic test credentials via `scripts/generate-auth-secrets.mjs` (never
 * hardcodes real credentials), optionally starts a local `next start` server on an
 * ephemeral/configured port (default http://127.0.0.1:3099), runs all 14 security
 * assertions, tears down the server, and cleans up temporary local secret state.
 *
 * Usage:
 *   node scripts/verify-auth-security.mjs
 *   BASE_URL=http://127.0.0.1:3099 node scripts/verify-auth-security.mjs
 *   BASE_URL=http://127.0.0.1:3099 node scripts/verify-auth-security.mjs --no-spawn
 */

import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

function randomTestIp(thirdOctet = 100) {
  const b = crypto.randomInt(1, 250);
  const c = crypto.randomInt(1, 250);
  return `198.51.${thirdOctet === 100 ? b : thirdOctet}.${c}`;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(REPO_ROOT, 'data');
const LOCAL_SECRETS_PATH = path.join(DATA_DIR, '.secrets.json');

const QA_EMAIL = 'qa-owner@example.test';
const QA_WRONG_EMAIL = 'intruder@example.test';
const QA_PASSWORD = 'QaStrong#Pass2026!';
const QA_WRONG_PASSWORD = 'WrongPassword#0000!';

const args = new Set(process.argv.slice(2));
const noSpawn = args.has('--no-spawn');
const baseUrlRaw = process.env.BASE_URL || 'http://127.0.0.1:3099';
const parsedBaseUrl = new URL(baseUrlRaw);
const BASE_URL = parsedBaseUrl.origin;
const SERVER_HOST = parsedBaseUrl.hostname || '127.0.0.1';
const SERVER_PORT = parsedBaseUrl.port || (parsedBaseUrl.protocol === 'https:' ? '443' : '3099');

let passedCount = 0;
let failedCount = 0;
const failures = [];

function recordPass(id, label, detail = '') {
  passedCount += 1;
  const suffix = detail ? ` (${detail})` : '';
  console.log(`  [PASS] #${id} ${label}${suffix}`);
}

function recordFail(id, label, reason) {
  failedCount += 1;
  failures.push({ id, label, reason });
  console.error(`  [FAIL] #${id} ${label} -> ${reason}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function runCheck(id, label, fn) {
  try {
    const detail = await fn();
    recordPass(id, label, typeof detail === 'string' ? detail : '');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordFail(id, label, msg);
  }
}

function generateSyntheticSecrets() {
  const output = execFileSync(
    process.execPath,
    [
      path.join(REPO_ROOT, 'scripts', 'generate-auth-secrets.mjs'),
      '--email',
      QA_EMAIL,
      '--password',
      QA_PASSWORD,
      '--json',
    ],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    },
  );
  const parsed = JSON.parse(output);
  for (const key of [
    'AUTH_OWNER_EMAIL_HASH',
    'AUTH_PASSWORD_HASH',
    'AUTH_SESSION_SECRET',
    'AGENT_API_KEY',
  ]) {
    if (typeof parsed[key] !== 'string' || parsed[key].length === 0) {
      throw new Error(`generate-auth-secrets.mjs missing ${key}`);
    }
  }
  return parsed;
}

function getSetCookies(response) {
  if (typeof response.headers.getSetCookie === 'function') {
    return response.headers.getSetCookie();
  }
  const raw = response.headers.get('set-cookie');
  return raw ? [raw] : [];
}

function extractCookiePair(setCookieHeaders, preferredNames) {
  for (const name of preferredNames) {
    for (const header of setCookieHeaders) {
      const firstPart = header.split(';')[0]?.trim() ?? '';
      if (firstPart.startsWith(`${name}=`)) {
        const value = firstPart.slice(name.length + 1);
        if (value.length > 0) {
          return { name, value, header };
        }
      }
    }
  }
  return null;
}

async function waitForServer(url, timeoutMs = 25_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/login`, { redirect: 'manual' });
      if (res.status >= 200 && res.status < 500) {
        return;
      }
    } catch {
      // Wait for socket
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

function startLocalServer(secrets) {
  const nextBin = path.join(REPO_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
  const serverLogs = [];

  const child = spawn(
    process.execPath,
    [nextBin, 'start', '-H', SERVER_HOST, '-p', String(SERVER_PORT)],
    {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        AUTH_OWNER_EMAIL_HASH: secrets.AUTH_OWNER_EMAIL_HASH,
        AUTH_PASSWORD_HASH: secrets.AUTH_PASSWORD_HASH,
        AUTH_SESSION_SECRET: secrets.AUTH_SESSION_SECRET,
        AGENT_API_KEY: secrets.AGENT_API_KEY,
        // Ensure optional Turnstile & Whop webhook secret do not interfere with synthetic QA
        TURNSTILE_SITE_KEY: '',
        TURNSTILE_SECRET_KEY: '',
        WHOP_WEBHOOK_SECRET: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  child.stdout.on('data', (chunk) => {
    serverLogs.push(chunk.toString('utf8'));
  });
  child.stderr.on('data', (chunk) => {
    serverLogs.push(chunk.toString('utf8'));
  });

  return { child, serverLogs };
}

async function stopLocalServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
      resolve();
    }, 5_000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function flipLastChar(value) {
  assert(value.length > 4, 'Token too short to tamper');
  const last = value[value.length - 1];
  const replacement = last === 'a' ? 'b' : 'a';
  return value.slice(0, -1) + replacement;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function isSameOriginOrLoopback(candidateUrl, baseUrl) {
  if (candidateUrl.origin === baseUrl.origin) {
    return true;
  }
  if (
    candidateUrl.protocol === baseUrl.protocol &&
    candidateUrl.port === baseUrl.port &&
    LOOPBACK_HOSTS.has(candidateUrl.hostname.toLowerCase()) &&
    LOOPBACK_HOSTS.has(baseUrl.hostname.toLowerCase())
  ) {
    return true;
  }
  return false;
}

async function main() {
  console.log(`\n=== JVRG Infinite Sky — Security QA & Pentest Suite ===`);
  console.log(`Target: ${BASE_URL} (${noSpawn ? 'external server' : 'managed next start'})`);

  const hadExistingSecretsFile = fs.existsSync(LOCAL_SECRETS_PATH);
  const existingSecretsBackup = hadExistingSecretsFile
    ? fs.readFileSync(LOCAL_SECRETS_PATH)
    : null;

  const secrets = noSpawn
    ? {
        AGENT_API_KEY: process.env.AGENT_API_KEY || '',
      }
    : generateSyntheticSecrets();

  // Start from clean local secrets state when running our managed QA instance
  if (!noSpawn && fs.existsSync(LOCAL_SECRETS_PATH)) {
    fs.unlinkSync(LOCAL_SECRETS_PATH);
  }

  let serverProc = null;
  let serverLogs = [];

  try {
    if (!noSpawn) {
      const started = startLocalServer(secrets);
      serverProc = started.child;
      serverLogs = started.serverLogs;
      await waitForServer(BASE_URL);
      console.log(`Server ready on ${BASE_URL}\n`);
    }

    // -------------------------------------------------------------------------
    // Assertion 1: Unauthenticated GET / -> 307 redirect to /login (zero brand leakage)
    // -------------------------------------------------------------------------
    await runCheck(1, 'Unauthenticated GET / redirects 307 -> /login with zero workspace leakage', async () => {
      const res = await fetch(`${BASE_URL}/`, { redirect: 'manual' });
      const body = await res.text();
      assert(res.status === 307, `Expected status 307, got ${res.status}`);
      const location = res.headers.get('location') || '';
      const locUrl = new URL(location, BASE_URL);
      assert(isSameOriginOrLoopback(locUrl, parsedBaseUrl), `Redirect left origin: ${location}`);
      assert(locUrl.pathname === '/login', `Expected redirect to /login, got ${location}`);
      assert(!/alma\s*west/i.test(body), 'Redirect response body leaked "Alma West"');
      assert(!/whop/i.test(body), 'Redirect response body leaked "Whop"');
      return `307 -> ${locUrl.pathname}`;
    });

    // -------------------------------------------------------------------------
    // Assertion 2: GET /login -> 200 + strict security headers + zero private brand names
    // -------------------------------------------------------------------------
    await runCheck(2, 'GET /login returns 200 with security headers & zero private brand leakage', async () => {
      const res = await fetch(`${BASE_URL}/login`, { redirect: 'manual' });
      const html = await res.text();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);

      const xfo = res.headers.get('x-frame-options');
      const xcto = res.headers.get('x-content-type-options');
      const xrt = res.headers.get('x-robots-tag');
      const csp = res.headers.get('content-security-policy');
      const cc = res.headers.get('cache-control');
      const poweredBy = res.headers.get('x-powered-by');

      assert(xfo === 'DENY', `Expected X-Frame-Options: DENY, got ${xfo}`);
      assert(xcto === 'nosniff', `Expected X-Content-Type-Options: nosniff, got ${xcto}`);
      assert(
        xrt === 'noindex, nofollow, noarchive',
        `Expected X-Robots-Tag: noindex, nofollow, noarchive, got ${xrt}`,
      );
      assert(Boolean(csp && csp.includes("frame-ancestors 'none'")), `Missing/weak CSP: ${csp}`);
      assert(
        Boolean(cc && cc.toLowerCase().includes('no-store') && cc.toLowerCase().includes('private')),
        `Expected Cache-Control: no-store, private, got ${cc}`,
      );
      assert(!poweredBy, `Expected no X-Powered-By header, got ${poweredBy}`);

      const almaMatch = html.match(/.{0,40}alma\s*west.{0,40}/i);
      assert(!almaMatch, `Rendered /login HTML leaked "Alma West": ${almaMatch?.[0]}`);
      const whopMatch = html.match(/.{0,40}whop.{0,40}/i);
      assert(!whopMatch, `Rendered /login HTML leaked "Whop": ${whopMatch?.[0]}`);
      return 'headers + zero brand leakage verified';
    });

    // -------------------------------------------------------------------------
    // Assertion 3: Unauthenticated private API endpoints ALL return 401
    // -------------------------------------------------------------------------
    await runCheck(3, 'All unauthenticated private API endpoints return 401', async () => {
      const endpoints = [
        '/api/brands',
        '/api/analytics',
        '/api/whop/sync',
        '/api/meta/sync',
        '/api/agent',
        '/api/whop/webhook',
        '/api/auth/session',
        '/api/assets/logo.png',
      ];
      for (const ep of endpoints) {
        const res = await fetch(`${BASE_URL}${ep}`, { redirect: 'manual' });
        assert(res.status === 401, `Expected 401 on GET ${ep}, got ${res.status}`);
      }
      return `${endpoints.length}/${endpoints.length} returned 401`;
    });

    // -------------------------------------------------------------------------
    // Assertion 4: Private static assets & llms.txt blocked (401), login sky GIF public (200)
    // -------------------------------------------------------------------------
    await runCheck(4, 'Private assets & /llms.txt blocked (401); login sky GIF allowed (200)', async () => {
      const logoRes = await fetch(`${BASE_URL}/assets/alma-west/logo.png`, { redirect: 'manual' });
      assert(logoRes.status === 401, `Expected 401 on /assets/alma-west/logo.png, got ${logoRes.status}`);

      const llmsRes = await fetch(`${BASE_URL}/llms.txt`, { redirect: 'manual' });
      assert(llmsRes.status === 401, `Expected 401 on /llms.txt, got ${llmsRes.status}`);

      const skyRes = await fetch(`${BASE_URL}/assets/sky-light-a.gif`, { redirect: 'manual' });
      assert(skyRes.status === 200, `Expected 200 on /assets/sky-light-a.gif, got ${skyRes.status}`);
      const skyVersionedRes = await fetch(`${BASE_URL}/assets/sky-light-a.gif?v=13`, { redirect: 'manual' });
      assert(skyVersionedRes.status === 200, `Expected 200 on /assets/sky-light-a.gif?v=13, got ${skyVersionedRes.status}`);
      const skyBRes = await fetch(`${BASE_URL}/assets/sky-light-b.gif?v=13`, { redirect: 'manual' });
      assert(skyBRes.status === 200, `Expected 200 on /assets/sky-light-b.gif?v=13, got ${skyBRes.status}`);
      return 'alma-west=401, llms.txt=401, sky-a/b=200';
    });

    // -------------------------------------------------------------------------
    // Assertion 5: Wrong email + right password -> 401 with exact anti-enumeration error
    // -------------------------------------------------------------------------
    const EXPECTED_AUTH_ERROR = 'E-mail ou senha inválidos.';
    await runCheck(5, 'POST /api/auth/login wrong email + right password -> 401 exact error', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': randomTestIp(101),
        },
        body: JSON.stringify({ email: QA_WRONG_EMAIL, password: QA_PASSWORD }),
      });
      const json = await res.json();
      assert(res.status === 401, `Expected 401, got ${res.status}`);
      assert(json.ok === false, `Expected ok: false, got ${JSON.stringify(json)}`);
      assert(
        json.error === EXPECTED_AUTH_ERROR,
        `Expected exact error "${EXPECTED_AUTH_ERROR}", got "${json.error}"`,
      );
      return `401 "${json.error}"`;
    });

    // -------------------------------------------------------------------------
    // Assertion 6: Right email + wrong password -> 401 with exact SAME error
    // -------------------------------------------------------------------------
    await runCheck(6, 'POST /api/auth/login right email + wrong password -> 401 identical error', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': randomTestIp(102),
        },
        body: JSON.stringify({ email: QA_EMAIL, password: QA_WRONG_PASSWORD }),
      });
      const json = await res.json();
      assert(res.status === 401, `Expected 401, got ${res.status}`);
      assert(json.ok === false, `Expected ok: false, got ${JSON.stringify(json)}`);
      assert(
        json.error === EXPECTED_AUTH_ERROR,
        `Expected exact error "${EXPECTED_AUTH_ERROR}", got "${json.error}"`,
      );
      return `401 "${json.error}"`;
    });

    // -------------------------------------------------------------------------
    // Assertion 7: Cross-origin CSRF test -> 403
    // -------------------------------------------------------------------------
    await runCheck(7, 'Cross-origin CSRF POST /api/auth/login -> 403', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
          'X-Forwarded-For': randomTestIp(103),
        },
        body: JSON.stringify({ email: QA_EMAIL, password: QA_PASSWORD }),
      });
      assert(res.status === 403, `Expected 403, got ${res.status}`);
      return '403 Forbidden';
    });

    // -------------------------------------------------------------------------
    // Assertion 8: Brute-force rate limit (5 failed logins -> 429 + Retry-After + retryAfterSeconds)
    // -------------------------------------------------------------------------
    await runCheck(8, 'Brute-force rate limit triggers 429 with Retry-After & retryAfterSeconds', async () => {
      const bruteIp = randomTestIp(104);
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const res = await fetch(`${BASE_URL}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: BASE_URL,
            'X-Forwarded-For': bruteIp,
          },
          body: JSON.stringify({ email: QA_EMAIL, password: QA_WRONG_PASSWORD }),
        });
        if (attempt < 5) {
          assert(res.status === 401, `Attempt ${attempt} expected 401, got ${res.status}`);
        } else {
          assert(
            res.status === 401 || res.status === 429,
            `Attempt 5 expected 401 or 429, got ${res.status}`,
          );
        }
      }

      // Next attempt must definitely be rate-limited (429)
      const lockedRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': bruteIp,
        },
        body: JSON.stringify({ email: QA_EMAIL, password: QA_PASSWORD }),
      });
      const lockedJson = await lockedRes.json();
      const retryAfterHeader = lockedRes.headers.get('retry-after');
      const retryAfterNum = Number(retryAfterHeader);

      assert(lockedRes.status === 429, `Expected 429 after 5 failures, got ${lockedRes.status}`);
      assert(
        Number.isFinite(retryAfterNum) && retryAfterNum > 0,
        `Expected positive Retry-After header, got "${retryAfterHeader}"`,
      );
      assert(
        typeof lockedJson.retryAfterSeconds === 'number' && lockedJson.retryAfterSeconds > 0,
        `Expected retryAfterSeconds > 0, got ${JSON.stringify(lockedJson)}`,
      );
      return `429 Retry-After=${retryAfterNum}s (ip=${bruteIp})`;
    });

    // -------------------------------------------------------------------------
    // Assertion 9: Valid login (fresh IP) -> 200, ok: true, strict Set-Cookie flags (+ HTTPS __Host- check)
    // -------------------------------------------------------------------------
    let activeCookieHeader = '';
    let activeCookieName = '';
    let activeCookieValue = '';

    await runCheck(9, 'Valid login returns 200 + strict Set-Cookie (HttpOnly, SameSite=Lax, Path=/, HTTPS __Host-+Secure)', async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': randomTestIp(105),
        },
        body: JSON.stringify({
          email: QA_EMAIL,
          password: QA_PASSWORD,
          rememberMe: false,
        }),
      });
      const json = await res.json();
      assert(res.status === 200, `Expected 200, got ${res.status} (${JSON.stringify(json)})`);
      assert(json.ok === true, `Expected ok: true, got ${JSON.stringify(json)}`);

      const setCookies = getSetCookies(res);
      const found = extractCookiePair(setCookies, ['__Host-jvrg_session', 'jvrg_session']);
      assert(Boolean(found), `Session Set-Cookie missing: ${JSON.stringify(setCookies)}`);
      assert(found.header.includes('HttpOnly'), `Missing HttpOnly in ${found.header}`);
      assert(found.header.includes('SameSite=Lax'), `Missing SameSite=Lax in ${found.header}`);
      assert(found.header.includes('Path=/'), `Missing Path=/ in ${found.header}`);

      activeCookieName = found.name;
      activeCookieValue = found.value;
      activeCookieHeader = `${found.name}=${found.value}`;

      // Also verify HTTPS proxy headers yield __Host-jvrg_session + Secure
      const httpsRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: `https://${parsedBaseUrl.host}`,
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-Host': parsedBaseUrl.host,
          'X-Forwarded-For': randomTestIp(106),
        },
        body: JSON.stringify({
          email: QA_EMAIL,
          password: QA_PASSWORD,
          rememberMe: true,
        }),
      });
      assert(httpsRes.status === 200, `HTTPS forwarded login expected 200, got ${httpsRes.status}`);
      const httpsCookies = getSetCookies(httpsRes);
      const hostCookie = extractCookiePair(httpsCookies, ['__Host-jvrg_session']);
      assert(Boolean(hostCookie), `Expected __Host-jvrg_session over HTTPS, got ${JSON.stringify(httpsCookies)}`);
      assert(hostCookie.header.includes('Secure'), `Expected Secure flag in ${hostCookie.header}`);
      assert(hostCookie.header.includes('HttpOnly'), `Expected HttpOnly in ${hostCookie.header}`);
      assert(hostCookie.header.includes('SameSite=Lax'), `Expected SameSite=Lax in ${hostCookie.header}`);
      assert(hostCookie.header.includes('Path=/'), `Expected Path=/ in ${hostCookie.header}`);
      assert(!/;\s*Domain=/i.test(hostCookie.header), `__Host- cookie must NOT set Domain attribute: ${hostCookie.header}`);

      // Revoke the auxiliary HTTPS test session right away
      await fetch(`${BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          Cookie: `${hostCookie.name}=${hostCookie.value}`,
        },
        body: JSON.stringify({ allDevices: false }),
      });

      return `dev=${found.name}, https=__Host-jvrg_session+Secure`;
    });

    // -------------------------------------------------------------------------
    // Assertion 10: Authenticated GET /, /api/brands, /api/auth/session -> 200; GET /login -> 307 -> /
    // -------------------------------------------------------------------------
    await runCheck(10, 'Authenticated GET /, /api/brands, /api/auth/session -> 200; GET /login -> 307 /', async () => {
      assert(activeCookieHeader.length > 0, 'No active session cookie from step 9');

      const homeRes = await fetch(`${BASE_URL}/`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(homeRes.status === 200, `Authenticated GET / expected 200, got ${homeRes.status}`);

      const brandsRes = await fetch(`${BASE_URL}/api/brands`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(brandsRes.status === 200, `Authenticated GET /api/brands expected 200, got ${brandsRes.status}`);
      const brandsJson = await brandsRes.json();
      assert(Array.isArray(brandsJson.brands), 'GET /api/brands missing brands array');

      // Also verify cross-origin mutation CSRF protection on authenticated /api/brands
      const csrfBrandsRes = await fetch(`${BASE_URL}/api/brands`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
          Cookie: activeCookieHeader,
        },
        body: JSON.stringify({ action: 'setDataMode', dataMode: 'preview' }),
      });
      assert(csrfBrandsRes.status === 403, `Cross-origin PATCH /api/brands expected 403, got ${csrfBrandsRes.status}`);

      const sessionRes = await fetch(`${BASE_URL}/api/auth/session`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(sessionRes.status === 200, `Authenticated GET /api/auth/session expected 200, got ${sessionRes.status}`);
      const sessionJson = await sessionRes.json();
      assert(sessionJson.authenticated === true && sessionJson.session?.sid, 'Invalid /api/auth/session payload');

      const loginRes = await fetch(`${BASE_URL}/login`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(loginRes.status === 307, `Authenticated GET /login expected 307, got ${loginRes.status}`);
      const loginLoc = new URL(loginRes.headers.get('location') || '', BASE_URL);
      assert(
        isSameOriginOrLoopback(loginLoc, parsedBaseUrl) && loginLoc.pathname === '/',
        `Expected redirect to /, got ${loginLoc.href}`,
      );

      return `brands=${brandsJson.brands.length}, csrf-patch=403, login->307 /`;
    });

    // -------------------------------------------------------------------------
    // Assertion 11: Open-redirect protection never redirects off-origin
    // -------------------------------------------------------------------------
    await runCheck(11, 'Open-redirect probes (?next=//evil.example & https://evil.example) stay on-origin', async () => {
      const unauthHome = await fetch(`${BASE_URL}/?next=//evil.example`, { redirect: 'manual' });
      assert(unauthHome.status === 307, `Expected 307, got ${unauthHome.status}`);
      const unauthLoc = new URL(unauthHome.headers.get('location') || '', BASE_URL);
      assert(isSameOriginOrLoopback(unauthLoc, parsedBaseUrl), `Unauthenticated redirect escaped origin: ${unauthLoc.href}`);
      assert(!unauthLoc.href.includes('evil.example'), `Redirect preserved evil.example: ${unauthLoc.href}`);

      const unauthLoginEvil = await fetch(`${BASE_URL}/login?next=https://evil.example`, {
        redirect: 'manual',
      });
      assert(unauthLoginEvil.status === 200, `Expected 200 on unauth /login?next=..., got ${unauthLoginEvil.status}`);
      const loginHtml = await unauthLoginEvil.text();
      assert(
        loginHtml.includes('\\"nextPath\\":\\"/\\"') || loginHtml.includes('"nextPath":"/"'),
        'LoginScreen did not receive sanitized nextPath="/" for ?next=https://evil.example',
      );
      assert(
        !loginHtml.includes('\\"nextPath\\":\\"https://evil.example') &&
          !loginHtml.includes('"nextPath":"https://evil.example'),
        'LoginScreen received unsanitized evil nextPath',
      );

      const authLoginEvil1 = await fetch(`${BASE_URL}/login?next=https://evil.example`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(authLoginEvil1.status === 307, `Expected 307 on auth /login?next=https://..., got ${authLoginEvil1.status}`);
      const loc1 = new URL(authLoginEvil1.headers.get('location') || '', BASE_URL);
      assert(isSameOriginOrLoopback(loc1, parsedBaseUrl) && loc1.pathname === '/', `Redirect escaped: ${loc1.href}`);

      const authLoginEvil2 = await fetch(`${BASE_URL}/login?next=//evil.example`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(authLoginEvil2.status === 307, `Expected 307 on auth /login?next=//..., got ${authLoginEvil2.status}`);
      const loc2 = new URL(authLoginEvil2.headers.get('location') || '', BASE_URL);
      assert(isSameOriginOrLoopback(loc2, parsedBaseUrl) && loc2.pathname === '/', `Redirect escaped: ${loc2.href}`);

      return 'all 4 open-redirect probes sanitized to / and kept on-origin';
    });

    // -------------------------------------------------------------------------
    // Assertion 12: Cookie tampering (1-char flip) -> 401
    // -------------------------------------------------------------------------
    await runCheck(12, 'Tampered session cookie (1 char flipped) rejected with 401', async () => {
      const tamperedValue = flipLastChar(activeCookieValue);
      const res = await fetch(`${BASE_URL}/api/brands`, {
        redirect: 'manual',
        headers: { Cookie: `${activeCookieName}=${tamperedValue}` },
      });
      assert(res.status === 401, `Expected 401 with tampered cookie, got ${res.status}`);
      return '401 Unauthorized';
    });

    // -------------------------------------------------------------------------
    // Assertion 13: Logout + server-side revocation (single session + allDevices + no /login loop)
    // -------------------------------------------------------------------------
    await runCheck(13, 'POST /api/auth/logout revokes session server-side (single + allDevices + no /login loop)', async () => {
      const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          Cookie: activeCookieHeader,
        },
        body: JSON.stringify({ allDevices: false }),
      });
      assert(logoutRes.status === 200, `Expected 200 on logout, got ${logoutRes.status}`);

      const replayBrands = await fetch(`${BASE_URL}/api/brands`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(
        replayBrands.status === 401,
        `Replayed cookie on GET /api/brands expected 401, got ${replayBrands.status}`,
      );

      const replaySession = await fetch(`${BASE_URL}/api/auth/session`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(
        replaySession.status === 401,
        `Replayed cookie on GET /api/auth/session expected 401, got ${replaySession.status}`,
      );

      // Revoked cookie visiting /login must render 200 (never 307 redirect loop back to /)
      const replayLogin = await fetch(`${BASE_URL}/login`, {
        redirect: 'manual',
        headers: { Cookie: activeCookieHeader },
      });
      assert(
        replayLogin.status === 200,
        `Revoked cookie on GET /login expected 200 (no redirect loop), got ${replayLogin.status}`,
      );

      // Verify allDevices: true epoch bump revokes another concurrent session
      const loginA = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': randomTestIp(107),
        },
        body: JSON.stringify({ email: QA_EMAIL, password: QA_PASSWORD }),
      });
      const loginB = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          'X-Forwarded-For': randomTestIp(108),
        },
        body: JSON.stringify({ email: QA_EMAIL, password: QA_PASSWORD }),
      });
      const cookieA = extractCookiePair(getSetCookies(loginA), ['__Host-jvrg_session', 'jvrg_session']);
      const cookieB = extractCookiePair(getSetCookies(loginB), ['__Host-jvrg_session', 'jvrg_session']);
      assert(Boolean(cookieA && cookieB), 'Failed to establish two concurrent sessions for allDevices test');

      const logoutAllRes = await fetch(`${BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: BASE_URL,
          Cookie: `${cookieA.name}=${cookieA.value}`,
        },
        body: JSON.stringify({ allDevices: true }),
      });
      assert(logoutAllRes.status === 200, `Expected 200 on allDevices logout, got ${logoutAllRes.status}`);

      const replayB = await fetch(`${BASE_URL}/api/auth/session`, {
        redirect: 'manual',
        headers: { Cookie: `${cookieB.name}=${cookieB.value}` },
      });
      assert(
        replayB.status === 401,
        `Session B should be revoked after allDevices logout, got ${replayB.status}`,
      );

      return 'single-session + allDevices epoch revocation + /login non-loop verified';
    });

    // -------------------------------------------------------------------------
    // Assertion 14: External integrations preserved (traffic pixel, /api/agent Bearer, Whop POST webhook)
    // -------------------------------------------------------------------------
    await runCheck(14, 'External integrations preserved (traffic script, /api/agent key, Whop POST webhook)', async () => {
      // 14a: Traffic tracking script
      const scriptRes = await fetch(`${BASE_URL}/api/traffic/track?format=script&brandId=alma-west`, {
        redirect: 'manual',
      });
      assert(scriptRes.status === 200, `Traffic script expected 200, got ${scriptRes.status}`);
      const scriptCt = scriptRes.headers.get('content-type') || '';
      const scriptBody = await scriptRes.text();
      assert(
        scriptCt.includes('javascript'),
        `Expected JS content-type for traffic script, got ${scriptCt}`,
      );
      assert(scriptBody.includes('pageview'), 'Traffic script body did not contain tracking snippet');

      // 14b: /api/agent with wrong key -> 401; with valid Bearer key -> 200/400 (not 401)
      const wrongAgentRes = await fetch(`${BASE_URL}/api/agent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid-agent-key-0000',
        },
        body: JSON.stringify({ action: 'unknown_test_action' }),
      });
      assert(wrongAgentRes.status === 401, `Wrong AGENT_API_KEY expected 401, got ${wrongAgentRes.status}`);

      if (secrets.AGENT_API_KEY) {
        const getAgentRes = await fetch(`${BASE_URL}/api/agent`, {
          headers: { Authorization: `Bearer ${secrets.AGENT_API_KEY}` },
        });
        assert(getAgentRes.status === 200, `Valid Bearer GET /api/agent expected 200, got ${getAgentRes.status}`);

        const postAgentRes = await fetch(`${BASE_URL}/api/agent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secrets.AGENT_API_KEY}`,
          },
          body: JSON.stringify({ action: 'qa_nonexistent_probe' }),
        });
        assert(
          postAgentRes.status === 400 || postAgentRes.status === 200,
          `Valid Bearer POST /api/agent expected 200/400 (not 401), got ${postAgentRes.status}`,
        );
      }

      // 14c: POST /api/whop/webhook is NOT blocked by cookie middleware
      const webhookRes = await fetch(`${BASE_URL}/api/whop/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '',
      });
      assert(
        webhookRes.status === 400,
        `POST /api/whop/webhook with empty body should reach handler (400), got ${webhookRes.status}`,
      );

      return 'traffic=200 JS, agent-key=200/400, bad-key=401, whop-webhook=400 (unblocked)';
    });
  } finally {
    await stopLocalServer(serverProc);

    // Clean up temporary local secrets state created during QA run
    if (!noSpawn) {
      if (hadExistingSecretsFile && existingSecretsBackup !== null) {
        fs.writeFileSync(LOCAL_SECRETS_PATH, existingSecretsBackup);
      } else if (fs.existsSync(LOCAL_SECRETS_PATH)) {
        fs.unlinkSync(LOCAL_SECRETS_PATH);
      }
    }

    if (failedCount > 0 && serverLogs.length > 0) {
      console.error('\n--- Managed Server Logs (tail) ---');
      console.error(serverLogs.join('').slice(-2000));
    }
  }

  console.log(`\n=== Summary: ${passedCount} passed, ${failedCount} failed ===`);
  if (failedCount > 0) {
    for (const f of failures) {
      console.error(`  - #${f.id} ${f.label}: ${f.reason}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal error running security QA suite:', err);
  process.exitCode = 1;
});
