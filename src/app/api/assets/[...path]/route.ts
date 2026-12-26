import { createReadStream, promises as fs } from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/auth-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function getAllowedRoots(): string[] {
  const configuredDir = process.env.ALMA_WEST_ASSETS_DIR?.trim();
  const root1 = configuredDir
    ? path.resolve(configuredDir)
    : path.resolve(process.cwd(), '..', 'Alma West - Quadro', 'dist');
  const root2 = path.resolve(process.cwd(), '..', 'Alma West');

  return root1.toLowerCase() === root2.toLowerCase() ? [root1] : [root1, root2];
}

function isSafeSegment(rawSegment: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return null;
  }

  for (const candidate of [rawSegment, decoded]) {
    if (
      candidate.length === 0 ||
      candidate === '.' ||
      candidate === '..' ||
      candidate.includes('..') ||
      candidate.includes('\0') ||
      candidate.includes('\\') ||
      candidate.includes('/') ||
      candidate.includes(':') ||
      /[\x00-\x1f]/.test(candidate)
    ) {
      return null;
    }
  }

  return decoded;
}

function isPathWithinRoot(resolvedTarget: string, resolvedRoot: string): boolean {
  const rootWithSep = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : `${resolvedRoot}${path.sep}`;

  if (process.platform === 'win32') {
    return resolvedTarget.toLowerCase().startsWith(rootWithSep.toLowerCase());
  }
  return resolvedTarget.startsWith(rootWithSep);
}

interface ResolvedAsset {
  filePath: string;
  size: number;
  contentType: string;
  etag: string;
}

type AssetLookupResult =
  | { kind: 'ok'; asset: ResolvedAsset }
  | { kind: 'invalid' }
  | { kind: 'not_found' };

async function resolveSafeAsset(rawSegments: string[] | undefined): Promise<AssetLookupResult> {
  if (!Array.isArray(rawSegments) || rawSegments.length === 0) {
    return { kind: 'invalid' };
  }

  const safeSegments: string[] = [];
  for (const segment of rawSegments) {
    if (typeof segment !== 'string') {
      return { kind: 'invalid' };
    }
    const decoded = isSafeSegment(segment);
    if (decoded === null) {
      return { kind: 'invalid' };
    }
    safeSegments.push(decoded);
  }

  const relPath = path.join(...safeSegments);
  if (path.isAbsolute(relPath)) {
    return { kind: 'invalid' };
  }

  const roots = getAllowedRoots();

  for (const root of roots) {
    const resolvedRoot = path.resolve(root);
    const resolvedTarget = path.resolve(resolvedRoot, relPath);

    if (!isPathWithinRoot(resolvedTarget, resolvedRoot)) {
      return { kind: 'invalid' };
    }

    try {
      const stat = await fs.stat(resolvedTarget);
      if (!stat.isFile()) {
        continue;
      }

      // Guard against symlinks escaping the allowed root
      const [realRoot, realTarget] = await Promise.all([
        fs.realpath(resolvedRoot),
        fs.realpath(resolvedTarget),
      ]);
      if (!isPathWithinRoot(realTarget, realRoot)) {
        return { kind: 'invalid' };
      }

      const ext = path.extname(realTarget).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;

      return {
        kind: 'ok',
        asset: {
          filePath: realTarget,
          size: stat.size,
          contentType,
          etag,
        },
      };
    } catch {
      // Try next allowed root
      continue;
    }
  }

  return { kind: 'not_found' };
}

interface ByteRange {
  start: number;
  end: number;
}

function parseRangeHeader(
  rangeHeader: string,
  fileSize: number,
): { kind: 'valid'; range: ByteRange } | { kind: 'unsatisfiable' } {
  const normalized = rangeHeader.trim();
  if (!normalized.toLowerCase().startsWith('bytes=')) {
    return { kind: 'unsatisfiable' };
  }

  const spec = normalized.slice('bytes='.length).split(',')[0]?.trim() ?? '';
  const dashIndex = spec.indexOf('-');
  if (dashIndex === -1 || fileSize <= 0) {
    return { kind: 'unsatisfiable' };
  }

  const startStr = spec.slice(0, dashIndex).trim();
  const endStr = spec.slice(dashIndex + 1).trim();

  if (startStr === '' && endStr === '') {
    return { kind: 'unsatisfiable' };
  }

  let start: number;
  let end: number;

  if (startStr === '') {
    // Suffix byte range: bytes=-500
    const suffixLength = Number(endStr);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) {
      return { kind: 'unsatisfiable' };
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(startStr);
    if (!Number.isInteger(start) || start < 0 || start >= fileSize) {
      return { kind: 'unsatisfiable' };
    }
    if (endStr === '') {
      end = fileSize - 1;
    } else {
      end = Number(endStr);
      if (!Number.isInteger(end) || end < start) {
        return { kind: 'unsatisfiable' };
      }
      end = Math.min(end, fileSize - 1);
    }
  }

  return { kind: 'valid', range: { start, end } };
}

function createFileWebStream(
  filePath: string,
  options?: { start?: number; end?: number },
): ReadableStream<Uint8Array> {
  const nodeStream = createReadStream(filePath, options);
  let settled = false;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on('data', (chunk: string | Buffer) => {
        if (settled) return;
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        controller.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
        if (controller.desiredSize !== null && controller.desiredSize <= 0) {
          nodeStream.pause();
        }
      });
      nodeStream.on('end', () => {
        if (settled) return;
        settled = true;
        controller.close();
      });
      nodeStream.on('error', (err) => {
        if (settled) return;
        settled = true;
        controller.error(err);
      });
    },
    pull() {
      if (!settled) {
        nodeStream.resume();
      }
    },
    cancel() {
      settled = true;
      nodeStream.destroy();
    },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { path: rawSegments } = await context.params;
  const lookup = await resolveSafeAsset(rawSegments);

  if (lookup.kind === 'invalid') {
    return NextResponse.json({ error: 'Caminho de arquivo inválido.' }, { status: 400 });
  }
  if (lookup.kind === 'not_found') {
    // On Cloudflare Workers (where local sibling directories are unavailable),
    // redirect transparently to the bundled static assets under `/assets/alma-west/`.
    const safeSingle =
      Array.isArray(rawSegments) &&
      rawSegments.length === 1 &&
      isSafeSegment(rawSegments[0]);
    if (safeSingle) {
      const redirectUrl = new URL(
        `/assets/alma-west/${encodeURIComponent(safeSingle)}`,
        request.url,
      );
      return NextResponse.redirect(redirectUrl, 302);
    }
    return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
  }

  const { filePath, size, contentType, etag } = lookup.asset;
  const rangeHeader = request.headers.get('range');

  if (rangeHeader) {
    const parsed = parseRangeHeader(rangeHeader, size);
    if (parsed.kind === 'unsatisfiable') {
      return new Response(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${size}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }

    const { start, end } = parsed.range;
    const chunkSize = end - start + 1;
    const stream = createFileWebStream(filePath, { start, end });

    return new Response(stream, {
      status: 206,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(chunkSize),
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
        ETag: etag,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const stream = createFileWebStream(filePath);
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(size),
      'Accept-Ranges': 'bytes',
      ETag: etag,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return new Response(null, {
      status: 401,
      headers: { 'Cache-Control': 'no-store, private' },
    });
  }

  const { path: rawSegments } = await context.params;
  const lookup = await resolveSafeAsset(rawSegments);

  if (lookup.kind === 'invalid') {
    return new Response(null, { status: 400 });
  }
  if (lookup.kind === 'not_found') {
    const safeSingle =
      Array.isArray(rawSegments) &&
      rawSegments.length === 1 &&
      isSafeSegment(rawSegments[0]);
    if (safeSingle) {
      const redirectUrl = new URL(
        `/assets/alma-west/${encodeURIComponent(safeSingle)}`,
        request.url,
      );
      return NextResponse.redirect(redirectUrl, 302);
    }
    return new Response(null, { status: 404 });
  }

  const { size, contentType, etag } = lookup.asset;
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(size),
      'Accept-Ranges': 'bytes',
      ETag: etag,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
