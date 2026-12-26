import { REALTIME_PROTOCOL_VERSION, WS_CLOSE, WS_PING, WS_PONG } from '@hangman/shared';
import { DurableObject } from 'cloudflare:workers';
import { KEY_REGEX, decryptGuestState } from './game-logic';
import { guestGuess, guestNext, guestStart, guestTimeout, guestView, type GuestStep } from './guest';
import { parseClientMessage, send, toMessage } from './player-game';
import type { Env, GameState } from './types';

const MAX_FRAMES_PER_SECOND = 30;

/**
 * A guest run over a WebSocket: one object per connection (`newUniqueId`). Same rules as the guest
 * HTTP routes (`./guest`), but a guess is a socket frame instead of a Worker request, and the free
 * plan's 100k Worker requests per day are shared by every player.
 *
 * Nothing is ever written to storage or D1. The run lives in memory and in the socket attachment
 * (which survives hibernation), and every reply carries the run's `stateToken`, exactly as over HTTP.
 * A reconnect, which reaches a new object, sends the latest token in `hello` to carry on; the HTTP
 * routes accept the same token, so the client can fall back mid-run.
 */
export class GuestGame extends DurableObject<Env> {
  private run: GameState | null = null;
  private readonly frames = new WeakMap<WebSocket, { second: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
    for (const ws of ctx.getWebSockets()) {
      const run = (ws.deserializeAttachment() as { run?: GameState } | null)?.run;
      if (run) this.run = run;
    }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.rateLimited(ws)) {
      ws.close(WS_CLOSE.RATE_LIMITED, 'rate limited');
      return;
    }
    const msg = parseClientMessage(message);
    if (!msg) return send(ws, { t: 'error', code: 'INVALID_MESSAGE' });
    const rid = 'rid' in msg ? msg.rid : undefined;
    const now = Date.now();

    try {
      if (msg.t === 'hello') {
        if (msg.v !== REALTIME_PROTOCOL_VERSION) {
          ws.close(WS_CLOSE.UNSUPPORTED, 'unsupported protocol version');
          return;
        }
        const token = (msg as { token?: unknown }).token;
        let run: GameState | null = null;
        if (typeof token === 'string' && token) {
          try {
            run = await decryptGuestState(token, this.env.GAME_SECRET);
          } catch {
            run = null; // expired or forged: the client starts over
          }
        }
        this.keep(ws, run);
        return send(ws, run ? { t: 'view', view: await guestView(run, this.env.GAME_SECRET) } : { t: 'idle' });
      }
      if (msg.t === 'start') return await this.reply(ws, { ok: true, state: await guestStart(this.env.DB, now) }, rid);

      const run = this.run;
      if (!run) {
        // Lost with the object (an attachment too big to keep, or a restart): the client reconnects
        // and restores the run from its token.
        ws.close(WS_CLOSE.STATE_LOST, 'state lost');
        return;
      }
      switch (msg.t) {
        case 'guess': {
          const key = typeof msg.key === 'string' ? msg.key.toLowerCase() : '';
          if (!KEY_REGEX.test(key)) return send(ws, { t: 'error', code: 'INVALID_KEY', rid });
          return await this.reply(ws, guestGuess(run, key, now), rid);
        }
        case 'timeout':
          return await this.reply(ws, guestTimeout(run, now), rid);
        case 'next':
          return await this.reply(ws, await guestNext(this.env.DB, run, now), rid);
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'NO_MOVIES') return send(ws, { t: 'error', code: 'NO_MOVIES', rid });
      console.error('guest ws command', err);
      send(ws, { t: 'error', code: 'INTERNAL_ERROR', rid });
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'closing');
    } catch {
      /* already closed */
    }
  }

  async webSocketError(): Promise<void> {
    // Nothing to clean up: nothing is stored.
  }

  private async reply(ws: WebSocket, step: GuestStep, rid?: string): Promise<void> {
    if (!step.ok) return send(ws, toMessage(step, rid));
    this.keep(ws, step.state);
    const view = await guestView(step.state, this.env.GAME_SECRET, step.extra);
    send(ws, toMessage({ ok: true, view }, rid));
  }

  /** Holds the run in memory and in the attachment (if it fits: the runtime caps it at 2 KB). */
  private keep(ws: WebSocket, run: GameState | null) {
    this.run = run;
    try {
      ws.serializeAttachment(run ? { run } : {});
    } catch {
      ws.serializeAttachment({}); // too big: memory only, the token restores it if the object is evicted
    }
  }

  private rateLimited(ws: WebSocket): boolean {
    const second = Math.floor(Date.now() / 1000);
    const f = this.frames.get(ws);
    if (!f || f.second !== second) {
      this.frames.set(ws, { second, count: 1 });
      return false;
    }
    return ++f.count > MAX_FRAMES_PER_SECOND;
  }
}

