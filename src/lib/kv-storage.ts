import { promises as fs } from 'fs';
import path from 'path';
import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface CloudflareKvLike {
  get(key: string, type?: 'text'): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const LOCAL_SECRETS_FILE = path.join(process.cwd(), 'data', '.secrets.json');

/**
 * Resolves the `JVRG_KV` Cloudflare Workers KV binding when running on
 * Cloudflare Workers (`@opennextjs/cloudflare`). Returns `null` cleanly during
 * local `next dev` / `next start` or static build time so stores fall back to
 * local `data/*.json` files automatically.
 */
export async function getCloudflareKvBinding(): Promise<CloudflareKvLike | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx?.env as unknown as Record<string, unknown> | undefined;
    const kv = env?.JVRG_KV as CloudflareKvLike | undefined;
    if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
      return kv;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Reads a runtime secret/env var from Cloudflare Worker `env` first, then
 * falls back to `process.env`. Safe both on Cloudflare Workers and Node.js.
 */
export async function getRuntimeEnvVar(name: string): Promise<string | undefined> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx?.env as unknown as Record<string, unknown> | undefined;
    const cfVal = env?.[name];
    if (typeof cfVal === 'string' && cfVal.trim().length > 0) {
      return cfVal.trim();
    }
  } catch {
    // Fallback to process.env below
  }
  const nodeVal = process.env[name];
  return typeof nodeVal === 'string' && nodeVal.trim().length > 0
    ? nodeVal.trim()
    : undefined;
}

async function readLocalSecretsMap(): Promise<Record<string, unknown>> {
  try {
    const raw = await fs.readFile(LOCAL_SECRETS_FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // No local secrets file yet
  }
  return {};
}

async function writeLocalSecretsMap(map: Record<string, unknown>): Promise<void> {
  try {
    await fs.mkdir(path.dirname(LOCAL_SECRETS_FILE), { recursive: true });
    await fs.writeFile(LOCAL_SECRETS_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // Ignore read-only filesystem errors
  }
}

/**
 * Persists server-only integration credentials in Cloudflare Workers KV
 * (`JVRG_KV`) when deployed, or in git-ignored `data/.secrets.json` locally.
 * Credentials are NEVER returned to clients or written to `workspace.json`.
 */
export async function readPersistedSecret<T>(key: string): Promise<T | null> {
  const kv = await getCloudflareKvBinding();
  if (kv) {
    try {
      const raw = await kv.get(key, 'text');
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  const map = await readLocalSecretsMap();
  return (map[key] as T | undefined) ?? null;
}

export async function writePersistedSecret<T>(key: string, value: T): Promise<void> {
  const kv = await getCloudflareKvBinding();
  if (kv) {
    await kv.put(key, JSON.stringify(value));
    return;
  }

  const map = await readLocalSecretsMap();
  map[key] = value;
  await writeLocalSecretsMap(map);
}

export async function deletePersistedSecret(key: string): Promise<void> {
  const kv = await getCloudflareKvBinding();
  if (kv) {
    await kv.delete(key);
    return;
  }

  const map = await readLocalSecretsMap();
  delete map[key];
  await writeLocalSecretsMap(map);
}
