import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { Observable, Subject, firstValueFrom } from 'rxjs';
import {
  ApiError,
  ApiErrorCode,
  DuelEvent,
  DuelPlayer,
  DuelRounds,
  DuelSession,
  DuelSnapshot,
  duelSocketUrl,
  secondsLeft,
} from '@hangman/shared';
import { baseUrl } from '../../../core/config/api.config';
import { ApiService } from '../../../core/services/api.service';
import { PlayerDataStore } from '../../../core/services/player-data.store';

const TICK_MS = 250;

/**
 * Angular adapter over the shared `DuelSession` (shared/src/game/duel-session.ts): feeds its snapshot
 * into signals, ticks a clock for the phase countdowns and re-emits its events. Provided per room page.
 */
@Injectable()
export class DuelSessionService {
  private readonly api = inject(ApiService);
  private readonly playerData = inject(PlayerDataStore);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private session: DuelSession | null = null;
  private unsubscribe: (() => void)[] = [];
  private ticker?: ReturnType<typeof setInterval>;

  private readonly _snapshot = signal<DuelSnapshot | null>(null);
  private readonly now = signal(Date.now());
  private readonly _events = new Subject<DuelEvent>();
  readonly events$ = this._events.asObservable();

  readonly snapshot = this._snapshot.asReadonly();
  readonly room = computed(() => this._snapshot()?.room ?? null);
  readonly board = computed(() => this._snapshot()?.board ?? null);
  readonly me = computed(() => this._snapshot()?.me ?? null);
  readonly isHost = computed(() => this._snapshot()?.isHost ?? false);
  readonly end = computed(() => this._snapshot()?.end ?? null);
  readonly connection = computed(() => this._snapshot()?.connection ?? 'idle');
  readonly pendingKeys = computed(() => this._snapshot()?.pendingKeys ?? new Set<string>());
  /** Local epoch ms at which the current phase ends (null in the lobby and on the final screen). */
  readonly deadline = computed(() => this._snapshot()?.deadline ?? null);
  /** Whole seconds until the current phase ends. */
  readonly secondsLeft = computed(() => secondsLeft(this._snapshot()?.deadline ?? null, this.now()));
  /** Players by uid, for names in standings. */
  readonly playersById = computed(() => new Map<string, DuelPlayer>((this.room()?.players ?? []).map((p) => [p.uid, p])));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  /** Joins room `code` as `uid` (browser only). */
  connect(code: string, uid: string) {
    if (!this.browser || this.session || typeof WebSocket === 'undefined') return;
    const session = new DuelSession({
      uid,
      getTicket: () => call(this.api.getGameTicket()),
      url: (ticket) => duelSocketUrl(new URL(baseUrl, this.document.location.href).href, code, ticket),
      createSocket: (url) => new WebSocket(url),
    });
    this.session = session;
    this.unsubscribe = [
      session.subscribe(() => this._snapshot.set(session.getSnapshot())),
      session.onEvent((event) => {
        // A finished duel (or leaving one that started) changed the player's duel stats.
        if ((event.type === 'phase' && event.phase === 'final') || event.type === 'ended') this.playerData.playedRecently();
        this._events.next(event);
      }),
    ];
    this._snapshot.set(session.getSnapshot());
    this.ticker = setInterval(() => this.now.set(Date.now()), TICK_MS);
    void session.connect();
  }

  /** Drops the current session and joins again (after a lost connection). */
  restart(code: string, uid: string) {
    this.disconnect();
    this._snapshot.set(null);
    this.connect(code, uid);
  }

  configure(rounds: DuelRounds) {
    this.session?.configure(rounds);
  }

  start() {
    this.session?.start();
  }

  rematch() {
    this.session?.rematch();
  }

  leave() {
    this.session?.leave();
  }

  guess(key: string) {
    this.session?.guess(key);
  }

  private disconnect() {
    clearInterval(this.ticker);
    this.unsubscribe.forEach((off) => off());
    this.session?.dispose();
    this.session = null;
  }
}

/** HttpClient observable → promise that rejects with the shared `ApiError`. */
function call<T>(request: Observable<T>): Promise<T> {
  return firstValueFrom(request).catch((err: unknown) => {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: ApiErrorCode } | null;
      throw new ApiError(err.status, body?.error, body);
    }
    throw err;
  });
}
