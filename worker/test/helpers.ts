import { createExecutionContext, env, runInDurableObject, waitOnExecutionContext } from 'cloudflare:test';
import { SignJWT, exportJWK, generateKeyPair, type CryptoKey } from 'jose';
import app from '../src/index';
import { _setJwksForTesting } from '../src/auth';
import { decryptGuestState, encryptGuestState } from '../src/game-logic';
import type { GameState } from '../src/types';

let privateKey: CryptoKey;
const KID = 'test-kid';

export async function setupAuth(): Promise<void> {
  if (privateKey) return;
  const pair = await generateKeyPair('RS256', { extractable: true });
  privateKey = pair.privateKey;
  const jwk = await exportJWK(pair.publicKey);
  _setJwksForTesting({ keys: [{ ...jwk, kid: KID, alg: 'RS256', use: 'sig' }] });
}

export async function idToken(
  uid: string,
  opts: { audience?: string; expiresIn?: string | number; issuer?: string } = {},
): Promise<string> {
  return new SignJWT({ email: `${uid}@example.com`, name: 'Test User' })
    .setProtectedHeader({ alg: 'RS256', kid: KID })
    .setSubject(uid)
    .setAudience(opts.audience ?? env.FIREBASE_PROJECT_ID)
    .setIssuer(opts.issuer ?? `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`)
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '1h')
    .sign(privateKey);
}

export interface CallResult<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

export async function call<T = any>(
  method: string,
  path: string,
  { token, body, headers = {} }: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<CallResult<T>> {
  const init: RequestInit = { method, headers: { ...headers } };
  if (token) (init.headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) {
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`https://api.test${path}`, init), env, ctx);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

export async function createProfile(uid: string, username: string): Promise<string> {
  const token = await idToken(uid);
  const res = await call('POST', '/api/profile', { token, body: { username, firstName: 'Test', lastName: 'User' } });
  if (res.status !== 201) throw new Error(`profile failed: ${res.status} ${JSON.stringify(res.body)}`);
  return token;
}

export const readGuest = (token: string) => decryptGuestState(token, env.GAME_SECRET);
export const writeGuest = (state: GameState) => encryptGuestState(state, env.GAME_SECRET);

/** Characters of the title that have not been guessed yet. */
export function missingKeys(title: string, guessed: string[]): string[] {
  return [...new Set(title.replace(/ /g, ''))].filter((ch) => !guessed.includes(ch));
}

/** Keys that are guaranteed wrong for this title. */
export function wrongKeysFor(title: string, n: number): string[] {
  return 'zqxjkvwbpgymfu0123456789'.split('').filter((ch) => !title.includes(ch)).slice(0, n);
}

export async function userSession(uid: string) {
  return env.DB.prepare('SELECT * FROM game_sessions WHERE uid = ?').bind(uid).first<any>();
}

export async function userStats(uid: string) {
  return env.DB.prepare('SELECT * FROM statistics WHERE uid = ?').bind(uid).first<any>();
}

/** The run in progress, as the player's Durable Object holds it (D1 only mirrors finished rounds). */
export async function liveRun(uid: string): Promise<GameState> {
  return inPlayer(uid, async (g) => g.run as GameState);
}

export const playerStub = (uid: string) => env.PLAYER.get(env.PLAYER.idFromName(uid));

/** Moves the current round's start back by `ms` in the player's DO (which owns the active run). */
export async function rewindRound(uid: string, ms: number): Promise<void> {
  await inPlayer(uid, async (game) => {
    game.run = { ...game.run, roundStartedAt: game.run.roundStartedAt - ms };
    await game.persist();
  });
}

/** Runs `fn` inside the player's Durable Object, with access to its private fields (tests only). */
export function inPlayer<R>(uid: string, fn: (game: any, state: DurableObjectState) => Promise<R>): Promise<R> {
  // `any` stub: the RPC stub type of PlayerGame is too deep for runInDurableObject's overloads.
  const stub: any = playerStub(uid);
  return runInDurableObject(stub, fn as any) as Promise<R>;
}
