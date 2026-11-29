import { TestBed } from '@angular/core/testing';
import { GameTimerService } from './game-timer.service';

describe('GameTimerService', () => {
  let timer: GameTimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [GameTimerService] });
    timer = TestBed.inject(GameTimerService);
  });

  afterEach(() => vi.useRealTimers());

  it('counts down and reports progress', () => {
    timer.start(10, 10, () => {});
    vi.advanceTimersByTime(4000);
    expect(timer.secondsLeft()).toBe(6);
    expect(timer.progress()).toBe(40);
  });

  it('fires onExpire once when it reaches zero', () => {
    const onExpire = vi.fn();
    timer.start(3, 60, onExpire);
    vi.advanceTimersByTime(10_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(timer.secondsLeft()).toBe(0);
  });

  it('stop() cancels a running countdown', () => {
    const onExpire = vi.fn();
    timer.start(3, 60, onExpire);
    timer.stop();
    vi.advanceTimersByTime(10_000);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('flags the last ten seconds', () => {
    timer.start(11, 60, () => {});
    expect(timer.isLow()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(timer.isLow()).toBe(true);
  });
});
