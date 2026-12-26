/**
 * Pure Web Crypto authentication primitives for JVRG Infinite Sky.
 *
 * Uses ONLY standard Web Crypto APIs (`globalThis.crypto.subtle`,
 * `globalThis.crypto.getRandomValues`, `globalThis.crypto.randomUUID`) and
 * zero `node:*` imports so it runs identically in Next.js Edge Middleware,
 * Cloudflare Workers, and Node.js 22+.
 */

export const PBKDF2_ITERATIONS = 100_000;
export const MIN_PBKDF2_ITERATIONS = 10_000;

/**
 * Precomputed syntactically valid PBKDF2-SHA256 hash at 100,000 iterations.
 * Callers run `verifyPasswordHash(password, DUMMY_PASSWORD_HASH)` even when
 * the email hash does not match so login latency cannot leak email validity.
 */
export const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$0123456789abcdef0123456789abcdef$0000000000000000000000000000000000000000000000000000000000000000';

export interface SignedSessionPayload {
  v: 1;
  sid: string;
  iat: number;
  exp: number;
  ep: number;
  rm: boolean;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toArrayBufferCopy(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function encodeUtf8(value: string): Uint8Array<ArrayBuffer> {
  const encoded = textEncoder.encode(value);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  const normalized = hex.trim();
  if (normalized.length === 0 || normalized.length % 2 !== 0) {
    return null;
  }
  if (!/^[0-9a-fA-F]+$/.test(normalized)) {
    return null;
  }
  const bytes = new Uint8Array(new ArrayBuffer(normalized.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(new ArrayBuffer(byteLength));
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  if (mod === 1) return null;
  const base64 = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Constant-time equality over arbitrary byte arrays.
 * Hashes both inputs with SHA-256 to 32 bytes so input length differences do
 * not short-circuit timing, then uses Cloudflare Workers' native
 * `crypto.subtle.timingSafeEqual` when available or a constant-time XOR loop.
 */
export async function constantTimeEqual(
  a: Uint8Array,
  b: Uint8Array
): Promise<boolean> {
  const [digestA, digestB] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', toArrayBufferCopy(a)),
    globalThis.crypto.subtle.digest('SHA-256', toArrayBufferCopy(b)),
  ]);

  const subtleWithTiming = globalThis.crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (
      x: ArrayBuffer | ArrayBufferView,
      y: ArrayBuffer | ArrayBufferView
    ) => boolean;
  };

  let digestsEqual: boolean;
  if (typeof subtleWithTiming.timingSafeEqual === 'function') {
    digestsEqual = subtleWithTiming.timingSafeEqual(digestA, digestB);
  } else {
    const viewA = new Uint8Array(digestA);
    const viewB = new Uint8Array(digestB);
    let diff = 0;
    for (let i = 0; i < viewA.length; i += 1) {
      diff |= viewA[i] ^ viewB[i];
    }
    digestsEqual = diff === 0;
  }

  return digestsEqual && a.byteLength === b.byteLength;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encodeUtf8(input));
  return bytesToHex(new Uint8Array(digest));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Salted email hash format: `v1:<saltHex>:<sha256Hex(saltHex + ':' + normalizedEmail)>`.
 */
export async function hashEmail(email: string, saltHex?: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const salt = saltHex ? saltHex.trim().toLowerCase() : randomHex(16);
  if (!hexToBytes(salt)) {
    throw new Error('Invalid hex salt provided to hashEmail.');
  }
  const digest = await sha256Hex(`${salt}:${normalized}`);
  return `v1:${salt}:${digest}`;
}

export async function verifyEmailHash(
  email: string,
  storedHash: string
): Promise<boolean> {
  const trimmed = storedHash.trim();
  const parts = trimmed.split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    return false;
  }

  const salt = parts[1].toLowerCase();
  const expectedHex = parts[2].toLowerCase();
  if (!hexToBytes(salt)) {
    return false;
  }

  const expectedBytes = hexToBytes(expectedHex);
  if (!expectedBytes || expectedBytes.byteLength !== 32) {
    return false;
  }

  const actualHex = await sha256Hex(`${salt}:${normalizeEmail(email)}`);
  const actualBytes = hexToBytes(actualHex);
  if (!actualBytes) {
    return false;
  }

  return constantTimeEqual(actualBytes, expectedBytes);
}

async function derivePbkdf2Bits(
  password: string,
  saltBytes: Uint8Array<ArrayBuffer>,
  iterations: number,
  bitLength = 256
): Promise<Uint8Array<ArrayBuffer>> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encodeUtf8(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes,
      iterations,
    },
    keyMaterial,
    bitLength
  );

  return new Uint8Array(derived);
}

/**
 * PBKDF2-SHA256 password hash format:
 * `pbkdf2_sha256$100000$<saltHex>$<dkHex>` (16-byte random salt, 256-bit key).
 */
export async function hashPassword(
  password: string,
  saltHex?: string
): Promise<string> {
  const salt = saltHex ? saltHex.trim().toLowerCase() : randomHex(16);
  const saltBytes = hexToBytes(salt);
  if (!saltBytes || saltBytes.byteLength < 8) {
    throw new Error('Invalid hex salt provided to hashPassword.');
  }

  const derived = await derivePbkdf2Bits(password, saltBytes, PBKDF2_ITERATIONS, 256);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${bytesToHex(derived)}`;
}

export async function verifyPasswordHash(
  password: string,
  storedHash: string
): Promise<boolean> {
  const trimmed = storedHash.trim();
  const parts = trimmed.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }

  const iterations = Number(parts[1]);
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > PBKDF2_ITERATIONS
  ) {
    return false;
  }

  const saltBytes = hexToBytes(parts[2]);
  const expectedBytes = hexToBytes(parts[3]);
  if (!saltBytes || saltBytes.byteLength < 8) {
    return false;
  }
  if (!expectedBytes || expectedBytes.byteLength !== 32) {
    return false;
  }

  const derivedBytes = await derivePbkdf2Bits(
    password,
    saltBytes,
    iterations,
    expectedBytes.byteLength * 8
  );

  return constantTimeEqual(derivedBytes, expectedBytes);
}

async function signHmacSha256(
  message: string,
  secret: string
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encodeUtf8(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    encodeUtf8(message)
  );
  return new Uint8Array(signature);
}

/**
 * Signs a session token payload with HMAC-SHA256: `v1.<payload_b64url>.<sig_b64url>`.
 */
export async function signSessionToken(
  payload: SignedSessionPayload,
  secret: string
): Promise<string> {
  if (!secret || secret.trim().length === 0) {
    throw new Error('Cannot sign session token without AUTH_SESSION_SECRET.');
  }
  const payloadBytes = encodeUtf8(JSON.stringify(payload));
  const payloadB64 = base64UrlEncode(payloadBytes);
  const signingInput = `v1.${payloadB64}`;
  const sigBytes = await signHmacSha256(signingInput, secret);
  return `${signingInput}.${base64UrlEncode(sigBytes)}`;
}

/**
 * Verifies an HMAC-SHA256 session token and checks `exp > Date.now()`.
 * Returns `null` on any malformed, invalid, or expired token.
 */
export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SignedSessionPayload | null> {
  if (!token || !secret || secret.trim().length === 0) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || !parts[1] || !parts[2]) {
    return null;
  }

  const providedSig = base64UrlDecode(parts[2]);
  if (!providedSig || providedSig.byteLength !== 32) {
    return null;
  }

  const expectedSig = await signHmacSha256(`v1.${parts[1]}`, secret);
  const sigMatches = await constantTimeEqual(providedSig, expectedSig);
  if (!sigMatches) {
    return null;
  }

  const payloadBytes = base64UrlDecode(parts[1]);
  if (!payloadBytes) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(payloadBytes));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;
  if (
    candidate.v !== 1 ||
    typeof candidate.sid !== 'string' ||
    candidate.sid.length === 0 ||
    typeof candidate.iat !== 'number' ||
    !Number.isFinite(candidate.iat) ||
    typeof candidate.exp !== 'number' ||
    !Number.isFinite(candidate.exp) ||
    typeof candidate.ep !== 'number' ||
    !Number.isInteger(candidate.ep) ||
    typeof candidate.rm !== 'boolean'
  ) {
    return null;
  }

  if (candidate.exp <= Date.now()) {
    return null;
  }

  return {
    v: 1,
    sid: candidate.sid,
    iat: candidate.iat,
    exp: candidate.exp,
    ep: candidate.ep,
    rm: candidate.rm,
  };
}

/**
 * Constant-time string secret comparison (used for `AGENT_API_KEY`, etc.).
 */
export async function verifyConstantTimeSecret(
  provided: string,
  expected: string
): Promise<boolean> {
  if (!provided || !expected) {
    return false;
  }
  return constantTimeEqual(encodeUtf8(provided), encodeUtf8(expected));
}
