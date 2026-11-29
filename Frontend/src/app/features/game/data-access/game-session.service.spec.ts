import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { GameView } from '../../../core/models/game.model';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { GameEvent } from '../game.types';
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

describe('GameSessionService', () => {
  const api = { startGame: vi.fn(), submitGuess: vi.fn(), reportTimeout: vi.fn(), nextRound: vi.fn() };
  let session: GameSessionService;
  let state: GameStateService;
  let events: GameEvent[];

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    TestBed.configureTestingModule({
      providers: [
        GameStateService,
        GameTimerService,
        GameSessionService,
        { provide: ApiService, useValue: api },
        {
          provide: AuthService,
          useValue: { authReady$: of(true), readyToPlay$: of(true), needsUsername: () => false },
        },
      ],
    });
    session = TestBed.inject(GameSessionService);
    state = TestBed.inject(GameStateService);
    events = [];
    session.events$.subscribe((e) => events.push(e));
  });

  const begin = () => {
    api.startGame.mockReturnValue(of(view()));
    session.start();
  };

  it('start() loads the first round', () => {
    begin();
    expect(state.isActive()).toBe(true);
    expect(session.busy()).toBe(false);
  });

  it('emits correct feedback and applies the new view on a correct guess', () => {
    begin();
    api.submitGuess.mockReturnValue(of(view({ outcome: 'correct', guessedKeys: ['e', 'a'], template: '_a_' })));
    session.guess('A'); // case-insensitive
    expect(api.submitGuess).toHaveBeenCalledWith({ key: 'a', sessionId: 's1' });
    expect(state.template()).toBe('_a_');
    expect(events).toEqual([{ type: 'feedback', feedback: { kind: 'correct', key: 'a' } }]);
  });

  it('answers repeats locally without calling the server', () => {
    begin();
    session.guess('e');
    expect(api.submitGuess).not.toHaveBeenCalled();
    expect(events).toEqual([{ type: 'feedback', feedback: { kind: 'repeat-correct', key: 'e' } }]);
  });

  it('ignores keys that are not a single letter or digit', () => {
    begin();
    session.guess('!');
    session.guess('ab');
    expect(api.submitGuess).not.toHaveBeenCalled();
  });

  it('does not send a key twice while it is still pending', () => {
    begin();
    const response = new Subject<GameView>();
    api.submitGuess.mockReturnValue(response);
    session.guess('z');
    session.guess('z');
    expect(api.submitGuess).toHaveBeenCalledTimes(1);
    expect(state.pendingKeys().has('z')).toBe(true);
  });

  it('emits round-over when the server reports the round as won or lost', () => {
    begin();
    api.submitGuess.mockReturnValue(of(view({ outcome: 'correct', status: 'round_won', guessedKeys: ['e', 'a'] })));
    session.guess('a');
    expect(events.at(-1)).toEqual({ type: 'round-over', won: true });
  });

  it('aborts with session-replaced when the server rejects the session', () => {
    begin();
    api.submitGuess.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'SESSION_MISMATCH' } })),
    );
    session.guess('q');
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'session-replaced' });
    expect(state.pendingKeys().size).toBe(0);
  });

  it('aborts with a generic error for other failures', () => {
    begin();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.submitGuess.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    session.guess('q');
    expect(events.at(-1)).toEqual({ type: 'abort', reason: 'error' });
  });

  it('renders the server verdict when the round already ended (ROUND_NOT_ACTIVE)', () => {
    begin();
    const ended = view({ status: 'lost', answer: 'Alien', lives: 0 });
    api.submitGuess.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { ...ended, error: 'ROUND_NOT_ACTIVE' } })),
    );
    session.guess('q');
    expect(state.status()).toBe('lost');
    expect(events.at(-1)).toEqual({ type: 'round-over', won: false });
  });

  it('nextRound() starts the next round from the current session', () => {
    begin();
    api.nextRound.mockReturnValue(of(view({ round: 2, guessedKeys: ['a'] })));
    session.nextRound();
    expect(api.nextRound).toHaveBeenCalledWith({ sessionId: 's1' });
    expect(state.round()).toBe(2);
  });
});
