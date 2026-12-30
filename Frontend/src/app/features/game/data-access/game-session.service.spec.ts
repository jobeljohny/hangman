import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { GameEvent, GameView } from '@hangman/shared';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { GameSessionService } from './game-session.service';
import { GameStateService } from './game-state.service';
import { GameTimerService } from './game-timer.service';

const view = (patch: Partial<GameView> = {}): GameView => ({
  round: 1,
  score: 0,
  lives: 6,
  maxLives: 6,
  template: '___',
  revealedKey: 'e',
  guessedKeys: ['e'],
  wrongKeys: [],
  hasDigit: false,
  status: 'active',
  roundsWon: 0,
  timeLeft: 60,
  roundSeconds: 60,
  sessionId: 's1',
  ...patch,
});

const flush = () => new Promise((r) => setTimeout(r, 0));

/** The game logic itself is tested in shared/test (session + realtime); this covers the Angular wiring. */
describe('GameSessionService', () => {
  const api = {
    startGame: vi.fn(),
    submitGuess: vi.fn(),
    reportTimeout: vi.fn(),
    nextRound: vi.fn(),
    getGameTicket: vi.fn(),
  };
  const toasts = { achievement: vi.fn() };
  let signedIn: boolean;
  let session: GameSessionService;
  let state: GameStateService;
  let timer: GameTimerService;
  let events: GameEvent[];

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    toasts.achievement.mockReset();
    signedIn = false;
    // These tests cover the HTTP wiring: no WebSocket, so every run (guests included) uses HTTP.
    vi.stubGlobal('WebSocket', undefined);
    TestBed.configureTestingModule({
      providers: [
        GameStateService,
        GameTimerService,
        GameSessionService,
        { provide: ApiService, useValue: api },
        { provide: ToastService, useValue: toasts },
        {
          provide: AuthService,
          useValue: {
            authReady$: of(true),
            readyToPlay$: of(true),
            needsUsername: () => false,
            isSignedIn: () => signedIn,
            user: () => null,
          },
        },
      ],
    });
    session = TestBed.inject(GameSessionService);
    state = TestBed.inject(GameStateService);
    timer = TestBed.inject(GameTimerService);
    events = [];
    session.events$.subscribe((e) => events.push(e));
  });

  afterEach(() => vi.unstubAllGlobals());

  const begin = async (v = view()) => {
    api.startGame.mockReturnValue(of(v));
    session.start();
    await flush();
  };

  it('start() loads the first round and starts the countdown', async () => {
    const run = vi.spyOn(timer, 'run');
    await begin();
    expect(state.isActive()).toBe(true);
    expect(session.busy()).toBe(false);
    expect(run).toHaveBeenCalledWith(expect.any(Number), 60, expect.any(Function));
  });

  it('sends a guess over HTTP and emits feedback', async () => {
    await begin();
    api.submitGuess.mockReturnValue(of(view({ outcome: 'correct', guessedKeys: ['e', 'a'], template: '_a_' })));
    session.guess('A'); // case-insensitive
    expect(state.pendingKeys().has('a')).toBe(true);
    await flush();
    expect(api.submitGuess).toHaveBeenCalledWith({ key: 'a', sessionId: 's1' });
    expect(state.template()).toBe('_a_');
    expect(events).toEqual([{ type: 'feedback', feedback: { kind: 'correct', key: 'a' } }]);
  });

  it('does not send a key twice while it is still pending', async () => {
    await begin();
    api.submitGuess.mockReturnValue(new Subject<GameView>());
    session.guess('z');
    session.guess('z');
    await flush();
    expect(api.submitGuess).toHaveBeenCalledTimes(1);
  });

  it('emits round-over and stops the countdown', async () => {
    await begin();
    const stop = vi.spyOn(timer, 'stop');
    api.submitGuess.mockReturnValue(of(view({ outcome: 'correct', status: 'round_won', guessedKeys: ['e', 'a'] })));
    session.guess('a');
    await flush();
    expect(events.at(-1)).toEqual({ type: 'round-over', won: true });
    expect(stop).toHaveBeenCalled();
  });

  it('maps HTTP errors to session aborts', async () => {
    await begin();
    api.submitGuess.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'SESSION_MISMATCH' } })),
    );
    session.guess('q');
    await flush();
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'session-replaced' });
  });

  it('renders the server verdict when the round already ended (ROUND_NOT_ACTIVE)', async () => {
    await begin();
    const ended = view({ status: 'lost', answer: 'Alien', lives: 0 });
    api.submitGuess.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { ...ended, error: 'ROUND_NOT_ACTIVE' } })),
    );
    session.guess('q');
    await flush();
    expect(state.status()).toBe('lost');
    expect(events.at(-1)).toEqual({ type: 'round-over', won: false });
  });

  it('shows achievements as toasts instead of re-emitting them', async () => {
    await begin(view({ newAchievements: ['games_1'] }));
    expect(toasts.achievement).toHaveBeenCalledTimes(1);
    expect(events.some((e) => e.type === 'achievements')).toBe(false);
  });

  it('nextRound() continues the same run', async () => {
    await begin();
    api.nextRound.mockReturnValue(of(view({ round: 2 })));
    session.nextRound();
    await flush();
    expect(api.nextRound).toHaveBeenCalledWith({ sessionId: 's1' });
    expect(state.round()).toBe(2);
  });

  it('signed-in players connect to the game WebSocket with a ticket', async () => {
    signedIn = true;
    const urls: string[] = [];
    vi.stubGlobal(
      'WebSocket',
      class {
        readyState = 0;
        onopen = null;
        onmessage = null;
        onclose = null;
        onerror = null;
        constructor(url: string) {
          urls.push(url);
        }
        send() {}
        close() {}
      },
    );
    // Recreate the service so it sees the stubbed WebSocket.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        GameStateService,
        GameTimerService,
        GameSessionService,
        { provide: ApiService, useValue: api },
        { provide: ToastService, useValue: toasts },
        {
          provide: AuthService,
          useValue: { authReady$: of(true), readyToPlay$: of(true), needsUsername: () => false, isSignedIn: () => true, user: () => null },
        },
      ],
    });
    api.getGameTicket.mockReturnValue(of({ ticket: 'tk', expiresIn: 60 }));
    TestBed.inject(GameSessionService).start();
    await flush();
    expect(api.getGameTicket).toHaveBeenCalled();
    expect(urls[0]).toMatch(/^wss?:\/\/[^/]+\/api\/games\/ws\?ticket=tk$/);
  });

  it('guests connect to the guest WebSocket, with no ticket and no HTTP request', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'WebSocket',
      class {
        readyState = 0;
        onopen = null;
        onmessage = null;
        onclose = null;
        onerror = null;
        constructor(url: string) {
          urls.push(url);
        }
        send() {}
        close() {}
      },
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        GameStateService,
        GameTimerService,
        GameSessionService,
        { provide: ApiService, useValue: api },
        { provide: ToastService, useValue: toasts },
        {
          provide: AuthService,
          useValue: { authReady$: of(true), readyToPlay$: of(true), needsUsername: () => false, isSignedIn: () => false, user: () => null },
        },
      ],
    });
    TestBed.inject(GameSessionService).start();
    await flush();
    expect(api.getGameTicket).not.toHaveBeenCalled();
    expect(api.startGame).not.toHaveBeenCalled();
    expect(urls[0]).toMatch(/^wss?:\/\/[^/]+\/api\/games\/guest-ws$/);
  });
});
