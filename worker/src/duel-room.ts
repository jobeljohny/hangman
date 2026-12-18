import {
  DUEL_CLOSE,
  DUEL_IDLE_EXPIRY_MS,
  DUEL_PROTOCOL_VERSION,
  DUEL_SPLASH_MS,
  MAX_DUEL_PLAYERS,
  MIN_DUEL_PLAYERS,
  WS_CLOSE,
  WS_PING,
  WS_PONG,
  isDuelRounds,
  type ApiErrorCode,
  type DuelClientMessage,
  type DuelPhase,
  type DuelPlayer,
  type DuelPlayerStatus,
  type DuelRoom as DuelRoomView,
  type DuelRounds,
  type DuelServerMessage,
} from '@hangman/shared';
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './types';

/**
 * One Durable Object per duel room (`DUEL.idFromName(code)`). See docs/duel/PLAN.md.
 *
 *  - Created by `POST /api/duels` (RPC `create`), which makes the caller the host.
 *  - Players connect over a hibernatable WebSocket and **join on `hello`**. A browser cannot read the
 *    body of a failed upgrade, so join errors are an `error` frame followed by a close
 *    (`DUEL_CLOSE.ROOM_CLOSED`, which tells the client not to reconnect).
 *  - In the lobby, a player whose socket stays closed for `LOBBY_DISCONNECT_GRACE_MS` is dropped (by the
 *    alarm), and the host role passes to the next player in join order. An empty room deletes itself.
 *  - The room locks when the duel starts. From then on a player who leaves stays listed as `left`.
 *  - Any room idle for `DUEL_IDLE_EXPIRY_MS` deletes itself.
 *
 * All state is one small `room` object in storage, written after every change.
 */

/** How long a player can be disconnected in the lobby before being dropped. */
export const LOBBY_DISCONNECT_GRACE_MS = 60_000;
const MAX_FRAMES_PER_SECOND = 30;

interface Member {
  uid: string;
  username: string;
  rank: number | null;
  roundsWon: number;
  status: DuelPlayerStatus;
  score: number;
  joinedAt: number;
  /** When the player's last socket closed, or null while connected. */
  disconnectedAt: number | null;
}

export interface RoomState {
  code: string;
  hostUid: string;
  rounds: DuelRounds;
  phase: DuelPhase;
  phaseEndsAt: number | null;
  round: number;
  /** Join order. */
  players: Member[];
  lastActivity: number;
}

interface SocketInfo {
  uid: string;
  /** Set once `hello` succeeded. Cleared before the server closes the socket, so it no longer counts. */
  joined: boolean;
}

export type CreateOutcome = 'created' | 'taken' | 'no-profile';

export class DuelRoom extends DurableObject<Env> {
  private room: RoomState | null = null;
  private readonly frames = new WeakMap<WebSocket, { second: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(WS_PING, WS_PONG));
    void ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<RoomState>('room')) ?? null;
    });
  }

  // =====================================================================================
  // RPC
  // =====================================================================================

  /** Sets up a new room with `uid` as host. `taken` when this code is already in use. */
  async create(code: string, uid: string, rounds: DuelRounds): Promise<CreateOutcome> {
    return this.ctx.blockConcurrencyWhile(async () => {
      if (this.room) return 'taken';
      const host = await this.loadMember(uid);
      if (!host) return 'no-profile';
      const now = Date.now();
      // The host counts as disconnected until their socket joins: if it never does, the room is dropped.
      host.disconnectedAt = now;
      this.room = {
        code,
        hostUid: uid,
        rounds,
        phase: 'lobby',
        phaseEndsAt: null,
        round: 0,
        players: [host],
        lastActivity: now,
      };
      await this.save();
      return 'created';
    });
  }

  // =====================================================================================
  // WebSocket (hibernatable)
  // =====================================================================================

  async fetch(request: Request): Promise<Response> {
    const uid = request.headers.get('x-hangman-uid');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' || !uid) {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid, joined: false } satisfies SocketInfo);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.rateLimited(ws)) {
      this.closeSocket(ws, WS_CLOSE.RATE_LIMITED, 'rate limited');
      return;
    }
    const info = ws.deserializeAttachment() as SocketInfo | null;
    const msg = parseDuelMessage(message);
    if (!info?.uid || !msg) return send(ws, { t: 'error', code: 'INVALID_MESSAGE' });

    try {
      if (msg.t === 'hello') return await this.hello(ws, info.uid, msg.v);
      if (!info.joined || !this.room) return send(ws, { t: 'error', code: 'INVALID_STATE' });
      const error = await this.command(info.uid, msg);
      if (error) send(ws, { t: 'error', code: error });
    } catch (err) {
      console.error('duel command', err);
      send(ws, { t: 'error', code: 'INTERNAL_ERROR' });
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    // Stop counting this socket (it can still be listed by getWebSockets() while closing).
    this.closeSocket(ws, code === 1005 || code === 1006 ? 1000 : code, 'closing');
    if (!info?.joined) return;
    const room = this.room;
    const member = room?.players.find((p) => p.uid === info.uid);
    if (!room || !member || this.socketsOf(info.uid).length) return;
    member.disconnectedAt = Date.now();
    await this.save();
    this.broadcast({ t: 'peer', uid: member.uid, status: member.status, connected: false });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1006);
  }

  // =====================================================================================
  // Alarm: lobby clean-up and idle expiry (round timers come with the game loop)
  // =====================================================================================

  async alarm(): Promise<void> {
    const room = this.room;
    if (!room) return;
    const now = Date.now();

    if (now >= room.lastActivity + DUEL_IDLE_EXPIRY_MS) return this.destroy();

    if (room.phase === 'lobby') {
      const before = room.players.length;
      room.players = room.players.filter(
        (p) => p.disconnectedAt === null || now - p.disconnectedAt < LOBBY_DISCONNECT_GRACE_MS,
      );
      if (!room.players.length) return this.destroy();
      if (room.players.length !== before) {
        this.passHost();
        await this.save();
        this.broadcastRoom();
        return;
      }
    }
    await this.scheduleAlarm();
  }

  // =====================================================================================
  // Commands
  // =====================================================================================

  private async hello(ws: WebSocket, uid: string, v: number): Promise<void> {
    if (v !== DUEL_PROTOCOL_VERSION) {
      this.closeSocket(ws, WS_CLOSE.UNSUPPORTED, 'unsupported protocol version');
      return;
    }
    // Loading a new member's profile awaits D1: block other events so two joins can't both pass the
    // capacity check.
    const error = await this.ctx.blockConcurrencyWhile(async (): Promise<ApiErrorCode | null> => {
      const room = this.room;
      if (!room) return 'ROOM_NOT_FOUND';
      let member = room.players.find((p) => p.uid === uid);
      if (member?.status === 'left') return 'ROOM_LOCKED';
      if (!member) {
        if (room.phase !== 'lobby') return 'ROOM_LOCKED';
        if (room.players.length >= MAX_DUEL_PLAYERS) return 'ROOM_FULL';
        member = (await this.loadMember(uid)) ?? undefined;
        if (!member) return 'PROFILE_REQUIRED';
        room.players.push(member);
      }
      member.disconnectedAt = null;
      room.lastActivity = Date.now();
      await this.save();
      return null;
    });

    if (error) {
      send(ws, { t: 'error', code: error });
      this.closeSocket(ws, DUEL_CLOSE.ROOM_CLOSED, 'cannot join');
      return;
    }
    // One live socket per player: a newer connection replaces any older one (another tab or device).
    for (const old of this.socketsOf(uid)) this.closeSocket(old, WS_CLOSE.REPLACED, 'replaced');
    ws.serializeAttachment({ uid, joined: true } satisfies SocketInfo);
    this.broadcastRoom();
  }

  /** Runs a command from a joined player. Returns an error code to send back, or null. */
  private async command(uid: string, msg: DuelClientMessage): Promise<ApiErrorCode | null> {
    const room = this.room!;
    const isHost = room.hostUid === uid;
    switch (msg.t) {
      case 'config': {
        if (!isHost) return 'NOT_HOST';
        if (room.phase !== 'lobby') return 'INVALID_STATE';
        if (!isDuelRounds(msg.rounds)) return 'INVALID_ROUNDS';
        room.rounds = msg.rounds;
        break;
      }
      case 'start': {
        if (!isHost) return 'NOT_HOST';
        if (room.phase !== 'lobby') return 'INVALID_STATE';
        const connected = room.players.filter((p) => p.disconnectedAt === null);
        if (connected.length < MIN_DUEL_PLAYERS) return 'NOT_ENOUGH_PLAYERS';
        // Players who are away when the duel starts are dropped: the room is locked from here on.
        room.players = connected.map((p) => ({ ...p, status: 'waiting', score: 0 }));
        room.phase = 'splash';
        room.round = 0;
        room.phaseEndsAt = Date.now() + DUEL_SPLASH_MS;
        break;
      }
      case 'leave':
        return this.leave(uid);
      case 'guess':
        // The game loop (rounds, guesses) is P2.
        return 'ROUND_NOT_ACTIVE';
      case 'rematch': {
        if (!isHost) return 'NOT_HOST';
        if (room.phase !== 'final') return 'INVALID_STATE';
        room.players = room.players
          .filter((p) => p.status !== 'left')
          .map((p) => ({ ...p, status: 'waiting', score: 0 }));
        room.phase = 'lobby';
        room.phaseEndsAt = null;
        room.round = 0;
        break;
      }
      case 'hello':
        return null; // handled before
    }
    room.lastActivity = Date.now();
    await this.save();
    this.broadcastRoom();
    return null;
  }

  /** In the lobby a player who leaves is removed. Once the duel started they stay listed as `left`. */
  private async leave(uid: string): Promise<null> {
    const room = this.room!;
    if (room.phase === 'lobby') {
      room.players = room.players.filter((p) => p.uid !== uid);
    } else {
      const member = room.players.find((p) => p.uid === uid);
      if (member) member.status = 'left';
    }
    for (const ws of this.socketsOf(uid)) this.closeSocket(ws, DUEL_CLOSE.LEFT, 'left');
    if (!room.players.some((p) => p.status !== 'left')) {
      await this.destroy();
      return null;
    }
    this.passHost();
    room.lastActivity = Date.now();
    await this.save();
    this.broadcastRoom();
    return null;
  }

  // =====================================================================================
  // Helpers
  // =====================================================================================

  /** Gives the host role to the first remaining player in join order, if the host is gone. */
  private passHost() {
    const room = this.room!;
    const active = room.players.filter((p) => p.status !== 'left');
    if (!active.some((p) => p.uid === room.hostUid) && active[0]) room.hostUid = active[0].uid;
  }

  /** Profile, title progress and global rank (null when unranked). One D1 read. */
  private async loadMember(uid: string): Promise<Member | null> {
    const row = await this.env.DB.prepare(
      `SELECT u.username, s.rounds_won AS roundsWon,
              CASE WHEN s.highscore > 0
                   THEN (SELECT COUNT(*) FROM statistics o WHERE o.highscore > s.highscore) + 1 END AS rank
         FROM users u JOIN statistics s ON s.uid = u.uid
        WHERE u.uid = ?`,
    )
      .bind(uid)
      .first<{ username: string; roundsWon: number; rank: number | null }>();
    if (!row) return null;
    return {
      uid,
      username: row.username,
      rank: row.rank ?? null,
      roundsWon: row.roundsWon,
      status: 'waiting',
      score: 0,
      joinedAt: Date.now(),
      disconnectedAt: null,
    };
  }

  private snapshot(forUid: string): DuelRoomView {
    const room = this.room!;
    void forUid; // the private board comes with the game loop
    return {
      code: room.code,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: Date.now(),
      hostUid: room.hostUid,
      rounds: room.rounds,
      round: room.round,
      players: room.players.map(
        (p): DuelPlayer => ({
          uid: p.uid,
          username: p.username,
          rank: p.rank,
          roundsWon: p.roundsWon,
          status: p.status,
          connected: p.disconnectedAt === null,
          score: p.score,
        }),
      ),
      board: null,
      reveal: null,
      result: null,
    };
  }

  private async save() {
    await this.ctx.storage.put('room', this.room);
    await this.scheduleAlarm();
  }

  private async scheduleAlarm() {
    const room = this.room;
    if (!room) return;
    const times = [room.lastActivity + DUEL_IDLE_EXPIRY_MS];
    if (room.phase === 'lobby') {
      for (const p of room.players) {
        if (p.disconnectedAt !== null) times.push(p.disconnectedAt + LOBBY_DISCONNECT_GRACE_MS);
      }
    }
    await this.ctx.storage.setAlarm(Math.min(...times));
  }

  /** Closes every socket and deletes the room. */
  private async destroy() {
    for (const ws of this.ctx.getWebSockets()) this.closeSocket(ws, DUEL_CLOSE.ROOM_CLOSED, 'room closed');
    this.room = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  /** Joined, open sockets of a player. */
  private socketsOf(uid: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      return info?.joined && info.uid === uid;
    });
  }

  private joinedSockets(): { ws: WebSocket; uid: string }[] {
    const out: { ws: WebSocket; uid: string }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (info?.joined) out.push({ ws, uid: info.uid });
    }
    return out;
  }

  private broadcastRoom() {
    if (!this.room) return;
    for (const { ws, uid } of this.joinedSockets()) send(ws, { t: 'room', room: this.snapshot(uid) });
  }

  private broadcast(msg: DuelServerMessage) {
    for (const { ws } of this.joinedSockets()) send(ws, msg);
  }

  /** Marks the socket as no longer joined (so it stops counting), then closes it. */
  private closeSocket(ws: WebSocket, code: number, reason: string) {
    try {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (info?.joined) ws.serializeAttachment({ ...info, joined: false } satisfies SocketInfo);
    } catch {
      /* already closed */
    }
    try {
      ws.close(code, reason);
    } catch {
      /* already closing */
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

function send(ws: WebSocket, msg: DuelServerMessage) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    /* socket closed meanwhile: the client resyncs with `hello` */
  }
}

export function parseDuelMessage(raw: string | ArrayBuffer): DuelClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 256) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const m = msg as Record<string, unknown>;
  switch (m.t) {
    case 'hello':
      return typeof m.v === 'number' ? { t: 'hello', v: m.v } : null;
    case 'config':
      // Validated by the command (INVALID_ROUNDS), so a bad value gets a precise error.
      return typeof m.rounds === 'number' ? { t: 'config', rounds: m.rounds as DuelRounds } : null;
    case 'guess':
      return typeof m.key === 'string' ? { t: 'guess', key: m.key } : null;
    case 'start':
    case 'leave':
    case 'rematch':
      return { t: m.t };
    default:
      return null;
  }
}
