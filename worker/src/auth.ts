import { createMiddleware } from 'hono/factory';
import { createLocalJWKSet, errors as joseErrors, jwtVerify, type JSONWebKeySet } from 'jose';
import type { AppEnv, AuthUser, Env } from './types';

const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const DEFAULT_MAX_AGE_S = 3600;
const MIN_FORCED_REFRESH_INTERVAL_MS = 60_000;

type KeyResolver = ReturnType<typeof createLocalJWKSet>;
type WaitUntil = { waitUntil(promise: Promise<unknown>): void };

/**
 * Two cache layers:
 *  1. isolate memory: free, and works on *.workers.dev where the Cache API is a no-op;
 *  2. caches.default: shared by every isolate in the colo (custom domains only).
 * Both honour Google's Cache-Control max-age.
 */
let memo: { resolve: KeyResolver; expiresAt: number; fetchedAt: number } | null = null;
let testJwks: JSONWebKeySet | null = null;

/** Test-only hook: verify tokens against a locally generated key set. */
export function _setJwksForTesting(jwks: JSONWebKeySet | null): void {
  testJwks = jwks;
  memo = null;
}

function maxAgeSeconds(cacheControl: string | null): number {
  const m = cacheControl?.match(/max-age=(\d+)/);
  return m ? Math.min(Number(m[1]), 6 * 3600) : DEFAULT_MAX_AGE_S;
}

async function loadJwks(ctx: WaitUntil | undefined, bypassCache: boolean): Promise<KeyResolver> {
  if (testJwks) return createLocalJWKSet(testJwks);
  const now = Date.now();
  if (!bypassCache && memo && memo.expiresAt > now) return memo.resolve;

  const cache = caches.default;
  const cacheKey = new Request(JWKS_URL);
  let res = bypassCache ? undefined : await cache.match(cacheKey);
  if (!res) {
    const upstream = await fetch(JWKS_URL);
    if (!upstream.ok) throw new Error(`JWKS fetch failed: ${upstream.status}`);
    const body = await upstream.text();
    const cc = upstream.headers.get('cache-control') ?? `public, max-age=${DEFAULT_MAX_AGE_S}`;
    res = new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': cc } });
    const put = cache.put(cacheKey, res.clone());
    if (ctx) ctx.waitUntil(put);
    else await put;
  }
  const jwks = (await res.json()) as JSONWebKeySet;
  const resolve = createLocalJWKSet(jwks);
  memo = { resolve, fetchedAt: now, expiresAt: now + maxAgeSeconds(res.headers.get('cache-control')) * 1000 };
  return resolve;
}

export async function verifyFirebaseToken(token: string, env: Env, ctx?: WaitUntil): Promise<AuthUser> {
  const options = {
    algorithms: ['RS256'],
    audience: env.FIREBASE_PROJECT_ID,
    issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
  };
  let payload;
  try {
    ({ payload } = await jwtVerify(token, await loadJwks(ctx, false), options));
  } catch (err) {
    // Key rotation: an unknown `kid` triggers one forced refresh (rate limited).
    const canRefresh = !memo || Date.now() - memo.fetchedAt > MIN_FORCED_REFRESH_INTERVAL_MS;
    if (err instanceof joseErrors.JWKSNoMatchingKey && canRefresh && !testJwks) {
      ({ payload } = await jwtVerify(token, await loadJwks(ctx, true), options));
    } else {
      throw err;
    }
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Token has no valid subject');
  }
  return {
    uid: payload.sub,
    email: typeof payload['email'] === 'string' ? (payload['email'] as string) : undefined,
    name: typeof payload['name'] === 'string' ? (payload['name'] as string) : undefined,
  };
}

function executionCtx(c: { executionCtx: WaitUntil }): WaitUntil | undefined {
  try {
    return c.executionCtx;
  } catch {
    return undefined; // hono throws when no ctx is available (e.g. some unit tests)
  }
}

/** Records the token check in Server-Timing (when the timing middleware ran). */
function timed<T>(c: { get(key: 'timing'): AppEnv['Variables']['timing'] | undefined }, work: () => Promise<T>): Promise<T> {
  const timing = c.get('timing');
  return timing ? timing.time('auth', work) : work();
}

function bearer(header: string | undefined): string | null | undefined {
  if (header === undefined) return undefined; // absent
  const m = header.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null; // null = malformed
}

/** Parses a Bearer token when present. Absent header => guest (authUser = null). */
export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearer(c.req.header('Authorization'));
  if (token === undefined) {
    c.set('authUser', null);
    return next();
  }
  if (token === null) return c.json({ error: 'INVALID_TOKEN' }, 401);
  try {
    c.set('authUser', await timed(c, () => verifyFirebaseToken(token, c.env, executionCtx(c))));
  } catch {
    return c.json({ error: 'INVALID_TOKEN' }, 401);
  }
  return next();
});

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearer(c.req.header('Authorization'));
  if (!token) return c.json({ error: 'UNAUTHORIZED' }, 401);
  try {
    c.set('authUser', await timed(c, () => verifyFirebaseToken(token, c.env, executionCtx(c))));
  } catch {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }
  return next();
});

/** Must run after requireAuth. */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get('authUser');
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401);
  const row = await c.env.DB.prepare('SELECT role FROM users WHERE uid = ?')
    .bind(user.uid)
    .first<{ role: string }>();
  if (row?.role !== 'admin') return c.json({ error: 'FORBIDDEN' }, 403);
  return next();
});
