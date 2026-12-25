import { promises as fs } from 'fs';
import path from 'path';
import { INITIAL_WORKSPACE } from '@/data/initial-brands';
import { getCloudflareKvBinding } from '@/lib/kv-storage';
import type { WorkspaceData } from '@/lib/types';

const DATA_DIR_NAME = 'data';
const WORKSPACE_FILE_NAME = 'workspace.json';
const KV_WORKSPACE_KEY = 'workspace:v1';

let operationQueue: Promise<void> = Promise.resolve();

export function getWorkspaceDirPath(): string {
  return path.join(process.cwd(), DATA_DIR_NAME);
}

export function getWorkspaceFilePath(): string {
  return path.join(getWorkspaceDirPath(), WORKSPACE_FILE_NAME);
}

export function cloneInitialWorkspace(): WorkspaceData {
  return structuredClone(INITIAL_WORKSPACE);
}

function isValidWorkspaceData(candidate: unknown): candidate is WorkspaceData {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }

  const record = candidate as Record<string, unknown>;
  if (!Array.isArray(record.brands) || record.brands.length === 0) {
    return false;
  }
  if (typeof record.activeBrandId !== 'string' || record.activeBrandId.trim().length === 0) {
    return false;
  }
  if (record.dataMode !== 'live' && record.dataMode !== 'preview') {
    return false;
  }
  if (!Array.isArray(record.whopOrders)) {
    return false;
  }
  if (!record.whopStatus || typeof record.whopStatus !== 'object') {
    return false;
  }

  const whopStatus = record.whopStatus as Record<string, unknown>;
  if (typeof whopStatus.connected !== 'boolean') {
    return false;
  }
  if (whopStatus.mode !== 'live' && whopStatus.mode !== 'preview') {
    return false;
  }
  if (
    whopStatus.source !== 'env' &&
    whopStatus.source !== 'runtime' &&
    whopStatus.source !== 'none'
  ) {
    return false;
  }

  return true;
}

async function writeWorkspaceUnsafe(data: WorkspaceData): Promise<WorkspaceData> {
  const stamped: WorkspaceData = {
    ...data,
    updatedAt: new Date().toISOString(),
  };

  const payload = JSON.stringify(stamped, null, 2);

  // When running on Cloudflare Workers, persist directly to Workers KV (`JVRG_KV`)
  const kv = await getCloudflareKvBinding();
  if (kv) {
    await kv.put(KV_WORKSPACE_KEY, payload);
    return stamped;
  }

  const dirPath = getWorkspaceDirPath();
  const filePath = getWorkspaceFilePath();

  await fs.mkdir(dirPath, { recursive: true });

  const tmpName = `${WORKSPACE_FILE_NAME}.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 8)}.tmp`;
  const tmpPath = path.join(dirPath, tmpName);

  try {
    await fs.writeFile(tmpPath, payload, 'utf8');
    try {
      await fs.rename(tmpPath, filePath);
    } catch {
      // Fallback for transient Windows file lock during atomic rename
      await fs.writeFile(filePath, payload, 'utf8');
      await fs.unlink(tmpPath).catch(() => undefined);
    }
  } catch (error) {
    await fs.unlink(tmpPath).catch(() => undefined);
    throw error;
  }

  return stamped;
}

async function readWorkspaceUnsafe(): Promise<WorkspaceData> {
  let raw: string | null = null;

  const kv = await getCloudflareKvBinding();
  if (kv) {
    raw = await kv.get(KV_WORKSPACE_KEY, 'text').catch(() => null);
  } else {
    const filePath = getWorkspaceFilePath();
    raw = await fs.readFile(filePath, 'utf8').catch(() => null);
  }

  try {
    if (raw) {
      const parsed: unknown = JSON.parse(raw);

      if (isValidWorkspaceData(parsed)) {
        let needsPersist = false;

        // Ensure activeBrandId points to an existing brand
        const hasActive = parsed.brands.some((brand) => brand.id === parsed.activeBrandId);
        if (!hasActive) {
          parsed.activeBrandId = parsed.brands[0].id;
          needsPersist = true;
        }

        // Backfill v4 logoImage & v8 default URLs for Alma West on older persisted stores
        for (const brand of parsed.brands) {
          if (brand.id === 'alma-west') {
            if (!brand.logoImage) {
              brand.logoImage = '/api/assets/logo.png';
              needsPersist = true;
            }
            if (!brand.siteUrl) {
              brand.siteUrl = 'https://almawest.whop.site';
              needsPersist = true;
            }
            if (!brand.whopProductUrl || brand.whopProductUrl === 'https://whop.com') {
              brand.whopProductUrl = 'https://whop.com/alma-west';
              needsPersist = true;
            }
            if (!brand.instagramUrl) {
              brand.instagramUrl = 'https://instagram.com/almawestboots';
              needsPersist = true;
            }
            if (!brand.facebookUrl) {
              brand.facebookUrl = 'https://facebook.com/almawestboots';
              needsPersist = true;
            }
          }
        }

        if (needsPersist) {
          return writeWorkspaceUnsafe(parsed).catch(() => parsed);
        }

        return parsed;
      }
    }
  } catch {
    // Missing or unreadable JSON: fall through and re-seed from INITIAL_WORKSPACE
  }

  const seeded = cloneInitialWorkspace();
  return writeWorkspaceUnsafe(seeded).catch(() => seeded);
}

/**
 * Serializes read-modify-write sequences in-process to prevent concurrent
 * PATCH/POST/sync requests from clobbering `data/workspace.json`.
 */
export function withWorkspaceLock<T>(task: () => Promise<T>): Promise<T> {
  const previous = operationQueue;
  let release!: () => void;

  operationQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  return previous
    .catch(() => undefined)
    .then(async () => {
      try {
        return await task();
      } finally {
        release();
      }
    });
}

export async function readWorkspace(): Promise<WorkspaceData> {
  return withWorkspaceLock(() => readWorkspaceUnsafe());
}

export async function writeWorkspace(data: WorkspaceData): Promise<WorkspaceData> {
  return withWorkspaceLock(() => writeWorkspaceUnsafe(data));
}

export async function resetWorkspace(): Promise<WorkspaceData> {
  return withWorkspaceLock(() => writeWorkspaceUnsafe(cloneInitialWorkspace()));
}

export async function mutateWorkspace<T>(
  mutator: (workspace: WorkspaceData) => Promise<{ workspace: WorkspaceData; result: T; persist?: boolean }> | { workspace: WorkspaceData; result: T; persist?: boolean },
): Promise<{ workspace: WorkspaceData; result: T }> {
  return withWorkspaceLock(async () => {
    const current = await readWorkspaceUnsafe();
    const { workspace: next, result, persist = true } = await mutator(current);
    const finalWorkspace = persist ? await writeWorkspaceUnsafe(next) : next;
    return { workspace: finalWorkspace, result };
  });
}
