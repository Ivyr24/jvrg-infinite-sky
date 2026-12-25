import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface CloudflareKvLike {
  get(key: string, type?: 'text'): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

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
