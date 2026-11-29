import { TestBed } from '@angular/core/testing';
import { GameView } from '../../../core/models/game.model';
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
  });

  it('derives correct keys and wrong count from the server view', () => {
    state.apply(view({ lives: 4 }));
    expect(state.isActive()).toBe(true);
    expect(state.correctKeys()).toEqual(['e']);
    expect(state.wrongCount()).toBe(2);
  });

  it('treats a run with a stateToken as an unsaved guest run', () => {
    state.apply(view({ stateToken: 'tok' }));
    expect(state.isGuestRun()).toBe(true);
    expect(state.ref).toEqual({ stateToken: 'tok' });
  });

  it('treats a run with a sessionId as a saved run', () => {
    state.apply(view({ sessionId: 'abc' }));
    expect(state.isGuestRun()).toBe(false);
    expect(state.ref).toEqual({ sessionId: 'abc' });
  });

  it('drops the guest token once the run is lost', () => {
    state.apply(view({ stateToken: 'tok' }));
    state.apply(view({ status: 'lost', stateToken: undefined }));
    expect(state.ref).toEqual({ stateToken: undefined });
  });

  it('computes the points earned by a won round', () => {
    state.apply(view({ score: 20 }));
    state.apply(view({ status: 'round_won', score: 55 }));
    expect(state.roundPoints()).toBe(35);
  });

  it('tracks pending keys', () => {
    state.markPending('a');
    expect(state.pendingKeys().has('a')).toBe(true);
    state.clearPending('a');
    expect(state.pendingKeys().size).toBe(0);
  });

  it('reset() returns to the empty state', () => {
    state.apply(view({ sessionId: 'abc' }));
    state.markPending('a');
    state.reset();
    expect(state.loaded()).toBe(false);
    expect(state.pendingKeys().size).toBe(0);
    expect(state.ref).toEqual({ stateToken: undefined });
  });
});
