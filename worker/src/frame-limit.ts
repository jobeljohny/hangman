/**
 * Per-socket flood guard shared by the game, guest and duel objects: a token bucket allowing
 * `FRAME_BURST` frames at once, then `FRAME_RATE_PER_S`. A socket over budget is closed with
 * `WS_CLOSE.RATE_LIMITED` (4008), which every client version handles by reconnecting with backoff.
 *
 * The burst is larger than any honest client needs: current clients pace themselves at 20 + 15/s
 * (`SEND_BURST`, `SEND_RATE_PER_S`), and an older app re-sends at most `hello` + 36 keys + a round
 * request at once after a reconnect. A plain per-second counter (the previous guard, 30/s) could trip
 * on that resend and start a close/reconnect/resend loop.
 *
 * In memory only: a hibernated object starts with full buckets, which is fine for a flood guard.
 */
export const FRAME_BURST = 45;
export const FRAME_RATE_PER_S = 20;

export class FrameLimiter {
  private readonly buckets = new WeakMap<WebSocket, { tokens: number; at: number }>();

  /** Takes a token for one frame; true when the socket is over budget. */
  limited(ws: WebSocket, now = Date.now()): boolean {
    const b = this.buckets.get(ws) ?? { tokens: FRAME_BURST, at: now };
    b.tokens = Math.min(FRAME_BURST, b.tokens + ((now - b.at) / 1000) * FRAME_RATE_PER_S);
    b.at = now;
    this.buckets.set(ws, b);
    if (b.tokens < 1) return true;
    b.tokens -= 1;
    return false;
  }
}
