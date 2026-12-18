import { TestBed } from '@angular/core/testing';
import { GameSnapshot, GameView } from '@hangman/shared';
import { GameStateService } from './game-state.service';

const view = (patch: Partial<GameView> = {}): GameView => ({
  round: 1,
  score: 0,
  lives: 6,
  maxLives: 6,
  template: '___/__',
  revealedKey: 'e',
  guessedKeys: ['e', 'x'],
  wrongKeys: ['x'],
  hasDigit: false,
  status: 'active',
  roundsWon: 0,
  timeLeft: 60,
  roundSeconds: 60,
  ...patch,
});

const snapshot = (patch: Partial<GameSnapshot> = {}): GameSnapshot => ({
  view: view(),
  pendingKeys: new Set(),
  busy: false,
  roundPoints: 0,
  isGuestRun: false,
  deadline: null,
  transport: 'http',
  reconnecting: false,
  ...patch,
});

describe('GameStateService', () => {
  let state: GameStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [GameStateService] });
    state = TestBed.inject(GameStateService);
  });

  it('starts empty and not active', () => {
    expect(state.loaded()).toBe(false);
    expect(state.status()).toBe('loading');
    expect(state.isActive()).toBe(false);
    expect(state.pendingKeys().size).toBe(0);
  });

  it('derives correct keys and wrong count from the server view', () => {
    state.sync(snapshot({ view: view({ lives: 4 }) }));
    expect(state.isActive()).toBe(true);
    expect(state.correctKeys()).toEqual(['e']);
    expect(state.wrongCount()).toBe(2);
  });

  it('exposes the session flags', () => {
    state.sync(snapshot({ isGuestRun: true, roundPoints: 35, pendingKeys: new Set(['a']), reconnecting: true }));
    expect(state.isGuestRun()).toBe(true);
    expect(state.roundPoints()).toBe(35);
    expect(state.pendingKeys().has('a')).toBe(true);
    expect(state.reconnecting()).toBe(true);
  });

  it('is not a guest run before the first view arrives', () => {
    state.sync(snapshot({ view: null, isGuestRun: true }));
    expect(state.isGuestRun()).toBe(false);
    expect(state.loaded()).toBe(false);
  });

  it('builds the clue line', () => {
    state.sync(snapshot({ view: view({ year: 1999, genres: ['Action', 'Drama'] }) }));
    expect(state.clue()).toBe('1999 · Action, Drama');
  });
});
