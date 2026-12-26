#!/usr/bin/env node
/**
 * Generates Cloudflare-native authentication secrets for JVRG Infinite Sky
 * using standard Web Crypto (`globalThis.crypto.subtle`) with the exact same
 * hash formats as `src/lib/auth-crypto.ts`.
 *
 * Usage:
 *   npm run auth:hash
 *   node scripts/generate-auth-secrets.mjs --email "owner@example.com" --password "YourStrongPassword!"
 *   node scripts/generate-auth-secrets.mjs --email "owner@example.com" --password "YourStrongPassword!" --json
 */

import readline from 'node:readline/promises';
import { stdin as input, stdout as output, stderr } from 'node:process';

const PBKDF2_ITERATIONS = 100_000;
const textEncoder = new TextEncoder();

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function sha256Hex(value) {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    textEncoder.encode(value)
  );
  return bytesToHex(new Uint8Array(digest));
}

async function hashEmail(email) {
  const normalized = email.trim().toLowerCase();
  const saltHex = randomHex(16);
  const digest = await sha256Hex(`${saltHex}:${normalized}`);
  return `v1:${saltHex}:${digest}`;
}

async function hashPassword(password) {
  const saltHex = randomHex(16);
  const saltBytes = hexToBytes(saltHex);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256
  );
  const dkHex = bytesToHex(new Uint8Array(derived));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltHex}$${dkHex}`;
}

function parseArgs(argv) {
  const result = {
    email: '',
    password: '',
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      result.json = true;
    } else if (arg === '--help' || arg === '-h') {
      result.help = true;
    } else if (arg === '--email' && i + 1 < argv.length) {
      result.email = argv[++i];
    } else if (arg.startsWith('--email=')) {
      result.email = arg.slice('--email='.length);
    } else if (arg === '--password' && i + 1 < argv.length) {
      result.password = argv[++i];
    } else if (arg.startsWith('--password=')) {
      result.password = arg.slice('--password='.length);
    }
  }

  return result;
}

async function promptMissing(args) {
  if (args.email && args.password) {
    return { email: args.email, password: args.password };
  }

  const rl = readline.createInterface({ input, output: stderr });
  try {
    let email = args.email;
    let password = args.password;

    if (!email) {
      email = (await rl.question('Owner email: ')).trim();
    }
    if (!password) {
      password = await rl.question('Owner password: ');
    }
    return { email, password };
  } finally {
    rl.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    output.write(
      [
        'JVRG Infinite Sky — Auth Secret Generator (Web Crypto)',
        '',
        'Usage:',
        '  node scripts/generate-auth-secrets.mjs [--email "<email>"] [--password "<password>"] [--json]',
        '',
        'Options:',
        '  --email     Owner login email address',
        '  --password  Owner login password',
        '  --json      Output machine-readable JSON only',
        '  -h, --help  Show this help message',
        '',
      ].join('\n')
    );
    return;
  }

  const { email, password } = await promptMissing(args);

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    stderr.write('Error: a valid --email address is required.\n');
    process.exitCode = 1;
    return;
  }

  if (!password || password.length === 0) {
    stderr.write('Error: a non-empty --password is required.\n');
    process.exitCode = 1;
    return;
  }

  const [emailHash, passwordHash] = await Promise.all([
    hashEmail(normalizedEmail),
    hashPassword(password),
  ]);

  const secrets = {
    AUTH_OWNER_EMAIL_HASH: emailHash,
    AUTH_PASSWORD_HASH: passwordHash,
    AUTH_SESSION_SECRET: randomHex(32),
    AGENT_API_KEY: randomHex(32),
  };

  if (args.json) {
    output.write(`${JSON.stringify(secrets, null, 2)}\n`);
    return;
  }

  output.write(
    [
      '# Add to local .env.local (never commit to Git):',
      `AUTH_OWNER_EMAIL_HASH=${secrets.AUTH_OWNER_EMAIL_HASH}`,
      `AUTH_PASSWORD_HASH=${secrets.AUTH_PASSWORD_HASH}`,
      `AUTH_SESSION_SECRET=${secrets.AUTH_SESSION_SECRET}`,
      `AGENT_API_KEY=${secrets.AGENT_API_KEY}`,
      '',
      '# Or configure directly on Cloudflare Workers:',
      'npx wrangler secret put AUTH_OWNER_EMAIL_HASH',
      'npx wrangler secret put AUTH_PASSWORD_HASH',
      'npx wrangler secret put AUTH_SESSION_SECRET',
      'npx wrangler secret put AGENT_API_KEY',
      '',
    ].join('\n')
  );
}

main().catch((err) => {
  stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
